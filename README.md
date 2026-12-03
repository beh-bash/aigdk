# AI GDK

**AI GDK (AI Game Development Kit)** is an open-source toolkit for building cinematic 2D adventures that run in the browser. Use Studio to draw clickable areas and connect scenes, use Codex to help author game content, and export a standalone web build.

The repository includes **Signal Room**, a short point-and-click puzzle that demonstrates scene variants, interactive hotspots, inventory, and linked scenes.

![AI GDK Studio showing the Signal Room drawer scene, clickable hotspots, and the scene Inspector](docs/studio-preview.jpg)

## Play Signal Room

You’re in a coastal relay station. Explore the room, find the key, and unlock the exit. Download `signal-room.zip` from the [GitHub releases page](https://github.com/beh-bash/aigdk/releases), then extract it. If you have Python 3, run `python -m http.server 8000 --bind 127.0.0.1` from the extracted folder and open `http://127.0.0.1:8000` in your browser. To see how the puzzle is built, open the project in Studio below.

## Run Studio from source

Install [Node.js](https://nodejs.org/en/download) 24 or newer, [pnpm](https://pnpm.io/installation) 12.18.0, and [Git LFS](https://git-lfs.com/). pnpm is the supported package manager for the workspace and is used by GitHub Actions.

```sh
git clone https://github.com/beh-bash/aigdk.git
cd aigdk
git lfs install --local
git lfs pull
pnpm install --frozen-lockfile
pnpm studio
```

Open the URL printed by Studio and choose **Signal Room** from **Projects**. In **Scenes**, select a hotspot on the canvas and inspect its interaction. Open **Flow** to see how the scenes connect, or click **Playtest** to run the game in a new tab.

The editor, playtest, and export work without a Codex account. Studio’s optional chat requires a locally installed, signed-in Codex CLI. This is an early preview, so project formats and engine interfaces may change. [Studio guide](apps/studio/README.md)

To run the exact source for a release, add `--branch v0.1.0` to the clone command, replacing `v0.1.0` with the release tag you want.

To build a playable ZIP of the demo, run `pnpm game:export signal-room`. The ZIP goes to `exports/signal-room.zip`.

## How it fits together

- **Studio** is the visual editor for game records, scene geometry, scene flow, and playtest.
- **DevKit** owns game scaffolding, validation, asset preparation, export, and shared authoring guidance.
- **Engine packages** provide the reusable runtime and content contracts. Each game owns its content, presentation, and game-specific mechanics.

Studio and Codex edit the same project files. Read the [architecture](docs/architecture.md) for the package boundaries and the [authoring guides](devkit/authoring/README.md) for asset reuse, image prompting, and writing.

See [design direction](docs/design-direction.md) for the kinds of games AI GDK is built for and the [roadmap](docs/roadmap.md) for current milestones.

## Game commands

Replace `<id>` with a lowercase game ID such as `my-game`. After creating a game, run `pnpm install` to link its dependencies and update the shared lockfile.

Keep private games in a separate private checkout. Studio currently discovers games under the current checkout’s `games/` directory. Use a private copy of the AI GDK workspace to develop those games with Studio.

| Command | What it does |
| --- | --- |
| `pnpm game:create <id> --title "My Game"` | Creates an empty SPA and saves its editable visual direction. Use `--look <id>` for a saved look or `--look-file <file>` for a custom one. |
| `pnpm look:list` | Lists the visual looks available for new games. |
| `pnpm --silent scene:brief <id> <scene-id>` | Reads a scene's entrances, props, hotspots, visual direction, and linked asset records for authoring. |
| `pnpm game:dev <id> [--port <port>]` | Starts or reuses the game's loopback dev server. The operating system assigns a free port by default. An explicit port applies on startup and fails if unavailable. |
| `pnpm game:validate <id>` | Checks game metadata, asset records, and referenced files. |
| `pnpm game:test <id>` | Validates the game, then runs its Vitest suite. |
| `pnpm game:build <id>` | Validates and type-checks the game, then builds to `games/<id>/dist/`. |
| `pnpm game:export <id>` | Builds from fresh inputs and writes `exports/<id>.zip` with `index.html` at the archive root. |

To try the built game, run `pnpm --filter @aigdk-game/<id> preview`. To verify a ZIP, extract it, serve the extracted directory over HTTP, and open it in a browser. Use the HTML5 option when uploading to itch.io. [itch.io HTML5 publishing guide](https://itch.io/docs/creators/html5)

## Contributing

Run `pnpm typecheck` and `pnpm test` before opening a pull request. See [Contributing](CONTRIBUTING.md) for how this project uses commits, pull requests, and releases.

## License

AI GDK and the example game code use the [MIT license](LICENSE). The Signal Room artwork and audio are available under the [demo media terms](games/signal-room/media-license.md).
