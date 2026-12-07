# Ai_UpScaler MCP

Zero-dependency stdio MCP server that lets an IDE drive the running studio:
inspect providers, configure the OpenAI-compatible provider, inherit the host
IDE's underlying AI model, fetch models, analyze an image, upscale a local
file to 4K, and poll jobs.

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
| `ai_upscaler_health` | Confirm the studio is reachable; report provider count, AI config source, host IDE |
| `ai_upscaler_status` | Providers, AI config (masked), limits, batch capabilities, host IDE |
| `ai_upscaler_configure` | Set provider preset, base URL, API key, image/vision models. Omit `apiKey` to keep the stored key |
| `ai_upscaler_bridge` | Detect the host IDE and inherit its underlying AI model credentials into the studio (`action: report` / `apply`) |
| `ai_upscaler_models` | Fetch the model catalogue from the configured endpoint |
| `ai_upscaler_analyze` | Smart-context settings suggestion for a local image |
| `ai_upscaler_upscale` | Upscale a local file and save the result (auto-uses the IDE model via the bridge) |
| `ai_upscaler_job` | Poll an upscale job by id |

The original `lumina_*` names are accepted as aliases for backwards
compatibility; `tools/list` exposes the canonical `ai_upscaler_*` names.

## IDE model bridge

IDEs launch this MCP server as a child process and often expose their
underlying AI model credentials through the environment. When the studio has
no AI provider configured, the bridge inherits them so MCP-driven upscaling
runs on the IDE's own model instead of the on-device engine:

| Environment variable | Studio preset | Base URL |
| --- | --- | --- |
| `OPENAI_API_KEY` (+ optional `OPENAI_BASE_URL`) | `openai` | preset or `OPENAI_BASE_URL` |
| `OPENROUTER_API_KEY` | `openrouter` | `https://openrouter.ai/api/v1` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | `gemini` | Gemini OpenAI-compatibility layer |
| `GROQ_API_KEY` | `groq` | `https://api.groq.com/openai/v1` |
| `TOGETHER_API_KEY` | `together` | `https://api.together.xyz/v1` |

- `ai_upscaler_bridge` with `action: "report"` shows the detected host IDE and
  inheritable credentials; `action: "apply"` writes them to the studio
  (memory-only, never persisted to disk).
- `ai_upscaler_upscale` calls the bridge automatically before creating a job,
  so an unconfigured studio transparently adopts the host IDE's model.
- Existing configuration always wins — the bridge never overrides a studio
  that is already configured (runtime or env).
- The image-edit endpoint must be OpenAI-compatible (`/v1/models`,
  `/images/edits`). Headless remote runs work end to end; the on-device
  engine requires the studio to be open in a browser, so headless MCP runs
  should let the bridge apply or pin a remote provider.

## Troubleshooting

- **`ai_upscaler_health` fails:** start the studio (`npm run dev`/`npm start`)
  and confirm the URL. The default is `http://127.0.0.1:3000`.
- **IDE does not show the server:** restart the IDE, or use its MCP reload
  command. Some IDEs require an explicit trust/approve step.
- **Node path changes after an upgrade:** rerun `npm run mcp:install`; the
  installer records the current `process.execPath`.
- **Undo:** restore the `.bak-ai-upscaler-<timestamp>` file next to the config,
  or remove the `ai-upscaler` entry manually.
