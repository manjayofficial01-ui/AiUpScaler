# Ai_UpScaler MCP

Zero-dependency stdio MCP server that lets an IDE drive the running studio:
inspect providers, configure the OpenAI-compatible provider, fetch models,
analyze an image, upscale a local file to 4K, and poll jobs.

## Quick start

1. Start the studio in another terminal:

   ```bash
   npm run dev
   # or: npm start
   ```

2. Register the server with every supported IDE:

   ```bash
   npm run mcp:install
   ```

   Preview changes without writing:

   ```bash
   node mcp/install.mjs --dry-run
   ```

   Target one or more IDEs:

   ```bash
   node mcp/install.mjs --only=zcode,qoder
   ```

3. Restart the IDE (or reload its MCP servers) and approve/trust `ai-upscaler`
   when prompted.

The installer preserves every existing server, writes a timestamped `.bak`
next to each modified config, and never prints existing config values.

## Supported IDEs and config paths

| IDE | Config file | Shape |
| --- | --- | --- |
| WorkBuddy | `~/.workbuddy-ai/mcp.json` | `mcpServers` |
| Qoder | `~/.qoder/mcp.json` | `mcpServers` |
| Antigravity IDE | `~/.gemini/antigravity-ide/mcp_config.json` | `mcpServers` |
| Antigravity / Gemini global | `~/.gemini/config/mcp_config.json` | `mcpServers` |
| Gemini CLI (Antigravity stack) | `~/.gemini/settings.json` | `mcpServers` |
| MiniMax | `~/.minimax/mcp.json` | `mcpServers` |
| ZCode | `~/.zcode/cli/config.json` | `mcp.servers` |
| AutoClaw | `~/.openclaw-autoclaw/workspace/config/mcporter.json` | `mcpServers` |

Generic MCP clients (VS Code, Cursor, Claude Desktop, Windsurf, …) can use:

```jsonc
{
  "mcpServers": {
    "ai-upscaler": {
      "command": "node",
      "args": ["<absolute-path-to-repo>/mcp/server.mjs"],
      "env": {
        "AI_UPSCALER_URL": "http://127.0.0.1:3000",
        "LUMINA_URL": "http://127.0.0.1:3000"
      }
    }
  }
}
```

`AI_UPSCALER_URL` is canonical; `LUMINA_URL` remains supported for older
configs.

## Tools

| Tool | Purpose |
| --- | --- |
| `ai_upscaler_health` | Confirm the studio is reachable; report provider count and AI config source |
| `ai_upscaler_status` | Providers, AI config (masked), limits, batch capabilities |
| `ai_upscaler_configure` | Set provider preset, base URL, API key, image/vision models |
| `ai_upscaler_models` | Fetch the model catalogue from the configured endpoint |
| `ai_upscaler_analyze` | Smart-context settings suggestion for a local image |
| `ai_upscaler_upscale` | Upscale a local file and save the result |
| `ai_upscaler_job` | Poll an upscale job by id |

The original `lumina_*` names are accepted as aliases for backwards
compatibility; `tools/list` exposes the canonical `ai_upscaler_*` names.

## Troubleshooting

- **`ai_upscaler_health` fails:** start the studio (`npm run dev`/`npm start`)
  and confirm the URL. The default is `http://127.0.0.1:3000`.
- **IDE does not show the server:** restart the IDE, or use its MCP reload
  command. Some IDEs require an explicit trust/approve step.
- **Node path changes after an upgrade:** rerun `npm run mcp:install`; the
  installer records the current `process.execPath`.
- **Undo:** restore the `.bak-ai-upscaler-<timestamp>` file next to the config,
  or remove the `ai-upscaler` entry manually.
