# AI GDK Studio

Studio is the local web app for editing AI GDK games with Codex. Run `pnpm studio` and open `http://127.0.0.1:5574/` in your browser. Choose a game with **Switch project** in the **Project** sidebar header.

**Projects** lists recent games and supports search and creation. Run `pnpm install` in the workspace before playtesting a new project. **Move to trash** moves the project into `.aigdk-trash/` and shows its saved path. To recover it, move that folder back to `games/<original-id>/`.

The left rail starts with the navigation toggle and **Project**, followed by **Scenes**, **Game Content**, **Assets**, and **Playtest**. **Settings** sits at the bottom. The sidebar keeps the Studio title and version, section actions, and search above the scrolling results. On wide windows, drag the inner edge of either sidebar or focus its divider and use the arrow keys. Navigation opens at 16 rem and resizing it only affects the current session. Studio remembers the right panel's width and limits how far it can grow to leave room for the workspace. The breadcrumb bar shows your current selection on the left and the **Inspector** and **Codex** panel toggle on the right. Use **Canvas** and **Flow** at the top left of the scene workspace. Studio checks for file changes automatically and shows **Retry** if it cannot read the workspace.

Open **Project** and choose **Summary**, **Visual direction**, or **Validation** from the left sidebar. In **Visual direction**, edit the game's own `design/visual-direction.json` or load a DevKit template as a starting point. **Save visual direction** writes the draft to the game. **Save as template** copies the draft into the DevKit library under a new ID. If Codex or another editor changes the file while you work, reload the file before saving again.

**Settings** opens the **Appearance** workspace. Hover or highlight a style to see it in the preview. Select the style to apply it across Studio, or press Escape to close the menu without changing styles. Font menus show samples grouped by Sans, Mono, and Serif. Use the gear again to return to the work you had open.

Use the [game content guide](../../devkit/authoring/game-content.md) to author related records. In a dialogue, pick speakers, portrait positions, poses, and choices. Click a scene with variants to expand or collapse its row, then choose **Default** or a named variant to preview its artwork. Open a link in Inspector to jump from a hotspot to its puzzle, dialogue, or encounter.

Use **Inspector → Scene** for title, summary, group, and location, **Contents** for interactions, and **Media** for the background, variants, and asset references. Selecting a hotspot shows its settings in Inspector. Selections update Inspector while keeping the active tool tab. Selecting a route in Flow shows its source, destination, and known requirements, with an action to open the draft or hotspot on Canvas.

**Settings → Appearance** lets you switch between Vega, Nova, Maia, Lyra, Mira, Luma, Sera, and Rhea, and choose a base color and accent independently. Light, Dark, and System apply to the workspace, including the scene graph. Studio defaults to Lyra, Neutral for both colors, Geist Mono for body text, JetBrains Mono for headings, and Lucide icons. Studio remembers your choices in your browser.

**Workspace layout** defaults to **Docked**. **Islands** adds space between the workspace panels and uses the selected style's surface radius.

**Neutral OLED** uses pure black workspace surfaces and softer gray text in dark mode. In light mode it uses the standard Neutral palette. **High contrast** uses pure black or pure white surfaces with stronger dividers and focus rings.

1. Choose a scene in the sidebar to open its canvas. Canvas opens fitted to the available space and shows the actual zoom ratio. Click the percentage to reset to 100%, where the scene is 1080 pixels tall. Use **Fit canvas** to return to the fitted view. Click the background to select the scene. Drag with the middle mouse button to pan in Canvas or Flow. Use **New hotspot** or **New polygon** in Inspector. For a polygon, click each vertex, finish the polygon, then drag the handles to refine it. Studio writes normalized geometry to the game's `content/scenes.json`.
2. In **Codex**, use **+** to attach a scene, scene variant, hotspot, catalog record, or media asset. The picker puts recently selected references first and searches by name. Attachments stay with that chat as you browse, and you can remove them from the composer. Use **Mark points on scene** beside **+**, click each spot on the artwork, then choose **Done**. Points keep their scene and variant, and their numbers update as you remove them. Studio sends the game ID, validated records, point coordinates, and paths to the related media. Ask Codex to implement the interaction, then review the resulting project changes.

   In browsers with Region Capture, **Capture Studio** asks you to share the current Studio tab and immediately attaches an image of the full Studio view. Open the attachment if you want to review the screenshot or add markers.
