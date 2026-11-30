# AIGDK Studio

Studio is a local, read-only browser app for the Codex sidebar. Use **Overview** to inspect the current game's metadata, **Assets** to browse registered media and provenance, and **Checks** to see the same validation issues as the game CLI. Studio checks for changes every three seconds and has a **Refresh** button. Image and audio previews use supported runtime derivatives referenced by the asset manifest.

The **Scenes** tab shows authored entrances, props, references, and hotspot bounds. Links from **Checks** open the exact record and can be pasted into chat to identify what needs attention.

## Open in Codex

1. On the first user turn of a new AIGDK chat, run `pnpm studio` from the repo root in a retained terminal session. Do the same on an explicit **Open Studio** request. The command starts Studio or returns the existing instance for this checkout on `http://127.0.0.1:5174/`. Keep the session running if it started the server.
2. If the chat already identifies a game, validate its ID against the workspace and append `?game=<id>` to preselect it. Otherwise use the root URL.
3. Call Codex's `open_in_codex` tool with `placement: "right"` and a browser target containing that URL. Continue the user's request. If the panel tool is unavailable, use the verified local URL. If startup reports a port conflict, report it and continue the task. Always use port 5174.

## Develop Studio

`pnpm studio` serves the Studio client and its read-only API with hot reload. `pnpm studio:dev` uses that same listener. `pnpm studio:build` type-checks and builds the client. Stop the listener with Ctrl+C in the session that started it.
