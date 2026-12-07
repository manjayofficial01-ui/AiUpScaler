/**
 * Application identity — single source of truth for the product name and
 * version shown in the titlebar, metadata and MCP server info.
 *
 * Keep `package.json` `name`/`version` in sync (npm requires a lowercase
 * package name; the display name lives here).
 */

export const APP_NAME = "Ai_UpScaler";
export const APP_NAME_SHORT = "AI_UPSCALER";
export const APP_TAGLINE = "Upscale studio";
export const APP_VERSION = "1.3.1";
/** Date of this build, shown as a tooltip on the version chip. */
export const APP_BUILD_DATE = "2026-12-07";

export const APP_TITLE = `${APP_NAME} — AI Image Upscaler Studio`;

export function appVersionLabel(): string {
  return `v${APP_VERSION}`;
}
