# Chrome DevTools MCP — Antigravity setup

## Purpose

This repository-level MCP configuration makes Chrome DevTools available to Antigravity when this PlotFlow workspace is open. It is a local developer-tool integration only:

- It does not add a runtime dependency to the PlotFlow app.
- It does not change the build, GitHub Actions, Cloudflare Workers, API, database, Access policy, or deployment configuration.
- It does not run browser checks automatically in CI. Keep deterministic browser regression tests in the existing Playwright-based GitHub Actions workflow; use Chrome DevTools MCP for interactive investigation and debugging.

## Requirements

- Windows 11 (or another supported desktop OS)
- Node.js LTS and npm available on PATH
- Current stable Google Chrome
- Antigravity with this repository opened as a trusted workspace

## Workspace configuration

Antigravity reads project-level MCP servers from `.agents/mcp_config.json`. This repository includes that file with the `chrome-devtools` server.

The server is launched on demand through `npx -y chrome-devtools-mcp@latest --isolated`. The isolated flag creates a temporary Chrome user-data directory that is cleaned up when the browser closes. It avoids attaching to the user's normal Chrome profile and its personal cookies. Log in to the staging environment in this isolated browser when authentication is required.

After opening/trusting the workspace:

1. Open Antigravity's MCP Servers panel.
2. Confirm `chrome-devtools` is listed and enabled; restart the server if needed.
3. Ask the agent to list the available Chrome DevTools tools.
4. For a smoke test, ask it to open a harmless public page and inspect its title, console, and network activity.

If the workspace config is blocked, mark the repository as trusted in Antigravity's Workspace Trust prompt. Do not weaken workspace security to enable MCP.

## Machine-wide setup (all Antigravity workspaces)

The global config path on Windows is:

`%USERPROFILE%\.gemini\config\mcp_config.json`

Merge the following server entry into the existing `mcpServers` object. Preserve all other MCP entries; do not replace the whole file if other servers are already configured.

```json
{
  "chrome-devtools": {
    "command": "npx",
    "args": ["-y", "chrome-devtools-mcp@latest", "--isolated"]
  }
}
```

To open the global file from PowerShell:

```powershell
$path = Join-Path $env:USERPROFILE ".gemini\config\mcp_config.json"
New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null
if (Test-Path $path) { notepad $path } else {
  '{"mcpServers":{}}' | Set-Content -Encoding UTF8 $path
  notepad $path
}
```

Restart Antigravity or restart the MCP server after saving the global config. The project-level config remains useful as a reproducible, version-controlled setup for PlotFlow collaborators.

## PlotFlow staging QA operating rules

Use this server for inspection and interactive browser QA, not as a deployment mechanism.

1. Start from the current `qa/direct-staging-deploy` integration state and verify the deployed staging commit marker before testing. Do not assume a deployment happened just because a branch or PR changed.
2. Use only the currently verified staging UI hostname. If the hostname or deployed SHA cannot be verified, stop and request the correct staging URL / deployment evidence.
3. Never navigate to or interact with the production UI, production Worker, production API, or production data during this QA task.
4. Never submit destructive actions, publish content, change user permissions, alter Access policies, migrate data, or write to shared project state unless the task explicitly authorizes that exact action. Prefer read-only inspection and disposable test data.
5. Do not expose, copy, or report cookies, authorization headers, access tokens, secrets, personal data, or full sensitive request/response bodies. Redact them from notes and screenshots.
6. Record the page URL (staging only), viewport, browser version, observed result, console errors, failed network requests (redacted), and screenshots for reproducibility.
7. Use Chrome DevTools MCP to diagnose DOM/CSS/layout/runtime/network/performance issues. Use the existing Playwright tests for repeatable automated regression and GitHub Actions.
8. Make source changes only on a short-lived feature/fix branch. Open a PR into `qa/direct-staging-deploy`; do not commit directly to `main`, `release/direct-production-deploy`, or deploy production.
9. Do not merge or deploy from the MCP browser. Staging deployment and production promotion remain governed by the repository's existing CI/release process and explicit approval.

## Suggested first PlotFlow task

```text
Read README.md, ARCHITECTURE_RULES.md, docs/handoff/AI_START_HERE.md,
docs/handoff/ENVIRONMENT_PARITY.md, and this MCP guide.

Verify the current staging deployment and its source commit before opening
any PlotFlow page. Use only the verified staging hostname. Compare the
12-column grid and shared Design System on Vinhomes Saigon Park and Green
Paradise at identical desktop and mobile viewports. Capture computed
container width, columns, gutters, spacing, typography, responsive
breakpoints, console errors, and failed network requests. Do not edit data,
publish, change permissions, touch production, or deploy. Produce a
read-only discrepancy report first.
```

## Troubleshooting

- Check `node --version`, `npm --version`, and that Chrome Stable is installed.
- Confirm Antigravity can resolve `npx` from PATH.
- Restart the MCP server after editing configuration.
- If using Antigravity's built-in browser on remote debugging port 9222 instead of an isolated Chrome instance, follow the upstream Antigravity-specific client instructions and deliberately replace the `--isolated` launch mode with the documented `--browser-url=http://127.0.0.1:9222` connection. Do not combine the two modes.
- Upstream setup and options: https://github.com/ChromeDevTools/chrome-devtools-mcp and https://antigravity.google/docs/mcp/
