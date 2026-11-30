# Author game content

Studio's **World** and **Story** views edit `content/catalog.json`. Scene layout, hotspots, and entry cues live in `content/scenes.json`. The Assets view still uses `content/assets.json`. Write longer design notes under `design/`. An existing game can start without a catalog. Studio creates it on the first record save.

| Studio | Records |
| --- | --- |
| World | Locations, characters, creatures, groups, and items. Characters have individual identities and can communicate. A creature supplies a reusable design and behavior profile. A group can represent a collective with or without named members. Items can be carried or fixed in a scene. |
| Scenes | A playable view with an optional location, placed props or actors, hotspots, transitions, background variants, and entry effects. |
| Story | Dialogue, story beats, puzzles, and encounters. A puzzle can refer to a portable item, a fixed object, or several scene hotspots. Encounters assign roles such as opponent, ally, and bystander to characters, creatures, or groups. |
| Assets | Image and audio records. An approved reference, a game prop, and a dialogue portrait can each refer to the same asset ID if they use the same media. |

## Variants and dialogue

Add variations with **Add variant** on the content record or in Scene settings. Keep the record ID stable. A scene variant points to a different background image. A World variant can point to an expression, pose, outfit, or object state. The Canvas variant control previews a scene image during authoring.

In **Story → Dialogue**, add lines and pick speakers, voice clips, and up to three portrait positions. Each portrait can use the actor's current look or a specific visual variant. Lines can follow their authored order or jump to a named line. Choices can jump, end the conversation, or hand off to an encounter. A line with a voice clip starts playback when shown. Leaving the line stops that clip.

Use an entry effect or a choice effect to change the scene behind the dialogue. The last scene variant remains active when dialogue or encounters open and when the player returns to that scene. The renderer draws portraits above the scene.

## Interactions

Link a hotspot through the **Interaction** field. For example:

```json
{ "type": "dialogue", "dialogueId": "first-conversation" }
```

```json
{ "type": "puzzle", "puzzleId": "open-panel", "stepId": "try-switch" }
```

The Studio editor uses JSON fields for advanced rules such as puzzle steps, scene placements, and effects. Condition types are `has-item`, `flag`, `puzzle-complete`, and `in-scene`. Effect types cover adding and removing inventory items, setting flags, changing scenes, selecting variants, and starting or stopping audio. The [shared schemas](../../packages/schemas/src/index.ts) define the fields. Run the validator to catch missing IDs and mismatched asset types. Inspector provides links back to the content referenced by scenes and hotspots.

## Runtime

Use `createGameRuntime(scenes, catalog)` from `@aigdk/engine`. Start at an authored scene, pass player actions and dialogue choices to the runtime, and render the state it returns. The engine keeps one inventory entry per item, tracks puzzle completion, resolves backgrounds and portraits, and returns audio cues for the game to play. The game's code supplies its UI, audio playback, save policy, and puzzle-specific presentation.

An encounter provides participants and named outcomes. A game can open its own encounter runner, then call `resolveEncounter(state, outcomeId)` to apply the outcome and return to play. Signal Room exercises the same engine with an item puzzle, an audio cue, and a persistent background variant. Its dialogue overlay renders the engine's lines and choices when a dialogue is active. Import each browser-facing asset by ID through the [media pipeline](assets.md).
