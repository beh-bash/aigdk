# AIGDK

- On the first user turn of every new AIGDK chat, open Studio in the right sidebar via [the Studio workflow](apps/studio/README.md), even for a direct task. Then handle the user's request. Reopen it later only on request.
- For a bare first message such as “hi,” “start,” or “menu,” or an explicit request to show the game launcher, follow [the launcher workflow](devkit/launcher.md). Route launcher button follow-ups through the same workflow. Direct development requests can proceed immediately.
- When a new chat identifies an existing game, or the user creates or selects one, start or reuse its dev server and open its preview in the external browser as described in [the launcher workflow](devkit/launcher.md).
- Use pnpm for package management and workspace scripts.
- Use kebab-case for project-owned files, folders, package names, and content IDs. Follow TypeScript conventions for identifiers and preserve standard filenames such as `AGENTS.md` and `README.md`.
- Put reusable runtime rules in the Engine and game-specific mechanics in each game. Import shared packages through the workspace.
- During game work, watch for runtime code worth sharing in the Engine and authoring steps worth turning into a DevKit workflow or tool. Surface an opportunity when it would materially reduce repeated work, prevent errors, or unblock another game.
- Follow [DevKit authoring guidance](devkit/authoring/README.md) for assets, UI ownership, image production, and game writing.
- Keep authoring tools in DevKit or Studio. Ship each game as its own browser build.
- Preserve existing work and approved source assets. Review Git status and diffs before changes.
- Run `pnpm typecheck` and `pnpm test`. Smoke-test the production ZIP when build or export behavior changes.
- Read [the architecture](docs/architecture.md) before changing package boundaries.
