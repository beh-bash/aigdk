# AI GDK

- Write the display name as **AI GDK**. Use lowercase `aigdk` for paths, packages, and other identifiers.

- Work in the [standalone Studio web app](apps/studio/README.md). Launch Studio in an external browser when requested. Start game previews through Studio’s Playtest control or on explicit request.
- Use the Studio guides for [shared client state](apps/studio/state-management.md) and [sidebar navigation](apps/studio/README.md#sidebar-navigation). Follow [Contributing](CONTRIBUTING.md) for Git and releases.
- For changes Codex primarily writes, set the Git author to `Codex <noreply@openai.com>` and use the configured maintainer as committer. Keep the human as author on human-written changes and credit material co-authors once.
- Use pnpm and workspace imports. Use kebab-case for project files, folders, packages, and content IDs. Keep standard filenames and TypeScript identifier conventions.
- Run `pnpm typecheck` and `pnpm test`. Smoke-test the production ZIP when build or export behavior changes.
- Read the [architecture guide](docs/architecture.md) before changing package boundaries. Keep shared runtime rules in Engine, game mechanics in each game, and authoring tools in DevKit or Studio. Ship each game as its own browser build.
- Follow [DevKit authoring guidance](devkit/authoring/README.md) and preserve approved source assets. Surface reuse opportunities when they would prevent errors, reduce repeated work, or unblock another game.
- Use the [roadmap](docs/roadmap.md) for agreed milestones and [design direction](docs/design-direction.md) for decisions and candidate ideas. When work changes either, update the relevant doc in the same change. Mark a milestone done after verifying its outcome and record the evidence. Add new ideas to the design direction until they are agreed roadmap work.

## Studio interface consistency

- Before changing Studio UI, follow the [Studio UI patterns](apps/studio/README.md#ui-patterns). Reuse its shared controls, popover and scroll-area components, theme tokens, typography, and icon wrappers.
- Use `--canvas` for work surfaces and `--panel` for panels and their menus, including Studio chat popovers. Use shared text, line, hover, selected, focus, and scrollbar tokens. Do not hard-code black or white for interface surfaces.
- Use Studio's `ScrollArea` for scrollable menus and panels. Pair search fields with the shared Search icon and input treatment. Preserve keyboard focus and accessible labels. Use Lucide through Studio's shared icon exports, with individual fallbacks when needed.
