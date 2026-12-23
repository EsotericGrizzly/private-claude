# Conventions for this repository

This repo is a multi-project workspace. Follow these rules in every session.

## Structure
- Every project gets its own folder: `projects/<project-name>/` (kebab-case, short, descriptive).
- Start a new project by copying `projects/_template/` and filling in its README.
- Keep each project self-contained: its own dependencies (`package.json`, etc.), assets and docs inside its folder. No shared root-level build tooling unless explicitly requested.
- After creating or materially changing a project, update the project table in the root `README.md` (name, one-line description, status, artifact link).

## Artifacts
- When a project is published as a claude.ai artifact, record the artifact link in the project's README (section "Artifacts") and in the root table.
- The source for a published artifact lives in its project folder, so it can be republished later.

## This repo is PUBLIC
- Anyone can read every committed file. Never commit client data, personal details, secrets, API keys or anything private.
- The *website* is password-protected; the *source code* is not.

## Password-protected website (GitHub Pages)
- On every push to the default branch, `.github/workflows/deploy-site.yml` runs `tools/build-site.sh`, encrypts every HTML page with StatiCrypt using the `SITE_PASSWORD` repo secret, and deploys to GitHub Pages.
- A project is published at `/<project-name>/` if it has `index.html` in its folder, or a `package.json` with a `build` script that outputs `dist/`, `build/` or `out/` with an `index.html`.
- StatiCrypt encrypts HTML only. Make web projects build to a single self-contained `index.html` (e.g. `vite-plugin-singlefile`) so that JS, CSS and data sit behind the password too.
- The site index page (list of projects) is generated automatically.

## Defaults
- Default to modern React/TypeScript for web work unless told otherwise.

## Git
- Commit per logical change with clear messages. Never commit secrets (`.env`, credentials).
