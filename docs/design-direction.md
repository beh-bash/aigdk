# Game design and engine direction

AI GDK is an AI-assisted development kit for cinematic, scene-based adventure RPGs. The player moves between authored viewpoints, inspects the environment, talks to characters, and changes the world through choices and actions. Illustrated scenes can be rooms, close-ups, or alternate angles. This model supports first-person point-and-click exploration with inventory, dialogue, alternate solutions, and interconnected routes.

## Terminology

| Term | Meaning for AI GDK |
| --- | --- |
| Cinematic scene-based adventure RPG | The working genre description for illustrated, discrete scenes with roleplaying choices and stateful mechanics. |
| First-person point-and-click | Explore from the player's viewpoint by selecting objects and destinations. |
| Node-based exploration | Move between discrete viewpoints linked by routes. A close-up, alternate angle, or map can have its own scene. |
| Immersive-sim principles | Let interacting rules give players meaningful choices and multiple ways to solve problems. |
| Environmental storytelling | Use objects, places, clues, and atmosphere to reveal what happened and what matters. |
| Interconnected level design | Connect spaces through shortcuts, gated paths, backtracking, and progressive unlocking. |
| Diegetic interaction | Let the player operate something in the fictional world, such as a keypad or radio. |
| Systemic gameplay | Let reusable rules and persistent state produce consequences across scenes or actions. |
| Vertical slice | A small, polished, playable segment that proves the complete authoring, runtime, and export loop. |
| Interactable | Reusable behavior the player can trigger. A puzzle is one use of an interactable. |
| Scene interaction | The trigger as placed in a scene, such as clicking a particular keypad. Several scene interactions can use the same interactable. |
| Story beat | A named set of effects that advances or changes the story when triggered. |
| Encounter | A situation with participants and named outcomes. The game supplies the play or resolution rules. |
| Player character | The person the player controls or speaks for. The character's authored identity and visuals belong in content. The game's current state holds mutable progress and abilities. |

## Creative references

| Reference | What to carry forward |
| --- | --- |
| Deus Ex | Multiple solutions, roleplaying choices, and systems that affect one another. |
| Vampire: The Masquerade – Bloodlines | Intimate hubs, factions, memorable characters, and dialogue-driven roleplaying. |
| Resident Evil | Interconnected rooms, shortcuts, gated routes, resource tension, and the value of revisiting familiar places. Horror is optional. |
| Ghost in the Shell | Composition, atmospheric environments, and visual continuity across cuts. |
| Visual novels | Portrait staging, dialogue pacing, expressive poses, and readable choices. |

Use authored stills, sound, and state changes for mechanical depth without continuous movement or real-time 3D. Let objects, spaces, clues, and sounds tell parts of the story. Give players ways to act inside that world, such as operating a keypad or using a found item.

## What the toolkit supports today

The shared runtime tracks scene, inventory, flags, puzzle completion, scene and content variants, and active dialogue or encounters. It evaluates typed conditions and effects and emits audio cues. Studio edits the same manifests used by the runtime and DevKit. Flow maps authored routes. A route can start as a draft interaction and gain a playable trigger when its clickable area is placed.

A game supplies its own presentation, save policy, and mechanics beyond the shared runtime. Signal Room demonstrates the scene, item, puzzle, and variant loop using its own PixiJS and Howler adapters. See the [architecture](architecture.md) for package boundaries and the [authoring guide](../devkit/authoring/game-content.md) for current contracts.

## Player character

The runtime models an implicit player through scene, inventory, flags, and progress. It has no designated player character or built-in character progression. In the first game, try using an existing Character record for the protagonist's stable identity and presentation. Keep game-specific mutable attributes in game state and add them only when a real choice or interaction uses them. Start with a protagonist-specific dialogue option or condition. Use that slice to decide whether a designated player character and related conditions belong in the shared runtime.

## What to try in a game

| Pattern | A small experiment |
| --- | --- |
| Knowledge-based progression | Let the player learn a code, fact, or pattern that opens an existing route. Keep the first version in game data and rules. Outer Wilds is a useful reference. |
| Fail-forward and alternate solutions | A failed check adds a cost, complication, or new branch. Try an item, conversation, or clue as an alternate way to reach the same goal. |
| Layered exploration and environmental change | Return to one scene after a flag changes. Reveal a clue, change a portrait or background variant, or unlock a shortcut. |
| Investigation and subjective storytelling | Compare conflicting accounts and environmental evidence. Use documents, recordings, or messages that arrive on a trigger. Consider separate player and character knowledge only when a story depends on it. |
| Internal voices, social economy, and companions | Try one conditional observation, a favor that changes a dialogue choice, or a companion intervention. Add typed relationships, attributes, and obligations when a game uses them repeatedly. Disco Elysium is a reference for internal voices. |
| World clocks and routines | Let one action advance time and change an NPC's availability. Grow from discrete events toward quest stages, NPC schedules, and off-screen faction activity as a game requires them. |
| Diegetic sound | Make a radio message, machine, or set of footsteps carry information. Give essential clues a caption or visual equivalent. |

Start with a clue and one meaningful consequence. Existing conditions, effects, and variants offer a short path to testing these. Keep larger systems such as skill checks, equipment, seeded encounters, turn-based combat, evidence combinations, and reusable minigames in the game until there is a concrete shared need.

## Cinematic presentation

Test an establishing shot, an insert, and a reaction using authored art, cuts, and a sound bridge. A triptych can show three independent portrait shots together or reveal them in sequence. On narrow screens they can stack or advance one at a time. Montage can compress a journey, intercut locations, or show a memory. Match cuts and recurring imagery connect shots. Use restrained effects, captions, and clear framing for shifts in time or viewpoint.

Prototype a single sequence in the game before proposing a shared player. A reusable player could reference asset IDs and describe the layout, timing or manual advance, framing, captions, audio, transitions, and optional choices. Keep authoritative outcomes in game state so advancing, skipping, or restoring a sequence applies effects once and returns to the right scene. Support keyboard and touch, reduced motion, and a clear resume or restart boundary.

## When a mechanic belongs in the engine

1. Prove it in a playable slice and keep the first version in game code or content.
2. Extract the smallest shared rule when a second use or repeated authoring problem justifies it. Use stable IDs, serializable state, explicit effects, and deterministic randomness where needed.
3. Put rendering, audio playback, and responsive presentation in the game or shared presentation packages. Add Studio controls or DevKit validation when people repeatedly need to author the same thing.
4. Test the behavior that makes the primitive worth sharing, such as replaying a choice, revisiting a scene, restoring a save, or interrupting a sequence. Check reference validation and standalone browser export when they are affected.

If a game needs save/load, start by restoring authoritative state such as the scene, inventory, flags, and variants. Add versioned saves, migration, history, optional rollback, and persisted RNG when needed. Rebuild visuals and audio from restored state where possible. Evaluate audio buses, fades, filters, adaptive music, and a library such as Tone.js against a real presentation need.

Godot is a reference for mature scene tools, audio, shaders, and export. Popochiu and EgoVenture illustrate adventure authoring patterns. Pixi'VN offers reference patterns for state restoration, history, graphics and audio state, and navigation, quests, time, and routines. Revisit platform choices if missing capabilities repeatedly block shipping.

Add new ideas here as candidates. Record an accepted design decision with its reason, and link any agreed implementation milestone from the [roadmap](roadmap.md).