3. Use **Playtest** below **Assets** in the rail to start or reuse that game's development server and open the game in a new browser tab. The operating system assigns a free local port when starting a server. While it runs, the same button stops the server and **Open playtest tab** appears below it. Studio and the CLI share the same per-game server lock.

**Scenes** shows authored folders and groups each scene's children under **Variations**, **Objects**, and **Interactions** where applicable. Canvas and Flow share that tree. Manage scene asset references in Inspector under **Media**. **Game Content** holds reusable records, including **Characters**, **Creatures**, **Groups**, **Dialogue**, and **Interactables**. An interactable supplies rules that a scene interaction can trigger. Media lives in **Assets**. Each sidebar searches its own records and keeps the path to each result visible.

Select a record type under **Game Content** to open its collection in the main view. The collection shows names, summaries, and where each record is used. Its search is scoped to the collection. Open a row to edit it, preview its artwork and variants when available, and see its usage and references in Inspector. Use **Back to** the collection to return to the same search.

Open **Linked content** in the Inspector to follow a scene or hotspot's references. **Back to scene** restores the scene, variant, and hotspot you came from. For reusable records and assets, **Used by** jumps to the authored scene, hotspot, or record that references them. Studio uses the same reference rules as project validation and deletion. **Play dialogue** previews the current draft with the shared runtime, including choices, portraits, and authored transitions.

Flow reads the game's authored routes and uses the same folders as the Scenes tree. It draws one connection per scene pair and uses arrows to show the authored directions. Select a connection to reveal the two scenes and their related rows in the tree. If several routes share the line, choose one in Inspector to select its interaction. A line with one route selects that row directly. If the game declares a `startSceneId`, Flow marks that scene **Start**. Playtest to verify routes controlled by game code.

Select a scene or variant in the sidebar to center its node in Flow. Selecting an interaction or a placed prop keeps the current scene view. In Flow, Inspector shows its exact authored route or lets you choose among its possible destinations. Clicking visible props on Canvas selects their prop row and keeps the hotspot available for editing. Click a Flow card to inspect the scene or double-click it to open its canvas. Use **Add scene** in the **Scenes** header. Drag from an outlet to a destination card to save a draft interaction, attach the route to an available hotspot, or **Ask Codex**. A draft appears under **Interactions** and becomes playable when you draw or set its clickable area on Canvas. Flow uses a dashed line when all its routes are drafts. Older entrance records appear as drafts and are converted when you open them on Canvas from the route inspector. Click the zoom percentage to reset to 100%, or use **Fit flow** to frame the graph.

Use the delete action on a selected route, hotspot, scene, variant, World or Story record, or asset record. Scene, variant, content, and asset rows also offer deletion on right-click. Studio asks for confirmation and blocks deletions that would leave authored references broken. Asset record deletion preserves the original files. Routes defined by shared puzzle or story effects are edited in Story.

Ungrouped scenes appear at the root of the sidebar. Drag a scene above or below a row to place it at the line. Drop on a group heading to place it at the end of that group, or drag to the full-width line at the top or bottom of the tree to place it at that end of the root. Drag a folder above or below a top-level row to reorder the whole folder. With a scene row focused, **Alt+↑** and **Alt+↓** reorder it among its siblings. Use **Scene group** in Inspector or Add scene to change or create a group by name. Scene folders and their membership carry into Flow. The graph positions them to keep connections readable.

Studio prepares Flow while Canvas is open and reuses the layout while its inputs stay the same. It remembers your last scene view when you visit a collection or asset and return to Scenes. Flow keeps each project's pan and zoom while Studio is open. If you choose a different scene in another view, Flow centers that scene when you return and keeps your zoom. Switching variants within the same scene keeps the camera position.

The **Assets** sidebar shows registered files in their folders, with icons for images, audio, and SVG icons. Selecting an image opens its canvas. Use **Inspector** to switch between original and game-ready versions, compare file sizes, or change the delivery policy.

Use **Import assets** in the **Assets** header to drop or browse for multiple image, audio, or SVG files. **Generate with Codex** is next to it. Review each title, ID, and any source and usage rights, then import the queue. Studio reports failures per file and keeps successful imports. Use the **Icon library** tab in the importer to search built-in packs and review their licenses. Uploaded SVGs and library icons appear in **Assets**.

Use **Generate with Codex** or **Add scene** to create a record before it has media. Attach the original from the asset view or scene Inspector, or choose **Create and draft in Codex** to prepare a request in the current conversation. DevKit prepares browser media from the same record for playtest and export.

