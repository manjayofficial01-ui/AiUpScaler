#!/usr/bin/env node
/**
 * Register the Ai_UpScaler MCP server with every supported local IDE.
 *
 * Usage:
 *   node mcp/install.mjs                 # write all detected IDE configs
 *   node mcp/install.mjs --dry-run       # show what would change
 *   node mcp/install.mjs --only=qoder,zcode
 *
 * Existing servers are preserved. A timestamped .bak file is written before
 * each modified config. The script never prints existing config values.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const serverPath = path.join(repo, "mcp", "server.mjs");
const home = os.homedir();
const nodePath = process.execPath;
const studioUrl = (process.env.AI_UPSCALER_URL || process.env.LUMINA_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const env = { AI_UPSCALER_URL: studioUrl, LUMINA_URL: studioUrl };

const argv = new Set(process.argv.slice(2));
const dryRun = argv.has("--dry-run");
const onlyArg = process.argv.find((value) => value.startsWith("--only="));
const only = onlyArg ? new Set(onlyArg.slice("--only=".length).split(",").map((value) => value.trim()).filter(Boolean)) : null;

const baseEntry = { command: nodePath, args: [serverPath], env };
const description =
  "Ai_UpScaler studio MCP — inspect providers, configure the OpenAI-compatible AI provider, analyze images, upscale local files, and poll jobs.";

const adapters = [
  {
    id: "workbuddy",
    label: "WorkBuddy",
    file: path.join(home, ".workbuddy-ai", "mcp.json"),
    root: ["mcpServers"],
    entry: baseEntry,
  },
  {
    id: "qoder",
    label: "Qoder",
    file: path.join(home, ".qoder", "mcp.json"),
    root: ["mcpServers"],
    entry: baseEntry,
  },
  {
    id: "antigravity",
    label: "Antigravity IDE",
    file: path.join(home, ".gemini", "antigravity-ide", "mcp_config.json"),
    root: ["mcpServers"],
    entry: baseEntry,
  },
  {
    id: "antigravity-global",
    label: "Antigravity / Gemini global",
    file: path.join(home, ".gemini", "config", "mcp_config.json"),
    root: ["mcpServers"],
    entry: baseEntry,
  },
  {
    id: "gemini-cli",
    label: "Gemini CLI (Antigravity stack)",
    file: path.join(home, ".gemini", "settings.json"),
    root: ["mcpServers"],
    entry: baseEntry,
  },
  {
    id: "minimax",
    label: "MiniMax",
    file: path.join(home, ".minimax", "mcp.json"),
    root: ["mcpServers"],
    entry: {
      type: "stdio",
      enabled: true,
      configured: true,
      builtin: false,
      timeout: 600000,
      description,
      ...baseEntry,
    },
  },
  {
    id: "zcode",
    label: "ZCode",
    file: path.join(home, ".zcode", "cli", "config.json"),
    root: ["mcp", "servers"],
    entry: baseEntry,
  },
  {
    id: "autoclaw",
    label: "AutoClaw",
    file: path.join(home, ".openclaw-autoclaw", "workspace", "config", "mcporter.json"),
    root: ["mcpServers"],
    entry: { enabled: true, type: "stdio", ...baseEntry },
  },
];

function ensureRoot(document, keys) {
  let cursor = document;
  for (const key of keys) {
    if (!cursor[key] || typeof cursor[key] !== "object" || Array.isArray(cursor[key])) {
      cursor[key] = {};
    }
    cursor = cursor[key];
  }
  return cursor;
}

function readJson(file) {
  if (!existsSync(file)) return {};
  const text = readFileSync(file, "utf8").trim();
  if (!text) return {};
  return JSON.parse(text);
}

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp-${process.pid}`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  renameSync(temp, file);
}

const results = [];
for (const adapter of adapters) {
  if (only && !only.has(adapter.id)) continue;

  const result = { id: adapter.id, label: adapter.label, file: adapter.file, status: "unchanged" };
  try {
    const document = readJson(adapter.file);
    const servers = ensureRoot(document, adapter.root);
    const previous = servers["ai-upscaler"];
    const next = adapter.entry;
    const same = previous && JSON.stringify(previous) === JSON.stringify(next);

    if (same) {
      results.push(result);
      continue;
    }

    if (dryRun) {
      result.status = previous ? "would-update" : "would-add";
      results.push(result);
      continue;
    }

    if (existsSync(adapter.file)) {
      copyFileSync(adapter.file, `${adapter.file}.bak-ai-upscaler-${stamp()}`);
    }
    servers["ai-upscaler"] = next;
    writeJson(adapter.file, document);
    result.status = previous ? "updated" : "added";
  } catch (error) {
    result.status = "error";
    result.error = error instanceof Error ? error.message : String(error);
  }
  results.push(result);
}

const width = Math.max(...results.map((entry) => entry.label.length), 10);
for (const entry of results) {
  const note = entry.error ? ` — ${entry.error}` : "";
  console.log(`${entry.label.padEnd(width)}  ${entry.status.padEnd(11)}  ${entry.file}${note}`);
}

const changed = results.filter((entry) => entry.status === "added" || entry.status === "updated").length;
const wouldChange = results.filter((entry) => entry.status === "would-add" || entry.status === "would-update").length;
const errors = results.filter((entry) => entry.status === "error").length;

console.log(
  `\n${dryRun ? "Dry run" : "Done"}: ${dryRun ? wouldChange : changed} config(s) ${dryRun ? "would change" : "changed"}, ${errors} error(s).`,
);
console.log(`Server: ${serverPath}`);
console.log(`Studio: ${studioUrl}`);
console.log("Restart the IDE (or reload its MCP servers) and approve/trust ai-upscaler when prompted.");
if (errors) process.exitCode = 1;
