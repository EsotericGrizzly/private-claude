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

## Owner context
- Owner is a frontend web platform lead (AEM + React) and a part-time financial advisor. Default to modern React/TypeScript for web work unless told otherwise.

## Git
- Commit per logical change with clear messages. Never commit secrets (`.env`, credentials).
