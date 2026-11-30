# Image production

## Set the game's look

New Game offers the saved looks in `devkit/templates/visual-looks/` and a custom description. It copies the chosen direction into `design/visual-direction.json` inside the game. Use that editable file as the source for future shots. Keep composition, lens choices for a particular shot, and delivery ratios in the brief. Add other game-specific design notes alongside the visual direction as needed.

The starting library includes **Candid photographic realism**, **’90s cyberpunk anime**, and **Clay stop-motion**. For the anime look, use the production lessons from the original *Ghost in the Shell* when combining characters and settings. Design original places and characters, then check their scale and perspective together. [Animation director Kazuchika Kise on layout](https://theghostintheshell.jp/en/feature/interview05_2) · [Mamoru Oshii on location research](https://theghostintheshell.jp/en/feature/interview02_2)

If a game develops a look worth reusing, put its portable direction in a UTF-8 scratch file. Keep the original game's subjects and assets with that project. Save a new template with `pnpm look:save <id> --title <name> --summary <summary> --look-file <file>`. Run `pnpm look:list` to see the library. New games copy the current version when created. Apply later template revisions to an existing design bible as deliberate project edits, with a review of associated art.

## Start with the shot

Read the asset guidance and the game's art direction. Identify the subject, use, framing, delivery ratio, and what the player can see. Check existing art first. Reuse an approved frame if it already serves the beat. Make a new image for a new production need or a meaningful visible change. For a cinematic scene, establish one readable moment and camera position. If the image will sit behind dialogue or be cropped, reserve space and check the intended viewport.

For the casual photographic look, describe a candid photograph taken by someone in the room. Give the camera a position, the people something observable to do, and the light a real source. Ground materials in scale and use. For instance, an overcast skylight can soften the shadows while rain darkens the shoulders of a wool coat. Keep distances, hands and objects, gravity, shadows, and reflections consistent. Use the approved game's palette and genre within that approach.

## Give each reference a job

| Reference | What to carry into the shot |
| --- | --- |
| Approved face | Likeness, age, proportions, hair, and identifying details. |
| Full portrait or current outfit | Build, fit, layers, materials, and costume. Describe a natural stance or action for the new shot. |
| Accepted view of the exact place | Layout, entrances, relative distances, surface materials, and landmarks. Use a related location only for details they share. |
| Prop reference | Shape, construction, material, and recognizable marks. |
| Recent frame or source image | Continuity during a nearby angle or an edit. Specify the change and what to preserve. |

Attach only references that carry useful information. Identify them in attachment order and state what to borrow from each. Favor a clear solo image when identity is ambiguous. Use a brief grounded in approved facts if image attachments are unavailable. Surface that limitation if it matters to likeness or continuity.

## Build and run the brief

1. Write a short UTF-8 brief using the fields below. Choose one point of view, visible action, and lighting setup. In group scenes, identify who is where, what they look at, and who holds or touches what.
2. Use `--game <id>` to apply the game's saved look, then choose a shot type and canvas as needed. For a standalone experiment, use `--look <template-id>`, or put a custom treatment in the brief and use `--look project`. The brief carries game-specific details and delivery dimensions.
3. Give the assembled prompt and the numbered references to the available image generation or editing tool. Confirm that the tool can use the references and deliver a usable file. If it cannot, report the limitation and preserve the ready-to-use brief.

```sh
pnpm --silent image:prompt scratch/shot.txt --game <id> --shot scene --ratio 16:9
```

| Brief field | Include |
| --- | --- |
| Use and frame | Where the image goes, ratio or target size, intended crop, and any UI clearance. |
| Visible moment | Who or what is in frame, their positions, action, camera position, and relevant points of contact. |
| Light and materials | Source and direction of light, readable material details, and the effect on nearby surfaces. |
| Reference roles | Attachment number, approved asset ID when available, and the feature to preserve. |
| Continuity and edits | The requested change, features to keep, and any details still hidden from the player. |

## Choose the canvas

Use width:height. Pick the least elongated frame that gives the subject room.

| Shape | Canvas |
| --- | --- |
| Balanced or compact | **4:4** square. A tool that calls this **1:1** uses the same proportions. |
| Wide | **4:3** for moderate width, **16:9** for a long silhouette, **21:9** when extra horizontal room is essential. |
| Tall | **3:4** for moderate height, **9:16** for a long silhouette. |

Face close-ups use 3:4. Full-body and worn outfit references default to 3:4 for medium or short characters. Use `--tall` for a tall character to select 9:16. Keep the whole figure from head to shoes. Props default to square. Choose a wider or taller canvas with `--ratio` when it better fits the whole object. For scenes and locations, pick the canvas around the composition and intended display. An explicit ratio takes priority over the shot default.

Generate separately placed props and inventory icons on a transparent background with `--shot prop`. Keep real alpha in the runtime PNG or WebP, and check the edges over the actual scene and inventory surfaces. Use `--shot prop-reference` for a separate reference with a neutral backdrop or in its setting when it helps communicate construction, scale, or lighting. Reuse the transparent cutout across the scene and inventory when it reads at both sizes. For separately animated layers, identify what belongs in each layer and check the combined frame.

## Review and save

Review the entire frame at the size the player will see. Zoom in on likeness, hands, grips, weight-bearing contact, and details that carry a clue or action. Check costume, props, geography, lighting, materials, and whether the shot reveals a fact the player should not know. For a local defect, request a targeted edit and name the successful details to preserve. If the composition is confusing or several things break, simplify the framing and try again. Keep rejected candidates in drafts.

Take new designs or changes to approved reference art to the creative director for review. Verify the saved file and inspect its dimensions before indexing it. Keep a stable face reference, record distinct outfits and useful approved variants, and retain earlier versions when other work refers to them. Use the [asset guide](assets.md) for publishing, provenance, and reuse.

Update tool-specific advice when the image model or attachment behavior changes. Compare the new guidance on a real brief or edit before making it a project default. [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting)

Approved visual wording lives in the saved look. When changing the prompt builder or a starter look, check a solo portrait, a group scene, and a targeted edit. Verify that framing and shot overrides apply to the current prompt, that the visual cues still appear once, and that reference roles and details to preserve survive the edit.
