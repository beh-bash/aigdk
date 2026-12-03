# Development and publishing roadmap

Aim to ship a small standalone browser game with a complete ending in about one month. Use the first game to find what AI GDK needs to improve. Signal Room remains the public demo and a way to check the authoring loop.

## Before starting the first game

- [ ] Verify the full Signal Room loop with Studio: edit a scene or interaction, Playtest it, export a production ZIP, and play the extracted build over HTTP. Fix problems that block the loop or put game data at risk.
- [ ] Set up the first game in its own project and chat. Use a private checkout for private content. Capture reproducible bugs, workarounds, and meaningful production time or token costs as they come up.

## First playable slice

- [ ] Build a short sequence with a beginning and end, scene navigation, a branching conversation, item use, and an interactable whose consequences persist when revisiting a scene. Use representative art and audio.
- [ ] Define the first game's protagonist and try one character-specific choice or action. Record how the game's player identity and state work before deciding what the shared engine should own. See [player character direction](design-direction.md#player-character).
- [ ] Decide the game's save behavior. If it needs saves, verify reload restores the current scene, inventory, and key flags. For a one-sitting game, verify a clean restart.
- [ ] Play the exported browser build through the slice ending. Use what blocks or slows production to decide what toolkit work belongs in this milestone.

## Next toolkit release

- [ ] Review the toolkit release after the first playable slice. Verify the Studio-to-export loop, resolve issues that block production, and document any remaining limitations. Keep developing the game alongside the engine while the release is pending.

## Finish and publish

- [ ] Scope the remaining scenes and content around what the slice proves. Finish the art, interactions, audio, and a playable ending.
- [ ] Test the exported game on the target browsers and devices. Cover loading, the chosen save or restart behavior, mouse and touch input, screen layouts, and performance. Use stable play on the target devices as the gate.
- [ ] Verify publisher and payout eligibility before relying on revenue. Publish the standalone HTML5 build on itch.io. See [itch.io HTML5 publishing](https://itch.io/docs/creators/html5) and [payouts](https://itch.io/docs/creators/payments).
- [ ] Review feedback, downloads, sales, and production friction. Use that evidence to pick the next game and toolkit improvements.

## After the first game

Promote candidates from [design direction](design-direction.md) when production reveals a need. Consider Studio and DevKit work where the same friction recurs, such as graph or hotspot editing, contextual AI work, asset references, audio mixing and loop points, licensed icon baking, asset consistency and batch processing, validation, preview speed, and export checks.

Keep distribution browser-first. Consider optional downloadable desktop builds once demand and support costs warrant them. Steam can follow when a desktop build is ready for platform QA, including input and Steam Deck if targeted. Consider Android and Apple releases when touch, storage, signing, and store testing fit the project. Defer consoles until there is a concrete porting case. A portfolio site can link to the published games.

Before paying for a platform, verify its current fees, account and payout eligibility, and testing requirements. Review [itch.io's creator FAQ](https://itch.io/docs/creators/faq), [Steam Direct](https://partner.steamgames.com/steamdirect), [Google Play registration](https://support.google.com/googleplay/android-developer/answer/6112435), and [Apple Developer membership](https://developer.apple.com/help/account/membership/program-enrollment).

## Keeping this current

This is the checklist for agreed work. Update the affected item in the same change when scope or status changes. Mark it complete after checking the user-facing outcome, and add a brief verification note or a link to the relevant test, pull request, or release. Put new ideas in [design direction](design-direction.md) until they have an agreed place here.
