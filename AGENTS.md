# AIGDK

- On the first user turn of every new AIGDK chat, open Studio in the right sidebar via [the Studio workflow](apps/studio/README.md), even for a direct task. Then handle the user's request. Reopen it later only on request.
- For a bare first message such as “hi,” “start,” or “menu,” or an explicit request to show the game launcher, follow [the launcher workflow](devkit/launcher.md). Route launcher button follow-ups through the same workflow. Direct development requests can proceed immediately.
- When a new chat identifies an existing game, or the user creates or selects one, start or reuse its dev server and open its preview in the external browser as described in [the launcher workflow](devkit/launcher.md).
- Keep game rules in the TypeScript engine. Games use shared packages through workspace imports.
- Keep authoring tools in DevKit or Studio. Ship each game as its own browser build.
- Preserve existing work and approved source assets. Review Git status and diffs before changes.
- Run `pnpm typecheck` and `pnpm test`. Smoke-test the production ZIP when build or export behavior changes.
- Read [the architecture](docs/architecture.md) before changing package boundaries.
