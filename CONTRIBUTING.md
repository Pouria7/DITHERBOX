# Contributing to DITHERBOX

Contributions, shader ideas, bug reports, and documentation fixes are welcome!

## Monorepo Layout

- `packages/engine` (`@anaspect/ditherbox-engine`): Headless, zero-dependency WebGL2 compositing & dithering engine (no DOM/Svelte imports in `src/`).
- `packages/mcp` (`@anaspect/ditherbox-mcp`): Local WebSocket + stdio MCP server for controlling Studio from AI agents.
- `apps/ditherbox`: Svelte 5 WebGL2 studio UI and interactive web demos.

## Local Development

```bash
pnpm install
pnpm run dev
```

## Checks Before Opening a Pull Request

Please verify all workspace builds, checks, lint rules, and tests pass:

```bash
pnpm run build
pnpm run lint
pnpm run check
pnpm test -- --run
```