## Codex connection

Embedded chat needs the Codex CLI installed and signed in under the Windows user running Studio. Run `codex login status` to check. If the executable is outside PATH, set `aigdk_codex_bin` to its path before starting Studio.

**Recent chats** lists saved Codex conversations for this workspace. Studio remembers your selected chat per game in the browser and restores its transcript after refresh. **Open in Codex Desktop** opens that conversation. Return to Studio to read saved changes from Desktop. **New chat** clears the selection and starts a separate conversation on the next send.

Codex allows one client to write to a chat at a time. If another client is using the selected chat, Studio keeps the draft and offers to copy it with the selected scene or hotspot so you can paste it into that chat in Desktop.

Use the microphone in a supported browser to dictate into the composer, then review or edit the text before sending. Dictation uses the browser’s speech-recognition service and needs microphone permission.

Studio uses Codex workspace sandboxing for turns. The chat supports edits and commands inside the workspace. Interactive approvals and tool input are pending.

## UI patterns

- Use the same `--panel` surface for Codex chat history and attachment popovers. Keep menu rows and their hover and selection backgrounds inside the scroll viewport. Truncate long labels visually while preserving the full button name for assistive technology and pointer users. Verify long labels and active rows in both light and dark modes.

- Reuse shared controls such as `Button`, `IconButton`, `Input`, `InputGroup`, and Base UI `Popover` rather than styling one-off controls. Use the `ScrollArea` component for scrollable panels and popovers so they share Studio's custom, theme-aware scrollbar.
- Use `--canvas` for work surfaces and `--panel` for panel surfaces. Use `--text`, `--muted`, `--line`, `--control-line`, `--hover`, `--selected`, `--focus`, and the scrollbar tokens for the rest of the interface. Avoid hard-coded black and white surfaces; honor the selected color scheme and theme.
- Use `--font-body` for content and `--font-chrome` for compact controls and navigation. Use the Lucide exports in `studio-icons.tsx` for Studio controls. If Lucide has no suitable symbol, add an individual fallback from React Icons that matches the surrounding controls.
- Search fields should use the shared Search icon and a themed input wrapper. Keep menus and popovers on an intentional panel surface, with keyboard-accessible search, focus states, and labels.
- Use the shared `Badge` for compact statuses, counts, and metadata. Use wrapping icon and text labels inside the Codex composer for attachments, with separately labeled remove controls.
- Use a Base UI `AlertDialog` with the shared Studio dialog styles when users must confirm an action that discards saved settings or moves a project to trash. Describe the effect, put Cancel first, and use the shared destructive button variant for the confirmation.
- At narrow widths, both sidebars start closed and can open over the workspace one at a time. Click outside a panel or press Escape to close it. Returning to a wide window restores the previously docked panels. Marking scene points dims the surrounding workspace and moves the Codex overlay out of the way. Choose **Done** or press Escape to return to the composer.

## Develop Studio

`pnpm studio` serves the client and its loopback API with hot reload. `pnpm studio:dev` uses that same listener. `pnpm studio:build` type-checks and builds the client. Stop the listener with Ctrl+C in the session that started it.

Studio uses shadcn's Base UI component patterns, React Flow for the scene graph, and Zustand for shared client state and Codex sessions. Follow the [Studio state management guide](state-management.md) when adding views or actions. Codex App Server events stream through Studio's local API to the chat panel. See the [shadcn AI Elements patterns](https://ui.shadcn.com/docs/ai-elements) and [Codex App Server protocol](https://developers.openai.com/codex/app-server).

### Sidebar navigation

- Reuse `sidebar-navigator`, `sidebar-row`, and `sidebar-label` from [Studio styles](src/styles.css) for sidebar sections, groups, and records. Rows share the Studio chrome font, 32 px minimum height at the default font scale, start alignment, and theme tokens for hover, focus, and selection. Keep name casing as authored. Truncate long labels visually and keep their full names available to keyboard and assistive technology users.
- Use a ghost button for a selectable row and `aria-current` for the active entry. Use a disclosure with `aria-expanded` and the shared `sidebar-chevron` for expandable groups. Use `sidebar-branch` for nested rows and `sidebar-count` for counts at the end. Add icons where they identify a section, folder, or file type.
- Keep creation actions above the list. Use tooltip-labeled icon buttons in the header when the actions fit there. Use tabs for modes such as Images, Audio, and Files and the shared ScrollArea for the navigation pane.
