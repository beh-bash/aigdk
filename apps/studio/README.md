# AIGDK Studio

Studio is the local web app for editing AIGDK games with Codex. Run `pnpm studio` and open `http://127.0.0.1:5174/` in your browser. Choose a game from **Projects** in the top bar.

The left sidebar starts with **Overview**, **Scenes**, and **Assets** tabs and can collapse to icons. The top bar switches the center between **Canvas** and **Flow**. The right sidebar switches between **Inspector** and **Codex** and can be hidden from the top bar. The workspace stays fixed while each panel scrolls independently.

Use **Inspector** to edit the selected scene’s title, summary, group, and asset references. Scenes with the same group appear together in the left sidebar. **Scene contents** in Inspector lists entrances, props, hotspots, and asset references. Select a hotspot or reference there to inspect it.

**Settings** controls style, color, and mode independently. Lyra with Neutral is the default. Soft changes typography and corners. Slate, Blue, and Violet are available alongside Neutral. Light, Dark, and System apply to the whole workspace, including the scene graph. Studio remembers these choices in your browser.

1. Open **Canvas** and choose a scene. Canvas opens fitted to the available space and shows the actual zoom ratio. Click the percentage to reset to 100%, where the scene is 1080 pixels tall. Use **Fit canvas** to return to the fitted view. Drag the background to pan. Use **New hotspot** or **New polygon** in Inspector. For a polygon, click each vertex, finish the polygon, then drag the handles to refine it. Studio writes normalized geometry to the game's `content/scenes.json`.
2. Select the hotspot and send a request in **Codex**. The context chip shows what Studio will send with your message. The selected game is always included. Ask Codex to implement the interaction, then review the resulting project changes.
3. Use **Playtest** beside Canvas and Flow to start or reuse that game's development server and open the game in a new browser tab. **Stop playtest** stops that server. Studio and the CLI share the same per-game server lock.

**Flow** shows scenes, hotspots, props, and referenced assets. Use **Add scene** in Flow or the sidebar to create a scene. Click the zoom percentage to reset to 100%, or use **Fit flow** to frame the graph. Drag a scene or hotspot’s connector to the destination scene to save a link. Game code decides when the player can follow the links. **Overview** includes validation and links to affected records.

In **Assets**, the sidebar shows the folders from registered source and runtime paths. Select an entry to see its metadata and preview its media.

Use **New asset** or **Add scene** to create a record before it has media. Attach an existing file from the asset view or scene Inspector, or choose **Create and draft in Codex** to prepare a request in the current conversation.

## Codex connection

Embedded chat needs the Codex CLI installed and signed in under the Windows user running Studio. Run `codex login status` to check. If the executable is outside PATH, set `AIGDK_CODEX_BIN` to its path before starting Studio.

**Recent chats** lists saved Codex conversations for this workspace. Studio remembers your selected chat per game in the browser and restores its transcript after refresh. **Open in Codex Desktop** opens that conversation. Return to Studio to read saved changes from Desktop. **New chat** clears the selection and starts a separate conversation on the next send.

Codex allows one client to write to a chat at a time. If another client is using the selected chat, Studio keeps the draft and offers to copy it with the selected scene or hotspot so you can paste it into that chat in Desktop.

Use the microphone in a supported browser to dictate into the composer, then review or edit the text before sending. Dictation uses the browser’s speech-recognition service and needs microphone permission.

Studio uses Codex workspace sandboxing for turns. The chat supports edits and commands inside the workspace. Interactive approvals and tool input are pending.

## Develop Studio

`pnpm studio` serves the client and its loopback API with hot reload. `pnpm studio:dev` uses that same listener. `pnpm studio:build` type-checks and builds the client. Stop the listener with Ctrl+C in the session that started it.

Studio uses shadcn's Base UI component patterns, React Flow for the scene graph, and Zustand for shared client state and Codex sessions. Follow the [Studio state management guide](state-management.md) when adding views or actions. Codex App Server events stream through Studio's local API to the chat panel. See the [shadcn AI Elements patterns](https://ui.shadcn.com/docs/ai-elements) and [Codex App Server protocol](https://developers.openai.com/codex/app-server).
