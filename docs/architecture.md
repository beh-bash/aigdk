# AIGDK architecture

## Package boundaries

- **AIGDK Engine** spans `packages/engine`, `graphics`, `ui`, `audio`, and `schemas`. The UI package provides the empty React shell. Schemas holds the Zod contracts. Engine, graphics, and audio reserve entry points for pure game rules, PixiJS rendering, and Howler.js playback as projects need them.
- **AIGDK DevKit** lives in `devkit/`. It owns scaffolding, file validation, and ZIP export. Generated games use workspace dependencies on Engine packages.
- **AIGDK Studio** lives in `apps/studio/`. Its separate React and Tailwind SPA inspects metadata, assets, and validation in the Codex sidebar. A loopback-only Vite middleware reads canonical files and uses the same DevKit project readers and checks as the CLI. The browser polls the read-only snapshot. Games depend on the Engine packages and export through DevKit.
- **Games** live under `games/<id>/`. Each owns its content, assets, configuration, and mechanics. Source-exported ESM workspace packages let Vite watch shared edits directly. Tailwind scans game sources and shared UI explicitly.

## Content and updates

Each game has a versioned `content/game.json` for its ID and title, and a `content/assets.json` for image and audio records. An asset record has a stable ID, media kind, provenance source and usage rights, original file paths, and an optional runtime derivative. The schema requires portable lowercase paths. Store character, location, and campaign records in canonical files when their contracts are introduced, and refer to them by ID.

The empty shell updates its title in place on compatible manifest edits and reloads on an ID or schema version change. Vite updates imported modules and assets. Gameplay state and save compatibility are future runtime work.

## Production media

Keep approved masters and references under `assets/masters/` and `assets/references/`, which are tracked through Git LFS. Keep manifests, code, and small distribution files in regular Git. Prefer WAV masters where appropriate. Make optimized image and audio derivatives under `src/assets/` and import them through Vite so that only used files enter the production build. Vite fingerprints and bundles imported media. Creating optimized derivatives is a production step performed separately from export.

Keep temporary generations and rejected drafts under ignored directories, and back up any originals you want to retain before discarding local copies. Record source and usage rights for both generated and external assets. Before depending on a remote, confirm its LFS quotas and billing, then push and retrieve a representative LFS object from a fresh clone. The local setup does not establish a remote or its storage terms.

## Authoring and release

Keep scoped instructions in each game's `AGENTS.md`. Add focused production skills under `.agents/skills/<skill>/SKILL.md` as their workflows stabilize. Define inputs, outputs, dependencies, steps, validation, quality criteria, and human review points. [OpenAI's example of repository-local Codex skills](https://developers.openai.com/blog/skills-agents-sdk)

Keep build inputs browser-safe. Vite's public directory is disabled in the template so it does not copy working files wholesale. The exporter validates the game, builds in a fresh directory, and archives only the build output with portable relative paths. Check the extracted production build from a nested HTTP path before release.
