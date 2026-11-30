# AIGDK Studio

Studio is the local web app for editing AIGDK games with Codex. Run `pnpm studio` and open `http://127.0.0.1:5174/` in your browser. Choose a game from **Projects** in the top bar.

The left sidebar shows scenes and workspace views. The top bar switches the center between **Canvas** and **Flow**. The right panel switches between **Inspector** and **Codex**. Use the header controls to collapse either sidebar to its icons. The workspace stays fixed while each panel scrolls independently.

Use **Inspector** to edit the selected scene’s title, summary, group, and asset references. Scenes with the same group appear together in the left sidebar. **Scene contents** in Inspector lists entrances, props, hotspots, and asset references. Select a hotspot or reference there to inspect it.

**Settings** controls style, color, and mode independently. Lyra with Neutral is the default. Soft changes typography and corners. Slate, Blue, and Violet are available alongside Neutral. Light, Dark, and System apply to the whole workspace, including the scene graph. Studio remembers these choices in your browser.

1. Open **Canvas** and choose a scene. Zoom, pan, fit, or enter fullscreen using the floating controls. Use **New hotspot** or **New polygon** in Inspector, or right-click on the canvas. For a polygon, click each vertex, finish the polygon, then drag the handles to refine it. Studio writes normalized geometry to the game's `content/scenes.json`.
2. Select the hotspot and send a request in **Codex**. The context chip shows what Studio will send with your message. The selected game is always included. Ask Codex to implement the interaction, then review the resulting project changes.
3. Use **Playtest** beside Canvas and Flow to start or reuse that game's development server and open the game in a new browser tab. **Stop playtest** stops that server. Studio and the CLI share the same per-game server lock.

**Flow** shows scenes, hotspots, props, and referenced assets. Right-click to add a scene or connect the selected scene. Drag a scene or hotspot’s connector to the destination scene to save a link. Game code decides when the player can follow the links. **Overview**, **Assets**, and **Checks** show project metadata, media, and validation. Checks link to the affected record.

In **Assets**, the sidebar shows the folders from registered source and runtime paths. Select a file to preview it and see the associated asset record.

## Codex connection

Embedded chat needs the Codex CLI installed and signed in under the Windows user running Studio. Run `codex login status` to check. If the executable is outside PATH, set `AIGDK_CODEX_BIN` to its path before starting Studio. Studio starts a local App Server over standard input and output on each turn. While the page and Studio server stay open, subsequent prompts in that game resume the same conversation. Start **New chat** to clear it.

Studio uses Codex workspace sandboxing for turns. The chat supports edits and commands inside the workspace. Interactive approvals and tool input are pending.

## Develop Studio

`pnpm studio` serves the client and its loopback API with hot reload. `pnpm studio:dev` uses that same listener. `pnpm studio:build` type-checks and builds the client. Stop the listener with Ctrl+C in the session that started it.

Studio uses shadcn's Base UI component patterns, React Flow for the scene graph, and React state for selection and chat. Codex App Server events stream through Studio's local API to the chat panel. See the [shadcn AI Elements patterns](https://ui.shadcn.com/docs/ai-elements) and [Codex App Server protocol](https://developers.openai.com/codex/app-server).
