# GaussBook MCP Server (`gaussbook-mcp`)

<!-- mcp-name: com.gaussbook/mcp -->

Official Model Context Protocol (`MCP`) client bridge and remote server configuration for **GaussBook** (`https://gaussbook.com/mcp`).

Connect Claude Code, Cursor, Claude Desktop, Cline, VS Code Copilot, or internal finance agents to exact-cent accounting tools for two-party vendor and customer offsets, Multi-LLC intercompany eliminations, Asset-Based Lending cross-aging diagnostics, and balanced `Account 2190` clearing entries across QuickBooks Online, QuickBooks Desktop `.IIF`, Xero, Oracle NetSuite, Zoho Books, Acumatica, Sage Intacct, and Stripe.

Free for two-party vendor and customer offsets, with no monthly subscription and zero custody of customer funds.

---

## Quick Setup

### 1. Direct Streamable HTTP (Recommended for Claude Code, Cursor, and VS Code)

**Claude Code CLI:**

```bash
claude mcp add --transport http gaussbook https://gaussbook.com/mcp
```

**Cursor / VS Code / Windsurf (`mcp.json`):**

```json
{
  "mcpServers": {
    "gaussbook": {
      "type": "http",
      "url": "https://gaussbook.com/mcp"
    }
  }
}
```

### 2. Local `stdio` Bridge via `npx` or `uvx` (For Claude Desktop, Cline, and Local Runners)

Requires zero third-party runtime dependencies (Node.js 18+ or Python 3.9+).

**Using `npx` (GitHub or npm):**

```json
{
  "mcpServers": {
    "gaussbook": {
      "command": "npx",
      "args": ["--allow-git=all", "-y", "github:aarbchen/gaussbook-mcp"]
    }
  }
}
```

*(On npm 11 and earlier, `"args": ["-y", "github:aarbchen/gaussbook-mcp"]` also works; once published on npm, `"args": ["-y", "gaussbook-mcp"]` runs directly.)*

**Using `uvx` (Published on PyPI):**

```json
{
  "mcpServers": {
    "gaussbook": {
      "command": "uvx",
      "args": ["gaussbook-mcp"]
    }
  }
}
```

**Verify Connectivity From Terminal:**

```bash
uvx gaussbook-mcp --ping
npx --allow-git=all -y github:aarbchen/gaussbook-mcp --ping
```

---

## Available Accounting Tools (`12` Exact-Cent Tools)

Ten calculation, aging, Multi-LLC, borrowing-base, and audit-verification tools run immediately with **zero API key required**. An optional stateless Workspace Key (`GAUSSBOOK_MCP_KEY`, generated free at https://gaussbook.com/mcp-connect) enables creating and listing persistent counterparty sign-off links.

| Tool Name | Auth | Purpose |
| :--- | :--- | :--- |
| `calculate_vendor_customer_offset` | None | Computes a two-party bill and invoice offset in exact integer cents, protects optional statutory retainage, and returns balanced `Account 2190` lines for QuickBooks Online, QuickBooks Desktop `.IIF`, Xero, NetSuite, Zoho Books, Acumatica, Sage Intacct, or Stripe. |
| `scan_aging_tables_for_offsets` | None | Scans bulk Accounts Payable and Accounts Receivable aging exports, normalizes vendor and customer name suffixes, excludes payroll and tax items, and builds batch clearing entries. |
| `eliminate_intercompany_balances` | None | Eliminates circular Due To and Due From schedules across 2 to 25 affiliated LLCs with zero balance drift across entities. |
| `diagnose_intercompany_variance` | None | Compares two sibling General Ledger exports to isolate unbooked bills, month-end cutoff shifts, sign flips, and transposed digits. |
| `solve_multilateral_trade_cycles` | None | Detects and solves closed trade payable loops across 3 to 25 independent companies under U.S. GAAP `ASC 405-20-40-1` with zero balance drift and zero funds custody. |
| `calculate_abl_cross_aging_cure` | None | Models how clearing receivables aged past 90 days oldest-first against open payables cures the 50% cross-aging rule on an Asset-Based Lending Borrowing Base Certificate. |
| `calculate_working_capital_rescue` | None | Runs exact-cent calculators for Texas Property Code Section 53.284 retainage waivers, surety bond Adjusted Working Capital, and supplier credit-hold release. |
| `verify_gaap_certificate` | None | Verifies a GaussBook U.S. GAAP `ASC 405-20-40-1` settlement certificate, five-point accounting checks, non-custodial status, and digital signature. |
| `get_counterparty_signoff_status` | None | Checks whether an existing sign-off invite token has been co-signed and returns cleared dollar amounts and certificate references. |
| `generate_reversing_2190_entry` | None | Generates an audit-trailed four-line reversing or partial-adjustment `Account 2190` file tied to an original journal number. |
| `create_counterparty_signoff_link` | Optional Key or Email | Creates a free two-party Counterparty Sign-Off Link so human controllers at both companies confirm the offset in writing before posting. |
| `list_historical_offsets` | Workspace Key | Lists historical sign-off claims and co-signed `Account 2190` washes scoped to your Workspace Key. |

---

## Accounting & Regulatory Posture

- **Exact Integer Cents:** Every calculation runs in 64-bit integer cents with zero floating-point rounding drift.
- **Human Controller Approval:** Agents calculate balanced workpapers and draft sign-off links; human controllers review and approve every ledger posting.
- **Non-Custodial Bookkeeping Software:** Operates under U.S. GAAP `ASC 405-20-40-1` and `31 CFR § 1010.100(ff)(5)` (`$0.00` of customer funds held or transmitted).

## Links

- **MCP Setup & Free Workspace Key:** https://gaussbook.com/mcp-connect
- **Browser Offline Reconciler (`0` Bytes Uploaded):** https://gaussbook.com/local
- **Privacy Policy:** https://gaussbook.com/privacy
- **Support:** https://gaussbook.com/support (`founder@gaussbook.com`)

## License

MIT License. Copyright (c) 2026 GaussBook LLC.
