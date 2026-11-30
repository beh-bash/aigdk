# AIGDK

AIGDK is a development kit for cinematic 2D narrative and adventure games. Each game is a standalone browser app. The workspace starts empty and creates games on demand.

## Setup

Use Node.js 24 or newer, pnpm 12.18.0, and Git LFS. Run these commands from the repository root.

```sh
git lfs install --local
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
```

## Start in Codex

Open a new Codex chat in this workspace and send **start**. The inline launcher lets you create an empty game or select an existing one to work on in that chat. You can also give Codex a specific development request directly.

Studio opens in the right sidebar on the first turn of a new AIGDK chat and uses the same local server across chats. Choose **Open Studio** from the launcher or type **Open Studio** to reopen it. Run `pnpm studio` from a terminal to start or find the same server. [Studio workflow](apps/studio/README.md)

Creating or selecting a game from chat opens its dev preview in the system browser. A new chat that identifies an existing game opens that game's preview too. Each checkout reuses one dev server per game.

## Game commands

Replace `<id>` with a lowercase game ID such as `my-game`. After creating a game, run `pnpm install` to link its dependencies and update the shared lockfile.

| Command | What it does |
| --- | --- |
| `pnpm game:create <id> --title "My Game"` | Creates an empty SPA and saves its editable visual direction. Use `--look <id>` for a saved look or `--look-file <file>` for a custom one. |
| `pnpm look:list` | Lists the visual looks available for new games. |
| `pnpm --silent scene:brief <id> <scene-id>` | Reads a scene's entrances, props, hotspots, visual direction, and linked asset records for authoring. |
| `pnpm game:dev <id> [--port <port>]` | Starts or reuses the game's loopback dev server. New games get an available port from 5180 by default. An explicit port applies on startup and fails if busy. |
| `pnpm game:validate <id>` | Checks game metadata, asset records, and referenced files. |
| `pnpm game:test <id>` | Validates the game, then runs its Vitest suite. |
| `pnpm game:build <id>` | Validates and type-checks the game, then builds to `games/<id>/dist/`. |
| `pnpm game:export <id>` | Builds from fresh inputs and writes `exports/<id>.zip` with `index.html` at the archive root. |

To try the built game, run `pnpm --filter @aigdk-game/<id> preview`. To verify a ZIP, extract it, serve the extracted directory over HTTP, and open it in a browser. Use the HTML5 option when uploading to itch.io. [itch.io HTML5 publishing guide](https://itch.io/docs/creators/html5)

See [architecture and workflow](docs/architecture.md) for package boundaries, content, assets, and release checks.

See [DevKit authoring](devkit/authoring/README.md) for asset reuse, image prompting, and writing guidance.
