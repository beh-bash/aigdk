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
- Keep approved originals byte-for-byte under `assets/masters/` and supporting references under `assets/references/`. Put new masters under `images/`, `audio/`, or `icons/` inside the masters directory. A downloaded MP3 can stay MP3. Studio saves new attachments in the matching folder and enables automatic delivery. Existing registered paths remain valid.
- Register one record per asset in `content/assets.json`. Set its media kind, provenance, and usage rights. With managed delivery, put the primary master first in `sourceFiles`. Scene, prop, and sound uses refer to the same stable asset ID.
- Use the same canonical file for several references within a project when the file is genuinely the same. Preserve ID links and provenance if an approved asset moves. Older records can keep their manual `runtime` path under `src/assets/`.
- Run the existing game validator after changing its manifest. Ask the creative director to review changes to established designs and decisions that make an asset part of a shared library.

## Game icons

Use **Import icon** in Studio’s Assets sidebar to search React Icons, filter by pack, or choose a local SVG. Start with Game Icons for inventory, abilities, and status effects. Use the original author's SVG when the catalog snapshot is missing an icon. Use the same import for original SVGs you draw or author with Codex. The import creates an image asset with `purpose: "icon"` and a stable ID. Register SVG illustrations through the regular image attachment workflow.

- Set the icon grid, fill or stroke treatment, and palette in the game’s visual direction. Use a square `viewBox` for families of small UI glyphs and leave consistent optical padding. Match the rest of the set. Lucide-style glyphs use a 24×24 grid and a 2-unit stroke.
- Keep the background transparent unless a badge or tile is deliberately part of the asset. Use simple vector paths. For inline React icons that follow theme colors use `currentColor`. For standalone SVG images set the intended colors in the SVG itself, since external images do not inherit the surrounding text color. Check the icon at its smallest in-game size and on the actual backgrounds.
- Export static UTF-8 SVG with a positive `viewBox`. Studio supports simple shapes and paths, transforms, local gradients, masks, and clipping. Flatten or remove embedded CSS, text intended as artwork, scripts, fonts, and external references before importing.
- Record each source, author credit, and license requirements. The picker pre-fills pack license details and asks for credits for attribution-required Creative Commons packs. Keep any additional license text or attribution required by the source with the game’s distribution.

## Browser delivery

Import a managed asset by ID. The game template includes the DevKit plugin and the import types.

```ts
import roomImage from 'virtual:aigdk-media/room-image';
```

- **Automatic** keeps image dimensions and generates WebP for still PNG and JPEG masters when the result is smaller. Opaque images use high quality compression. Images with transparency use lossless compression. Already compatible formats such as WebP, AVIF, and GIF pass through.
- **Lossless** uses lossless WebP for an image when it saves space. **Original file** uses the master as delivered. Compare Original and Game-ready in Studio for scenes with subtle gradients or fine textures.
- Short WAV effects and already compressed audio pass through. WAV files over 128 KiB can produce smaller Ogg Opus files when FFmpeg with `libopus` is on PATH. Without it they ship as WAV. Use Original file when the game needs a particular audio format.
- SVG icons pass through at their original vector resolution. Import the icon by asset ID as above. The build records source and rights in `icon-credits.txt` for SVGs imported through the media plugin.
- DevKit caches results in the game's ignored `.cache/aigdk-media/`. Playtest and export use the same policy. Confirm the exported asset in context before release.
