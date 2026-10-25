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
| `metis.dashboardUrl` | `http://localhost:3000` | Metis web dashboard URL |
| `metis.apiToken` | *(empty)* | Bearer token from a signed-in Metis session |
| `metis.defaultProvider` | `aws` | Default cloud provider |
| `metis.openDashboardOnComplete` | `true` | Open the project after a workflow completes |

### Production

```json
{
  "metis.apiBaseUrl": "https://metis-72f9.onrender.com",
  "metis.dashboardUrl": "https://web-five-silk-59.vercel.app"
}
```

The API sleeps on the free tier; the first request can take up to a minute.

## Packaging

```bash
npm install
npm run package
```

This produces a `.vsix` file you can install via `Extensions: Install from VSIX…` in VS Code.

## Publishing

```bash
vsce login metis-ai
vsce publish
```

Publishing requires a Personal Access Token for the `metis-ai` publisher with
Marketplace manage rights. Never commit the token.
