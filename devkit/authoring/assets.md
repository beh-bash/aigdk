# Asset ownership and reuse

Apply this workflow to images, audio, typography, icons, visual themes, and UI elements. Start with the intended use and the delivery format. Check the game's manifest, approved references, and any existing shared sources. A match must fit the creative direction, read clearly in context, and carry the rights needed for the new use. Use an approved match as it is or make a derivative when the original needs to stay intact.

| Situation | Where it belongs |
| --- | --- |
| Made for a particular character, location, scene, puzzle, menu, or visual identity | Keep it with that game. |
| Might be helpful elsewhere someday | Keep the canonical file local and note the possible use in the game's asset notes if it would help a future search. |
| Serves a named second game, or the creative director wants a shared set from the outset | Confirm that rights cover both uses. Agree on a shared home, scope, and ownership. Give it one canonical source and a stable ID. |

A component, its visuals, and the screen that uses it can be shared independently. A shared React dialog can handle focus and keyboard input. Its frame artwork and layouts may stay with the game. A theme or icon set can be used by several games when that relationship is intentional. Put reusable UI code in the shared UI package after its interface and theming needs are clear. Keep game-specific mechanics, menus, and interaction decisions close to the game.

## Store and review

- Keep drafts and temporary inputs in ignored workspace storage. Verify that approved files are accessible at their real paths before recording them. Save revisions as new files when published scenes or other assets refer to an existing version.
- Keep approved source files under the game's `assets/masters/` or `assets/references/`. Put browser-ready game derivatives under `src/assets/`. Confirm the exported file's dimensions or audio format and inspect it in its intended context.
- Add approved assets used by the game to `content/assets.json`. Use its existing fields for ID, media kind, source files, optional runtime file, provenance, and usage rights. Use nearby production notes for the subject, approved variants, reference IDs, or generation details when they matter to future work.
- Use the same canonical file for several references within a project when the file is genuinely the same. Preserve ID links and provenance if an approved asset moves. Keep project-local runtime copies through the supported asset paths until a shared asset delivery mechanism is needed.
- Run the existing game validator after changing its manifest. Ask the creative director to review changes to established designs and decisions that make an asset part of a shared library.
