# Contributing to Purratrix

[AGENTS.md](AGENTS.md) has the conventions, checks and security rules every change follows. This page is about branches, pull requests and releases.

## Branches

- **`development`** is the default branch. Every change goes here first, fixes included.
- **`main`** holds exactly what has been released. Each commit on it is a release or leads to one, and every release is tagged `vX.Y.Z`.
- **Your branch**, from `development`, named for what it does: `feat/calendar-export`, `fix/users-date`, `docs/observability`.

Both long-lived branches are protected:
- a change reaches them only through a pull request whose checks pass;
- their history is linear (no merge commits), and they can't be force-pushed or deleted.

Only the release App (below) and the repository's admins push to them directly.

## Pull requests

1. Branch from `development` and make your change. Before you push, run what CI runs: `pnpm typecheck`, `pnpm test`, `pnpm docs:check`, and `pnpm codegen` if you touched the GraphQL schema or any GraphQL document.
2. Open the pull request into `development`.
3. Give it a [Conventional Commits](https://www.conventionalcommits.org/) title with a lower-case subject, such as `feat: let readers export their deadlines` or `fix(api): keep sign-in dates in the admin's time zone`. CI checks the title.
4. When the checks pass, it is squash-merged. Its title becomes the commit on `development`, and the branch is deleted.

CI runs these checks, and all are required:

| Check | What it runs |
| --- | --- |
| Typecheck, test and docs | `pnpm typecheck`, `pnpm test` and `pnpm docs:check`, then a check that the generated GraphQL files are up to date, then `helm lint` |
| Build images (api), Build images (web) | Builds both Dockerfiles, without pushing, once the first check has passed |
| Conventional PR title | The title rule above |

## Versions

The whole project has one version, shared by the API, the web app, graph-core and the Helm chart, because they ship together. Nobody edits it by hand: each release works it out from the titles of the commits since the last tag.

| Title | Release |
| --- | --- |
| `fix: ...`, `perf: ...` | patch: `0.1.0` → `0.1.1` |
| `feat: ...` | minor: `0.1.0` → `0.2.0` |
| `feat!: ...`, or a `BREAKING CHANGE:` footer | minor while below 1.0 (`0.1.0` → `0.2.0`), major from 1.0 on |
| `docs:`, `chore:`, `refactor:`, `test:`, `ci:`, `build:`, `style:` | none |

## Releasing (maintainers)

1. In Actions, run **Promote development to main** on `development`. It checks that `development` can fast-forward `main`, runs every check on its tip, then fast-forwards `main` to it. `main` gets the same commits; nothing is squashed again.
2. The push to `main` starts **Release**:
   - it tests the commit again;
   - semantic-release (`release.config.mjs`) picks the version, writes `CHANGELOG.md`, stamps the version into every `package.json` and into `deploy/helm/purratrix/Chart.yaml` (`version` and `appVersion`), commits that as `chore(release): X.Y.Z`, tags it `vX.Y.Z`, and makes the GitHub release;
   - the images are built for amd64 and arm64 and pushed as `ghcr.io/kriss-u/purratrix-api` and `ghcr.io/kriss-u/purratrix-web`, tagged `vX.Y.Z` (the same name as the Git tag), `X.Y.Z`, `X.Y` and `latest`.
3. Last, it fast-forwards `development` to the release commit (the backsync), so both branches carry it and the next promotion is a fast-forward again.

If nothing since the last tag calls for a release (only `docs:`, `chore:` and the like), main still moves but no version, tag or image is made.

To rebuild a release's images (for a patched base image, say), run **Release** by hand on `main` with its tag, such as `v0.1.0`. Nothing is versioned or pushed to a branch then. Release refuses to run from any other branch: versions, tags and images come only from `main`.

### A fix that can't wait

If `development` holds work that isn't ready to release:
1. branch from `main`, and open the fix's pull request into `main`;
2. once it is merged, the release runs as usual, but the backsync can't fast-forward `development`, and its job says so;
3. rebase `development` onto `main` and push it with `git push --force-with-lease origin development`, as an admin.

### The release App

Pushing the release commit and tag to protected refs needs a ruleset bypass actor. GitHub's built-in `GITHUB_TOKEN` can't be one on a personal repository, so the workflows mint a short-lived token from a GitHub App installed on this repository alone. It needs only **Contents: read and write** and **Workflows: read and write** (the second so a promotion can move commits that change workflows). The workflows read its Client ID from the `RELEASE_APP_CLIENT_ID` repository variable and its private key from the `RELEASE_APP_PRIVATE_KEY` secret. If either is missing, promotion and release fail before changing anything.

Images are pushed with `GITHUB_TOKEN`, which needs no App.
