# `@anaspect/ditherbox-mcp`

Local zero-config Model Context Protocol (MCP) server for controlling **DITHERBOX Studio** directly from AI agents and IDEs via WebSocket (`ws://127.0.0.1:41937`).

## Quick Start

```json
{
  "mcpServers": {
    "ditherbox": {
      "command": "npx",
      "args": ["-y", "@anaspect/ditherbox-mcp"]
    }
  }
}
```

Or run directly via `npx -y @anaspect/ditherbox-mcp`. When running locally inside this monorepo before npm publish, point `"args"` at the built CLI (`node packages/mcp/dist/cli.js`).

## Features

- **Auto-open Studio**: If no DITHERBOX Studio browser tab is connected when a tool executes, `@anaspect/ditherbox-mcp` opens Studio in your default browser automatically and waits for connection.
- **Single Active Tab Lock**: If multiple Studio tabs connect simultaneously, only one tab is active (`🤖` prefixed in `document.title`); extra tabs switch to disabled standby mode (clickable in the status bar to claim control).
- **Transparent Input Lock**: While an MCP command executes, a transparent full-screen overlay in Studio prevents accidental user pointer/keyboard edits.
- **Three Visual Inspection Outputs**:
  - `render_image` — pure GPU artwork render via `@anaspect/ditherbox-engine` (supports saving directly to disk via `savePath`).
  - `capture_screenshot` — live Studio viewport framing (zoom, pan, crop marks, selection box, HUD).
  - `capture_filmstrip` — stitches 2–12 animation frames (default 6) into a single timestamped contact sheet.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `DITHERBOX_STUDIO_URL` | `https://myditherbox.vercel.app` | URL opened automatically when no browser tab is connected |
| `DITHERBOX_WS_PORT` | `41937` | Localhost WebSocket bridge port |
| `DITHERBOX_CONNECT_TIMEOUT_MS` | `20000` | Max wait time for Studio tab to connect after auto-launch |

## Tools

- **Catalog (offline)**: `list_effects`, `list_generators`, `list_palettes`
- **Project**: `get_studio_status`, `get_project`, `new_project`, `load_project`, `update_project_settings`, `undo`, `redo`
- **Composition**: `add_layer`, `update_layer`, `delete_layer`, `move_layer`, `select_layer`, `add_effect`, `update_effect`, `remove_effect`, `apply_patch`
- **Viewport & Playback**: `set_playback`, `set_viewport`
- **Visual Output**: `render_image`, `capture_screenshot`, `capture_filmstrip`
