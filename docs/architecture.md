# AI GDK architecture

AI GDK stands for **AI Game Development Kit**. Studio is the visual editor, DevKit supplies the authoring and build tools, and Engine provides the shared runtime that games use in the browser.

## Package boundaries

- **AI GDK Engine** spans `packages/engine`, `graphics`, `ui`, `audio`, and `schemas`. The Engine provides the pure scene, interaction, puzzle, dialogue, and encounter runtime. Schemas holds the shared Zod contracts. The UI package provides React building blocks including the dialogue panel. Signal Room uses PixiJS and Howler.js in its own view and audio adapter.
- **AI GDK DevKit** lives in `devkit/`. It gives Codex shared authoring workflows, templates, and small tools. It owns scaffolding, file validation, and ZIP export.
- **AI GDK Studio** lives in `apps/studio/`. Its standalone React and Tailwind web app edits hotspots, visualizes scene connections, and hosts Codex chat. A loopback API reads and writes canonical game files through DevKit and streams Codex App Server events. Games depend on the Engine packages and export through DevKit.
- **Games** live under `games/<id>/`. Each owns its content, assets, configuration, and mechanics. Source-exported ESM workspace packages let Vite watch shared edits directly. Tailwind scans game sources and shared UI explicitly.

A room's lock puzzle belongs to its game. Keeping hotspots aligned as a scene resizes is a candidate for shared graphics. If authors repeatedly find misaligned hotspots by hand, a DevKit validation check or a Studio overlay could catch the issue earlier. Keep a feature local while its shared purpose is unclear, then extract the smallest useful part when a concrete need emerges.

## Content and updates

Each game has a versioned `content/game.json` for its ID and title, and a `content/assets.json` for image and audio records. An asset has a stable ID, a media kind, provenance and rights, original file paths, and a delivery policy or a manually supplied runtime file. Scenes and props refer to asset IDs and describe their use locally. The schema requires portable lowercase paths.

Games use `content/scenes.json` for playable views, variants, props, actors, links, and hotspots. The optional `content/catalog.json` holds World and Story records. Studio and DevKit validate links between the catalog, scenes, and media. The Engine reads the content and applies effects to session state. Signal Room uses the shared engine to move one key from the drawer to inventory and on to the lock. Its game-specific presentation and controls live with the game. See [game content authoring](../devkit/authoring/game-content.md).

The empty shell updates its title in place on compatible manifest edits and reloads on an ID or schema version change. Vite updates imported modules and assets. Games can decide how to serialize session state into saved games.

## Production media

Keep approved masters and references under `assets/masters/` and `assets/references/`, which are tracked through Git LFS. Keep masters in their original formats. DevKit resolves asset-ID imports through its Vite plugin during playtest and export. It caches generated media under the game's ignored `.cache/aigdk-media/` directory using a key based on the source bytes, policy, and encoder. Vite fingerprints and bundles the media imported by the game. See the [asset workflow](../devkit/authoring/assets.md) for delivery choices and existing manual files.

Keep temporary generations and rejected drafts under ignored directories, and back up any originals you want to retain before discarding local copies. Record source and usage rights for both generated and external assets. Before depending on a remote, confirm its LFS quotas and billing, then push and retrieve a representative LFS object from a fresh clone. The local setup does not establish a remote or its storage terms.

## Authoring and release

Studio combines the scene editor with Codex chat. Both work on the same game files. Each Studio prompt captures the game and, when attached, the selected scene and hotspot at send time. Workflows and validation stay in DevKit so Studio and the CLI use the same rules.

Keep scoped instructions in each game's `AGENTS.md` and shared production guidance in [DevKit](../devkit/authoring/README.md). Add focused production skills as stable workflows benefit from their own chat entry points.

Studio and the game template use Tailwind. Studio uses the shadcn Base UI component patterns and React Flow. Games can adopt shared React building blocks or headless primitives and provide their own visual treatment. [shadcn Base UI announcement](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) · [Base UI overview](https://base-ui.com/react/overview/about)

Keep build inputs browser-safe. Vite's public directory is disabled in the template so it does not copy working files wholesale. The exporter validates the game, builds in a fresh directory, and archives only the build output with portable relative paths. Check the extracted production build from a nested HTTP path before release.
