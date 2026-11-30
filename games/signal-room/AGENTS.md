# Game workspace

- Keep canonical editable records under `content/` and maintain stable IDs and asset provenance.
- Use `design/visual-direction.json` for the game's image look. Keep additional project-specific design notes under `design/`.
- Store approved originals under `assets/masters/` and supporting references under `assets/references/`. Import registered browser media by ID from `virtual:aigdk-media/<asset-id>`.
- Keep game-specific rules in this workspace. Move proven reusable systems to the shared packages.
