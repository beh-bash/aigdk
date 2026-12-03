# Author game content

Studio's **Game Content** view edits `content/catalog.json`. Scene layout, hotspots, and entry cues live in `content/scenes.json`. **Assets** uses `content/assets.json`. Write longer game-specific design notes under `design/`. Studio creates a catalog on the first record save if the game started without one.

| Studio | Records |
| --- | --- |
| Game Content | Locations, characters, creatures, groups, items, dialogue, story beats, interactables, and encounters. Characters have individual identities and can communicate. A creature supplies a reusable design and behavior profile. Groups can represent collectives with or without named members. Items can be carried or fixed in a scene. |
| Scenes | A playable view with an optional location, placed props or actors, hotspots, transitions, background variants, and entry effects. |
| Assets | Image and audio records. An approved reference, a game prop, and a dialogue portrait can each refer to the same asset ID if they use the same media. |

## Variants and dialogue

Add variations with **Add variant** on the content record or in Scene settings. Keep the record ID stable. A scene variant points to a different background image. A World variant can point to an expression, pose, outfit, or object state. The Canvas variant control previews a scene image during authoring.

In **Game Content → Dialogue**, add lines and pick speakers, voice clips, and up to three portrait positions. Each portrait can use the actor's current look or a specific visual variant. Lines can follow their authored order or jump to a named line. Choices can jump, end the conversation, or hand off to an encounter. A line with a voice clip starts playback when shown. Leaving the line stops that clip.

Use an entry effect or a choice effect to change the scene behind the dialogue. The last scene variant remains active when dialogue or encounters open and when the player returns to that scene. The renderer draws portraits above the scene.

## Interactions

- An **interactable** defines what happens when the player operates something. An ordinary switch can have one repeatable step. A puzzle can have several steps and a completion condition. Studio groups these records under **Interactables**, while existing files and runtime references keep the `puzzle` kind.
- A **scene interaction** is a particular trigger, such as clicking a hotspot on a panel. It can call an interactable step, start dialogue, run effects, or open an encounter.
- A **story beat** is a named set of effects. For example, a blackout can set a flag, change the scene variant, and play an audio cue. Invoking the beat applies those effects.
- An **encounter** is a situation with participants and named outcomes. It can be a negotiation, a chase, or a fight. The game decides how the scene plays out and returns an outcome for the engine to apply.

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
