# private-claude

Workspace for my projects built with Claude. Each project lives in its own folder under `projects/`.

The website (Cloudflare Pages) is behind a login: sign in with an allowed Google account or the shared password. Setup: [docs/site-setup.md](docs/site-setup.md).

## Projects

| Project | Description | Status | Artifact |
|---|---|---|---|
| [provize-dashboard](projects/provize-dashboard/) | Commission (BJ) calculator for advisory deals, per career position | in progress | [artifact](https://claude.ai/artifact/KaWKPmJmJqDvJTuNDaGC5j) |
| [strom-dovednosti](projects/strom-dovednosti/) | Skill tree you can zoom and pan, with the path of a new financial adviser | done | [artifact](https://claude.ai/artifact/J8cJjXKCVtuPusXipoSQEw) |

## Layout

```
projects/
  _template/        # copy this to start a new project
  <project-name>/   # one folder per project (kebab-case)
    README.md       # what it is, how to run it, links to published artifacts
    ...             # source, docs, assets
```
