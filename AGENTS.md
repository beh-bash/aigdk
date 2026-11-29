# AIGDK

- Keep game rules in the TypeScript engine. Games use shared packages through workspace imports.
- Keep authoring tools in DevKit or Studio. Ship each game as its own browser build.
- Preserve existing work and approved source assets. Review Git status and diffs before changes.
- Run `pnpm typecheck` and `pnpm test`. Smoke-test the production ZIP when build or export behavior changes.
- Read [the architecture](docs/architecture.md) before changing package boundaries.
