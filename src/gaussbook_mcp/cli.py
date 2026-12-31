"""Zero-dependency Python 3.9+ stdio-to-Streamable-HTTP MCP bridge for GaussBook."""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from typing import Any, Dict

from gaussbook_mcp import __version__

DEFAULT_ENDPOINT = "https://gaussbook.com/mcp"


def _forward_message(raw_line: str, state: Dict[str, str]) -> None:
    try:
        parsed = json.loads(raw_line)
    except json.JSONDecodeError:
        err_obj = {
            "jsonrpc": "2.0",
            "id": None,
            "error": {"code": -32700, "message": "Parse error: invalid JSON on stdin"},
        }
        sys.stdout.write(json.dumps(err_obj, separators=(",", ":")) + "\n")
        sys.stdout.flush()
        return

    is_notification = isinstance(parsed, dict) and "id" not in parsed
    if (
        isinstance(parsed, dict)
        and parsed.get("method") == "initialize"
        and isinstance(parsed.get("params"), dict)
    ):
        pv = parsed["params"].get("protocolVersion")
        if isinstance(pv, str) and pv.strip():
            state["protocol_version"] = pv.strip()

    headers: Dict[str, str] = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "User-Agent": f"gaussbook-mcp-py/{__version__}",
    }
    if state.get("protocol_version"):
        headers["MCP-Protocol-Version"] = state["protocol_version"]
    if state.get("session_id"):
        headers["Mcp-Session-Id"] = state["session_id"]
    api_key = state.get("api_key", "")
    if api_key:
        bearer = api_key if api_key.startswith("Bearer ") else f"Bearer {api_key}"
        raw_tok = api_key[7:].strip() if api_key.lower().startswith("bearer ") else api_key
        headers["Authorization"] = bearer
        headers["X-GaussBook-MCP-Key"] = raw_tok

    data_bytes = json.dumps(parsed).encode("utf-8")
    req = urllib.request.Request(state["endpoint"], data=data_bytes, headers=headers, method="POST")

    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            sid = resp.headers.get("Mcp-Session-Id")
            if sid:
                state["session_id"] = sid
            pver = resp.headers.get("MCP-Protocol-Version")
            if pver:
                state["protocol_version"] = pver

            body = resp.read().decode("utf-8", errors="replace").strip()
            if resp.status in (202, 204) or is_notification or not body:
                return

            ctype = (resp.headers.get("Content-Type") or "").lower()
            if "text/event-stream" in ctype:
                for ln in body.splitlines():
                    if ln.startswith("data:"):
                        payload = ln[5:].strip()
                        if payload:
                            sys.stdout.write(
                                json.dumps(json.loads(payload), separators=(",", ":")) + "\n"
                            )
                            sys.stdout.flush()
                return

            sys.stdout.write(json.dumps(json.loads(body), separators=(",", ":")) + "\n")
            sys.stdout.flush()
    except urllib.error.HTTPError as http_err:
        err_body = http_err.read().decode("utf-8", errors="replace").strip()
        if is_notification:
            return
        if err_body:
            try:
                err_json = json.loads(err_body)
                if isinstance(err_json, dict) and "jsonrpc" in err_json:
                    sys.stdout.write(json.dumps(err_json, separators=(",", ":")) + "\n")
                    sys.stdout.flush()
                    return
            except ValueError:
                pass
        msg_id_h: Any = parsed.get("id") if isinstance(parsed, dict) else None
        sys.stdout.write(
            json.dumps(
                {
                    "jsonrpc": "2.0",
                    "id": msg_id_h,
                    "error": {
                        "code": -32603,
                        "message": f"GaussBook remote MCP endpoint returned HTTP {http_err.code}",
                    },
                },
                separators=(",", ":"),
            )
            + "\n"
        )
        sys.stdout.flush()
    except Exception as exc:
        if is_notification:
            return
        msg_id: Any = parsed.get("id") if isinstance(parsed, dict) else None
        err_resp = {
            "jsonrpc": "2.0",
            "id": msg_id,
            "error": {
                "code": -32603,
                "message": f"GaussBook remote MCP request failed: {exc}",
            },
        }
        sys.stdout.write(json.dumps(err_resp, separators=(",", ":")) + "\n")
        sys.stdout.flush()


def _run_ping(endpoint: str) -> int:
    payload = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}).encode(
        "utf-8"
    )
    req = urllib.request.Request(
        endpoint,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": f"gaussbook-mcp-py/{__version__}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    tools = (data.get("result") or {}).get("tools") or []
    sys.stdout.write(f"OK: Connected to {endpoint} ({len(tools)} accounting tools available)\n")
    for tool in tools:
        sys.stdout.write(f"  - {tool.get('name')}\n")
    sys.stdout.flush()
    return 0


def main() -> None:
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(
        prog="gaussbook-mcp",
        description="Model Context Protocol (MCP) stdio bridge for GaussBook Accounting & Contra Offset.",
    )
    parser.add_argument("--version", "-v", action="version", version=__version__)
    parser.add_argument(
        "--url",
        default=os.environ.get("GAUSSBOOK_MCP_URL", DEFAULT_ENDPOINT),
        help="Remote GaussBook MCP Streamable HTTP endpoint.",
    )
    parser.add_argument(
        "--api-key",
        default=os.environ.get("GAUSSBOOK_MCP_KEY", ""),
        help="Optional GaussBook Workspace Key for minted counterparty sign-off links.",
    )
    parser.add_argument(
        "--ping",
        action="store_true",
        help="Verify remote connectivity and list available accounting tools.",
    )
    args = parser.parse_args()

    if args.ping:
        raise SystemExit(_run_ping(args.url.strip()))

    state = {
        "endpoint": args.url.strip(),
        "api_key": args.api_key.strip(),
        "session_id": "",
        "protocol_version": "2025-03-26",
    }

    for raw in sys.stdin:
        stripped = raw.strip()
        if not stripped or stripped.lower().startswith("content-length:"):
            continue
        _forward_message(stripped, state)


if __name__ == "__main__":
    main()
