# Metis VS Code Extension

The Metis VS Code Extension lets you trigger architecture generation, view cost estimates, and open the Metis dashboard without leaving your editor.

## Features

- **Build from Brief** (`Metis: Build Architecture from Brief`) — Select text in any Markdown or plain-text file, or type a brief from scratch. Metis spins up a full multi-agent workflow (Architect + Security + FinOps boardroom debate) and notifies you when it's complete.
- **Open Dashboard** (`Metis: Open in Dashboard`) — Jump straight to the Metis web dashboard.
- **Cost Estimate** (`Metis: Show Cost Estimate`) — Fetch the Monte Carlo cost estimate for any workflow run by ID.

## Setup

1. Install dependencies: `npm install`
2. Compile: `npm run compile`
3. Press `F5` in VS Code to launch the Extension Development Host.

## Configuration

| Setting | Default | Description |
|---|---|---|
| `metis.apiBaseUrl` | `http://localhost:8000` | Metis API backend URL |
| `metis.apiToken` | *(empty)* | Bearer token (from Settings → Providers) |
| `metis.defaultProvider` | `aws` | Default cloud provider |
| `metis.openDashboardOnComplete` | `true` | Auto-open dashboard on workflow completion |

## Packaging

```bash
npm run package
```

This produces a `.vsix` file you can install via `Extensions: Install from VSIX…` in VS Code.
