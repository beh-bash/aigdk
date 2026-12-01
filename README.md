# AIGDK

**AIGDK (AI Game Development Kit)** brings together a visual editor, AI-assisted authoring tools, and a reusable runtime for cinematic 2D narrative and adventure games. Build scenes in Studio, author content with Codex, and export each game as a standalone browser app.

The repository includes **Signal Room**, a short point-and-click puzzle that demonstrates scene variants, interactive hotspots, inventory, and linked scenes.

![AIGDK Studio showing the Signal Room drawer scene, clickable hotspots, and the scene Inspector](docs/studio-preview.jpg)

## Try the demo

Use [Node.js](https://nodejs.org/en/download) 24 or newer, [pnpm](https://pnpm.io/installation) 12.18.0, and [Git LFS](https://git-lfs.com/). Clone the repository and run these commands from its root.

```sh
git lfs install --local
git lfs pull
pnpm install --frozen-lockfile
pnpm studio
```

Open the printed URL and choose **Signal Room** from **Projects**. Open a scene, select a hotspot in its canvas, and inspect its interaction. Open **Flow** to follow the connection to the next scene. Click **Playtest** to open the game in a new tab. Studio’s embedded Codex chat uses a local Codex CLI sign-in. The editor and playtest work without it. [Studio guide](apps/studio/README.md)

To build a playable ZIP of the demo, run `pnpm game:export signal-room`. The ZIP goes to `exports/signal-room.zip`.

## How it fits together

- **Studio** is the visual editor for game records, scene geometry, scene flow, and playtest.
- **DevKit** owns game scaffolding, validation, asset preparation, export, and shared authoring guidance.
- **Engine packages** provide the reusable runtime and content contracts. Each game owns its content, presentation, and game-specific mechanics.

Studio and Codex edit the same project files. Read the [architecture](docs/architecture.md) for the package boundaries and the [authoring guides](devkit/authoring/README.md) for asset reuse, image prompting, and writing.

## Game commands

Replace `<id>` with a lowercase game ID such as `my-game`. After creating a game, run `pnpm install` to link its dependencies and update the shared lockfile.

Keep private games in a separate private checkout. Studio currently discovers games under the current checkout’s `games/` directory. Use a private copy of the AIGDK workspace to develop those games with Studio.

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

## Contributing

Run `pnpm typecheck` and `pnpm test` before opening a pull request. See [Contributing](CONTRIBUTING.md) for how this project uses commits, pull requests, and releases.

## License

AIGDK and the example game code use the [MIT license](LICENSE). The Signal Room artwork and audio are available under the [demo media terms](games/signal-room/media-license.md).
