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

## Game commands

Replace `<id>` with a lowercase game ID such as `my-game`. After creating a game, run `pnpm install` to link its dependencies and update the shared lockfile.

| Command | What it does |
| --- | --- |
| `pnpm game:create <id> --title "My Game"` | Creates an empty SPA in `games/<id>/`. The title defaults to the ID. |
| `pnpm game:dev <id> --port 5173` | Starts Vite on localhost. Run another game on a different port. A busy port fails explicitly. |
| `pnpm game:validate <id>` | Checks game metadata, asset records, and referenced files. |
| `pnpm game:test <id>` | Validates the game, then runs its Vitest suite. |
| `pnpm game:build <id>` | Validates and type-checks the game, then builds to `games/<id>/dist/`. |
| `pnpm game:export <id>` | Builds from fresh inputs and writes `exports/<id>.zip` with `index.html` at the archive root. |

To try the built game, run `pnpm --filter @aigdk-game/<id> preview`. To verify a ZIP, extract it, serve the extracted directory over HTTP, and open it in a browser. Use the HTML5 option when uploading to itch.io. [itch.io HTML5 publishing guide](https://itch.io/docs/creators/html5)

See [architecture and workflow](docs/architecture.md) for package boundaries, content, assets, and release checks.
