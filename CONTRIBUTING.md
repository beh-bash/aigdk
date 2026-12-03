# Contributing to AI GDK

## Git setup

Git stores a name and email in each commit. GitHub authentication gives you permission to push. Copy your GitHub no-reply address from [GitHub email settings](https://github.com/settings/emails) to keep your personal address out of new commits. Run these commands inside this checkout.

```sh
git config --local user.name "Your Name"
git config --local user.email "ID+USERNAME@users.noreply.github.com"
```

Use your actual no-reply address in the second command. These settings apply to this checkout. Existing commits retain their original author information. See [GitHub’s commit email guide](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address).

Use the author field for whoever primarily wrote the change. For a Codex-written change, run `git commit --author="Codex <noreply@openai.com>"` with your commit message. Your configured Git identity remains the committer. Keep your own authorship when you write the change, and add a `Co-authored-by` trailer when someone else materially co-wrote it. When merging, preserve the commits if squashing would lose meaningful attribution.

## Sync a checkout

Use GitHub as the shared history. Edit and commit locally, then push a branch when it is ready for review or you need to continue on another machine. A cloud file-sync service can back up files, while Git tracks changes and GitHub hosts the shared branches.

Before starting a new task, check `git status --short --branch`. Once your existing edits are accounted for and the working tree is clean, update `main` and branch from it.

```sh
git switch main
git pull --ff-only
git switch -c codex/short-task-name
```

`git pull --ff-only` downloads updates and advances your current branch when it can do so without combining divergent histories. If Git reports divergence or local edits, inspect them before updating. Preserve unrelated work. During a task, update the feature branch when it needs a change from `main` or the pull request needs a conflict resolved. After merging on GitHub, pull `main` before the next task.

## Make a change

1. Branch from `main`. Use a short kebab-case name such as `codex/scene-inspector`.
2. Keep each commit focused on one change that can be reviewed or reverted on its own. Stage only related files. Use a short, imperative subject such as `Keep scene selection when switching to Flow`.
3. Run `pnpm typecheck` and `pnpm test`. For Studio changes, also verify the affected workflow in the browser. For game build or export changes, smoke-test the extracted production ZIP as described in the [architecture guide](docs/architecture.md#authoring-and-release).
4. Open a pull request into `main` for feature work, fixes that change behavior, and outside contributions. A pull request is the GitHub page that shows the branch’s diff, testing, and review before it is merged. Describe the outcome and how you verified it. Add a screenshot or short recording for visible changes when it helps. Small maintainer-only documentation fixes can go straight to `main`.
5. Wait for the **Checks** workflow to pass. Review the diff, then squash-merge if the branch contains intermediate commits that belong to one change. A solo maintainer can merge their own pull request after reviewing it and checking the results.

With the signed-in GitHub CLI, push your branch with `git push -u origin HEAD` and open its pull request with `gh pr create --base main --web`.

## Publish a release

Use the [roadmap](docs/roadmap.md#next-toolkit-release) to decide when to publish a GitHub prerelease. While the project is in `0.x`, use a patch version for fixes and a minor version for features or breaking changes. Call out any changes that require existing games to migrate. [Semantic Versioning](https://semver.org/)

1. Choose a verified commit on `main`. Create a game from a fresh checkout and verify the Studio-to-export workflow. If the release includes a game, check that its media is available and play it to the end.
2. Draft a GitHub Release with an annotated version tag for that commit. Include what changed, any upgrade steps, and known limitations. Build any attached game ZIP from the tagged commit and test the extracted build over HTTP.
3. Publish the draft when it is ready. Keep published tags stable. Fix a released bug in a new version.

The release tag versions the AI GDK workspace. Keep the game schema version and workspace package versions tied to their own compatibility or publishing needs. [GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
