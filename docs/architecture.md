# AIGDK architecture

## Package boundaries

- **AIGDK Engine** spans `packages/engine`, `graphics`, `ui`, `audio`, and `schemas`. The UI package provides the empty React shell. Schemas holds the Zod contracts. Engine, graphics, and audio reserve entry points for pure game rules, PixiJS rendering, and Howler.js playback as projects need them.
- **AIGDK DevKit** lives in `devkit/`. It gives Codex shared authoring workflows, templates, and small tools. It owns scaffolding, file validation, and ZIP export.
- **AIGDK Studio** lives in `apps/studio/`. Its separate React and Tailwind SPA inspects metadata, assets, and validation in the Codex sidebar. A loopback-only Vite middleware reads canonical files and uses the same DevKit project readers and checks as the CLI. The browser polls the read-only snapshot. Games depend on the Engine packages and export through DevKit.
- **Games** live under `games/<id>/`. Each owns its content, assets, configuration, and mechanics. Source-exported ESM workspace packages let Vite watch shared edits directly. Tailwind scans game sources and shared UI explicitly.

A room's lock puzzle belongs to its game. Keeping hotspots aligned as a scene resizes is a candidate for shared graphics. If authors repeatedly find misaligned hotspots by hand, a DevKit validation check or a Studio overlay could catch the issue earlier. Keep a feature local while its shared purpose is unclear, then extract the smallest useful part when a concrete need emerges.

## Content and updates

Each game has a versioned `content/game.json` for its ID and title, and a `content/assets.json` for image and audio records. An asset record has a stable ID, media kind, provenance source and usage rights, original file paths, and an optional runtime derivative. The schema requires portable lowercase paths. Store character, location, and campaign records in canonical files when their contracts are introduced, and refer to them by ID.

Games can add `content/scenes.json` for scene descriptions, entrances, props, asset references, and normalized hotspot bounds. The scene brief reads just the requested scene and its referenced assets. Studio checks link to the relevant asset, scene, or hotspot. Signal Room uses those same hotspot bounds in its game view and represents the key in one place at a time. Its PixiJS plate, Howler cue, and menu components live with the game while the runtime boundary is being tested.

The empty shell updates its title in place on compatible manifest edits and reloads on an ID or schema version change. Vite updates imported modules and assets. Gameplay state and save compatibility are future runtime work.

## Production media

Keep approved masters and references under `assets/masters/` and `assets/references/`, which are tracked through Git LFS. Keep manifests, code, and small distribution files in regular Git. Prefer WAV masters where appropriate. Make optimized image and audio derivatives under `src/assets/` and import them through Vite so that only used files enter the production build. Vite fingerprints and bundles imported media. Creating optimized derivatives is a production step performed separately from export.

Keep temporary generations and rejected drafts under ignored directories, and back up any originals you want to retain before discarding local copies. Record source and usage rights for both generated and external assets. Before depending on a remote, confirm its LFS quotas and billing, then push and retrieve a representative LFS object from a fresh clone. The local setup does not establish a remote or its storage terms.

## Authoring and release

Codex chat is the primary place to direct and review production. Studio is a companion SPA inside the Codex browser. It can grow interactive tools where visual inspection or manipulation helps. Workflows and validation stay in DevKit so chat and Studio can use the same rules.

Keep scoped instructions in each game's `AGENTS.md` and shared production guidance in [DevKit](../devkit/authoring/README.md). Add focused production skills as stable workflows benefit from their own chat entry points.

Studio and the game template use Tailwind. Consider shadcn with Base UI when Studio needs a complex interaction. Games can adopt shared React building blocks or headless primitives and provide their own visual treatment. [shadcn Base UI announcement](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default) · [Base UI overview](https://base-ui.com/react/overview/about)

Keep build inputs browser-safe. Vite's public directory is disabled in the template so it does not copy working files wholesale. The exporter validates the game, builds in a fresh directory, and archives only the build output with portable relative paths. Check the extracted production build from a nested HTTP path before release.
