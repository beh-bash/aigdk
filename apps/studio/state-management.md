# Studio state management

Studio uses Zustand for client state shared across views and for the state of a Codex conversation. Game files are the source of truth for authored content. The Studio API writes through DevKit and validates with the shared Zod schemas.

| Owner | State |
| --- | --- |
| [Workspace store](src/studio-store.ts) | Active project, selected scene, variant and hotspot, asset and reference selection, panels, creation and playtest state, the latest workspace snapshot, and handoffs to chat. |
| [Appearance store](src/appearance-store.ts) | Applied style, workspace layout, base color, accent, mode, and fonts. |
| [Chat store](src/chat-store.ts) | Selected thread, current transcript view, composer draft, and turn and history status. Studio creates a fresh store for each mounted game chat. |
| Components and browser APIs | Form drafts before save, pointer gestures, pan and zoom, popover visibility, DOM refs, and request cancellation. |

## Add or change a feature

1. Put a value in the store that owns its lifetime. A selection shared by Canvas, Flow, Inspector, and Codex belongs in the workspace. A text field that only matters while its dialog is open belongs in that dialog.
2. Add a typed action named for the intent. Update related fields in one call. For example, `chooseScene` updates scene and hotspot selection, clears the previous reference, and can open the Canvas or Inspector as part of the same action.
3. Subscribe to the smallest useful piece of state. Use `useShallow` for a selector that returns an object or tuple of existing fields. Derive records from the snapshot and their selected IDs. Put a faster-changing feature subscription in the component rendering it.
4. Keep network requests, event listeners, and DOM effects in their owning component or hook. Abort work on cleanup where possible. Pass the game ID to actions that apply async results. Workspace loads also carry a refresh revision, so a superseded response can't overwrite a newer save or project choice.
5. Send edits through the Studio API. Apply the successful response to the workspace snapshot and let it refresh from disk. The snapshot can be replaced on reload. Keep persisted game data in its validated project files.

```tsx
const target = useStudio((state) => state.target);
const chooseScene = useStudio((state) => state.actions.chooseScene);

// From a Canvas or Flow selection handler
chooseScene(gameId, sceneId, { hotspot: hotspotId, inspect: true });
```

## Persistence and project switching

- The URL carries the selected game and any linked scene, scene variant, hotspot, World or Story record, or asset file. Preserve deep links when adding new navigation.
- Appearance uses the existing `aigdk-studio-appearance` browser key. The left sidebar width is session state. The right sidebar width preference uses `aigdk-studio-tools-width`. The selected Codex thread uses `aigdk-chat:<game-id>`. Codex owns the saved conversation. Studio reloads it through the App Server.
- Appearance changes and hover previews live in the settings view. Only Apply appearance updates the store and browser storage.
- Switching projects clears the previous record selection, creation dialog, and chat handoff. Reloading restores the URL and the persisted preferences and chat ID. Unsaved form and composer text live for the current session.
- JSON holds structured game records and visual direction. Markdown holds prose guidance. Media stays in files. A shared asset library can start with versioned, Git-tracked metadata and approved media. Evaluate SQLite as a rebuildable Studio index when cross-game search or usage queries justify it. Exports continue to package the game’s browser build and its runtime media.
