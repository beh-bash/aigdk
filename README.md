# AI GDK

**AI GDK (AI Game Development Kit)** is an open-source toolkit for story-driven, point-and-click games that run in a browser. Build a game from illustrated scenes, close-ups, and conversations. A locked door might open with a key or after you persuade someone to let you in. Both routes can lead to the same room, and what you did to get there can change what happens inside.

OpenAI Codex has been the primary author of the code from the first commit. Behdad Bashiripour directs and maintains the project.

## Start a game

Install [Node.js](https://nodejs.org/en/download) 24 or newer and [pnpm](https://pnpm.io/installation) 12.18.0.

```sh
git clone https://github.com/beh-bash/aigdk.git
cd aigdk
pnpm install --frozen-lockfile
pnpm game:create my-game --title "My Game"
pnpm install
pnpm studio
```

Open the URL Studio prints and switch to **My Game** from **Project**. Add a scene, attach an image, and draw a clickable area in **Canvas**. Open **Flow** to see how scenes connect. **Playtest** opens the game in a new tab. A newly created game shows a starter screen until its game code reads and displays the authored scenes. [Game content guide](devkit/authoring/game-content.md)

Use [Git LFS](https://git-lfs.com/) when tracking the game's source artwork and audio.

The editor, playtest, and export run without a Codex account. To use the optional Codex panel, install and sign in to the Codex CLI. [Studio guide](apps/studio/README.md)

## How a game is put together

- A **scene** is a playable viewpoint. It can be a room, a close-up, or another angle on the same place. A **variant** shows a different state of that view, such as a room after the lights go out.
- A **scene interaction** is a trigger placed in a scene. A clickable light switch can call an **interactable**, which holds reusable rules for what happens. Puzzles can use several steps and share rules across scenes.
- A **story beat** applies a named set of effects, such as changing the room variant and playing a sound. An **encounter** has participants and possible outcomes. The game supplies the rules for resolving a negotiation, chase, or fight.

**Studio** edits scenes, game content, and assets. **DevKit** creates projects, validates content, prepares media, and exports browser builds. The **engine** handles shared rules such as scene travel, inventory, dialogue, and the effects of player choices. Each game supplies its own presentation and any mechanics it needs beyond those rules. [Architecture](docs/architecture.md) · [Authoring guide](devkit/authoring/README.md)

## Build and export

Run `pnpm game:export my-game` to create `exports/my-game.zip`. Extract the ZIP and serve the folder over HTTP to test it. For example, run `python -m http.server 8000 --bind 127.0.0.1` from the extracted folder and open `http://127.0.0.1:8000`.

| Command | What it does |
| --- | --- |
| `pnpm game:create <id> --title "My Game"` | Creates a blank game with editable visual direction. |
| `pnpm look:list` | Lists the visual direction templates. Use `--look <id>` when creating a game to start from one. |
| `pnpm --silent scene:brief <id> <scene-id>` | Prints the scene's interactions, props, visual direction, and linked assets. |
| `pnpm game:dev <id>` | Starts the local game server. Use `--port <port>` to request a specific port. |
| `pnpm game:validate <id>` | Checks game data, asset records, and referenced files. |
| `pnpm game:test <id>` | Validates the game and runs its tests. |
| `pnpm game:build <id>` | Builds the game to `games/<id>/dist/`. |
| `pnpm game:export <id>` | Makes a fresh ZIP with `index.html` at its root. |

Studio finds games in the checkout's `games/` directory. Develop private games in a private checkout of the toolkit.

## Project status

AI GDK is in development. Project formats and engine interfaces may change. The [design direction](docs/design-direction.md) explains what kind of game we're building toward. The [roadmap](docs/roadmap.md) tracks what the first playable game needs to prove.

Run `pnpm typecheck` and `pnpm test` before opening a pull request. See [Contributing](CONTRIBUTING.md) for the Git workflow.

## License

AI GDK is available under the [MIT license](LICENSE).
