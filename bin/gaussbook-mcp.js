#!/usr/bin/env node
"use strict";

/**
 * GaussBook MCP stdio-to-Streamable-HTTP Bridge (Node.js 18+, zero external dependencies).
 * Connects any local stdio MCP client (Claude Desktop, Cline, Cursor, VS Code, Windsurf)
 * to the stateless non-custodial GaussBook Remote MCP Server at https://gaussbook.com/mcp.
 */

const readline = require("node:readline");

const PKG_VERSION = "1.1.4";
const DEFAULT_ENDPOINT = "https://gaussbook.com/mcp";

function parseArgs(argv) {
  let endpoint = process.env.GAUSSBOOK_MCP_URL || DEFAULT_ENDPOINT;
  let apiKey = process.env.GAUSSBOOK_MCP_KEY || "";
  let mode = "stdio";

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--version" || arg === "-v") {
      mode = "version";
    } else if (arg === "--help" || arg === "-h") {
      mode = "help";
    } else if (arg === "--ping") {
      mode = "ping";
    } else if (arg === "--api-key" && argv[i + 1]) {
      apiKey = argv[++i];
    } else if (arg.startsWith("--api-key=")) {
      apiKey = arg.slice("--api-key=".length);
    } else if (arg === "--url" && argv[i + 1]) {
      endpoint = argv[++i];
    } else if (arg.startsWith("--url=")) {
      endpoint = arg.slice("--url=".length);
    }
  }
  return { endpoint: endpoint.trim(), apiKey: apiKey.trim(), mode };
}

function printHelp() {
  process.stdout.write(
    [
      `gaussbook-mcp v${PKG_VERSION}`,
      "Stateless Model Context Protocol (MCP) bridge for GaussBook Accounting & Contra Offset.",
      "",
      "Usage:",
      "  npx -y gaussbook-mcp                    Start MCP JSON-RPC 2.0 server over stdio",
      "  uvx gaussbook-mcp                       Run Python MCP server over stdio",
      "  gaussbook-mcp --ping                    Verify remote connectivity and list accounting tools",
      "",
      "Optional environment variables:",
      "  GAUSSBOOK_MCP_KEY   Optional Workspace Key for minted counterparty sign-off links",
      "                      (10 calculation, aging, Multi-LLC, ABL, and audit tools require no key)",
      "  GAUSSBOOK_MCP_URL   Override remote MCP endpoint (default: https://gaussbook.com/mcp)",
      "",
      "Documentation: https://gaussbook.com/mcp-connect",
      ""
    ].join("\n")
  );
}

async function forwardRpcMessage(rawJson, state) {
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    const errResp = {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error: invalid JSON on stdin" }
    };
    process.stdout.write(JSON.stringify(errResp) + "\n");
    return;
  }

  const isNotification =
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    !Object.prototype.hasOwnProperty.call(parsed, "id");

  if (
    parsed &&
    parsed.method === "initialize" &&
    parsed.params &&
    typeof parsed.params.protocolVersion === "string"
  ) {
    state.protocolVersion = parsed.params.protocolVersion;
  }

  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "User-Agent": `gaussbook-mcp-node/${PKG_VERSION}`
  };
  if (state.protocolVersion) {
    headers["MCP-Protocol-Version"] = state.protocolVersion;
  }
  if (state.sessionId) {
    headers["Mcp-Session-Id"] = state.sessionId;
  }
  if (state.apiKey) {
    headers.Authorization = state.apiKey.startsWith("Bearer ")
      ? state.apiKey
      : `Bearer ${state.apiKey}`;
    headers["X-GaussBook-MCP-Key"] = state.apiKey.replace(/^Bearer\s+/i, "");
  }

  try {
    const resp = await fetch(state.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(parsed)
    });

    const sid = resp.headers.get("mcp-session-id");
    if (sid) state.sessionId = sid;
    const pver = resp.headers.get("mcp-protocol-version");
    if (pver) state.protocolVersion = pver;

    if (resp.status === 202 || resp.status === 204 || isNotification) {
      await resp.text().catch(() => "");
      return;
    }

    const bodyText = (await resp.text()).trim();
    if (!bodyText) return;

    const ctype = (resp.headers.get("content-type") || "").toLowerCase();
    if (ctype.includes("text/event-stream")) {
      for (const line of bodyText.split(/\r?\n/)) {
        if (line.startsWith("data:")) {
          const payload = line.slice(5).trim();
          if (payload) {
            const compact = JSON.stringify(JSON.parse(payload));
            process.stdout.write(compact + "\n");
          }
        }
      }
      return;
    }

    let parsedBody;
    try {
      parsedBody = JSON.parse(bodyText);
    } catch (_) {
      if (!isNotification) {
        const idVal = parsed && Object.prototype.hasOwnProperty.call(parsed, "id") ? parsed.id : null;
        process.stdout.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: idVal,
            error: {
              code: -32603,
              message: `GaussBook remote MCP endpoint returned HTTP ${resp.status}`
            }
          }) + "\n"
        );
      }
      return;
    }
    process.stdout.write(JSON.stringify(parsedBody) + "\n");
  } catch (err) {
    if (isNotification) return;
    const idVal = parsed && Object.prototype.hasOwnProperty.call(parsed, "id") ? parsed.id : null;
    const fallback = {
      jsonrpc: "2.0",
      id: idVal,
      error: {
        code: -32603,
        message: `GaussBook remote MCP request failed: ${err && err.message ? err.message : String(err)}`
      }
    };
    process.stdout.write(JSON.stringify(fallback) + "\n");
  }
}

async function runPing(state) {
  const resp = await fetch(state.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": `gaussbook-mcp-node/${PKG_VERSION}`
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })
  });
  if (!resp.ok) {
    process.stderr.write(`Ping failed with HTTP ${resp.status}\n`);
    process.exit(1);
  }
  const data = await resp.json();
  const tools = (data && data.result && data.result.tools) || [];
  process.stdout.write(
    `OK: Connected to ${state.endpoint} (${tools.length} accounting tools available)\n`
  );
  for (const t of tools) {
    process.stdout.write(`  - ${t.name}\n`);
  }
}

async function main() {
  const cfg = parseArgs(process.argv);
  if (cfg.mode === "version") {
    process.stdout.write(`${PKG_VERSION}\n`);
    return;
  }
  if (cfg.mode === "help") {
    printHelp();
    return;
  }

  const state = {
    endpoint: cfg.endpoint,
    apiKey: cfg.apiKey,
    sessionId: "",
    protocolVersion: "2025-03-26"
  };

  if (cfg.mode === "ping") {
    await runPing(state);
    return;
  }

  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
    terminal: false
  });

  let queue = Promise.resolve();
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed || /^Content-Length:/i.test(trimmed)) return;
    queue = queue.then(() => forwardRpcMessage(trimmed, state));
  });

  rl.on("close", () => {
    queue.finally(() => {
      process.exitCode = 0;
    });
  });
}

main().catch((err) => {
  process.stderr.write(`gaussbook-mcp fatal error: ${err && err.stack ? err.stack : String(err)}\n`);
  process.exit(1);
});
