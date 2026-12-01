# Contributing to AIGDK

## Make a change

1. Branch from `main`. Use a short kebab-case name such as `codex/scene-inspector`.
2. Keep each commit focused on one change that can be reviewed or reverted on its own. Stage only related files. Use a short, imperative subject such as `Keep scene selection when switching to Flow`.
3. Run `pnpm typecheck` and `pnpm test`. For Studio changes, also verify the affected workflow in the browser. For game build or export changes, smoke-test the extracted production ZIP as described in the [architecture guide](docs/architecture.md#authoring-and-release).
4. Open a pull request into `main` for feature work, fixes that change behavior, and outside contributions. A pull request is the GitHub page that shows the branch’s diff, testing, and review before it is merged. Describe the outcome and how you verified it. Add a screenshot or short recording for visible changes when it helps. Small maintainer-only documentation fixes can go straight to `main`.
5. Wait for the **Checks** workflow to pass. Review the diff, then squash-merge if the branch contains intermediate commits that belong to one change. A solo maintainer can merge their own pull request after reviewing it and checking the results.

## Publish a release

Publish when there is a useful milestone for people who want to try AIGDK. Start with `v0.1.0` as a GitHub prerelease. While the project is in `0.x`, use the next patch (`v0.1.1`) for fixes and the next minor (`v0.2.0`) for features or breaking changes. Call out any changes that require existing games to migrate. [Semantic Versioning](https://semver.org/)

1. Choose a verified commit on `main`. Run the demo end to end and confirm a fresh clone can fetch its Git LFS media.
2. Draft a GitHub Release with an annotated version tag for that commit. Include what changed, any upgrade steps, and known limitations. If you attach a playable Signal Room ZIP, build it from that same commit and test the extracted build over HTTP.
3. Publish the draft when it is ready. Keep published tags stable. Fix a released bug in a new version.

The release tag versions the AIGDK workspace. Keep the game schema version and workspace package versions tied to their own compatibility or publishing needs. [GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
