# AIGDK

- Work in the [standalone Studio web app](apps/studio/README.md). Launch Studio in an external browser when requested. Start game previews through Studio’s Playtest control or on explicit request.
- Follow the [Studio state management guide](apps/studio/state-management.md) when changing shared client state.
- Follow the [Studio sidebar navigation rules](apps/studio/README.md#sidebar-navigation) when changing navigation in Studio.
- Follow [Contributing](CONTRIBUTING.md) for Git, pull requests, and releases. Keep each commit focused and preserve unrelated working changes. Create or publish releases on request.
- Use pnpm for package management and workspace scripts.
- Use kebab-case for project-owned files, folders, package names, and content IDs. Follow TypeScript conventions for identifiers and preserve standard filenames such as `AGENTS.md` and `README.md`.
- Put reusable runtime rules in the Engine and game-specific mechanics in each game. Import shared packages through the workspace.
- During game work, watch for runtime code worth sharing in the Engine and authoring steps worth turning into a DevKit workflow or tool. Surface an opportunity when it would materially reduce repeated work, prevent errors, or unblock another game.
- Follow [DevKit authoring guidance](devkit/authoring/README.md) for assets, UI ownership, image production, and game writing.
- Keep authoring tools in DevKit or Studio. Ship each game as its own browser build.
- Preserve existing work and approved source assets. Review Git status and diffs before changes.
- Run `pnpm typecheck` and `pnpm test`. Smoke-test the production ZIP when build or export behavior changes.
- Read [the architecture](docs/architecture.md) before changing package boundaries.
