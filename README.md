# GitHandshake

[![CI](https://github.com/Pinkish-Warrior/GitHandshake/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Pinkish-Warrior/GitHandshake/actions/workflows/ci.yml)

> **TL;DR:** A full-stack TypeScript app that helps beginners make their first open-source contribution. Sign in with GitHub, pick a language, and get a list of real "good first issue" and "help wanted" issues from well-known projects.

The hosted demo is offline: Render's free tier suspended it. It runs locally in about five minutes (see [Run it locally](#run-it-locally)).

## For reviewers

- **What it shows:** a Turborepo monorepo with a Next.js 14 client and a NestJS 11 API, GitHub OAuth with server-side sessions, PostgreSQL through TypeORM, and the GitHub REST API through Octokit.
- **What's real:** 144 commits and 39 merged pull requests, all by me. 25 automated tests (17 server, 8 client) run in GitHub Actions on every pull request, and `main` is protected so a failing check can't merge.
- **Best part to read:** [What I learned](#what-i-learned). The production auth bugs I hit on Render, and how each was fixed.

## What it does

- **Sign in with GitHub** (OAuth). The session lives on the server; the browser only holds a session cookie.
- **Finds beginner-friendly issues** labelled `good first issue`, `help wanted` or `easy close` in projects such as React, Angular, Vue, Next.js, NestJS and TypeScript, and stores them in PostgreSQL.
- **Filters by language** on a dashboard, with each issue card linking straight to the issue on GitHub, and a light/dark theme toggle.
- **Documents its API** with Swagger at `/docs`.

## Architecture

```mermaid
flowchart LR
    B[Browser] -->|pages, /api/auth/*| C[Next.js 14 client<br/>route handlers proxy auth]
    C -->|/api/*, session cookie| S[NestJS 11 API<br/>Passport + express-session]
    S -->|TypeORM| D[(PostgreSQL 16<br/>Docker locally, Neon in production)]
    S -->|Octokit| G[GitHub REST API]
    C -.->|OAuth redirect| GH[github.com login]
```

| Part | Tech |
|---|---|
| Client | Next.js 14 (App Router), React 18, TypeScript |
| API | NestJS 11, Passport (`passport-github2`), `express-session`, Swagger |
| Data | PostgreSQL 16, TypeORM migrations |
| GitHub | `@octokit/rest`, GitHub OAuth |
| Tooling | pnpm workspaces, Turborepo, Jest (server), Vitest (client), ESLint, Prettier, GitHub Actions |

### How sign-in works

1. The user clicks **Sign in**. The client's `/api/auth/github` route sends them to the API, which redirects to GitHub's login page.
2. GitHub redirects back to the client's `/api/auth/github/callback` with a code.
3. That route calls the API's callback, which exchanges the code, stores the user, and calls `req.login()` to create the session.
4. The client copies the API's `Set-Cookie` header onto its own response and redirects home. From then on, `/api/auth/status` reports the signed-in user.

The client proxies auth through its own routes so the session cookie belongs to the client's domain, not the API's.

## Run it locally

You need Node.js 20+, pnpm 9 (`corepack enable`), Docker or Podman, and a GitHub account.

1. **Create GitHub credentials:**
   - a **GitHub OAuth App** (Settings → Developer settings) with callback URL `http://localhost:3000/api/auth/github/callback`, for sign-in;
   - a **personal access token** with `public_repo` scope, for fetching issues.
2. **Install and configure:**
   ```bash
   git clone https://github.com/Pinkish-Warrior/GitHandshake.git
   cd GitHandshake
   pnpm install
   cp .env.sample .env   # fill in the values; DB_HOST=localhost, DB_SSL=false
   ```
3. **Start PostgreSQL only:**
   ```bash
   docker compose up -d db
   ```
4. **Start the API and the client** in two terminals:
   ```bash
   pnpm --filter server start:dev   # http://localhost:3001/api, Swagger at /docs
   pnpm --filter client dev         # http://localhost:3000
   ```
5. **Load some issues:**
   ```bash
   pnpm --filter server seed
   ```

## Testing

```bash
pnpm --filter server test   # Jest: auth controller, GitHub strategy, issues and GitHub services
pnpm --filter client test   # Vitest: auth route handlers
```

CI runs lint, type-check and tests for both apps on every pull request ([workflow](.github/workflows/ci.yml)). The client tests include a regression test for the cold-start bug below: against the old code, five of them fail.

## What I learned

Every one of these broke sign-in in production on Render and cost real debugging time:

- **Node's `fetch` hides redirects.** With `redirect: "manual"`, Node 20 returns an opaque response (status 0, no headers), so the `Location` header was always `null` and login went nowhere. I read the redirect with Node's `http`/`https` modules instead.
- **Behind a proxy, cookies need `trust proxy`.** Render terminates HTTPS at its proxy, so Express saw plain HTTP and silently refused to set the secure session cookie. One line, `app.set("trust proxy", 1)`, fixed it.
- **`req.url` is the internal address behind a proxy.** After OAuth, the client redirected users to `http://localhost:10000`, Render's internal address. It now builds the URL from the `X-Forwarded-Proto` and `X-Forwarded-Host` headers.
- **A 302 can lose its cookies.** Node's `fetch` dropped `Set-Cookie` from the API's redirect, so no session was created. The API callback now returns JSON, and the client sets the cookie itself.
- **Cold starts return text, not JSON.** A sleeping free-tier service answers with plain-text 429 or 503 errors such as "Too Many Requests". The client called `response.json()` on them and crashed. It now checks the response before parsing ([PR #40](https://github.com/Pinkish-Warrior/GitHandshake/pull/40)), and a test keeps it fixed.

## Project docs

- [Quickstart](QUICKSTART.md) and [Docker setup](docs/docker.md)
- [Architecture](docs/architecture.md) and [deployment](docs/deployment.md)
- [Proposal](docs/proposal.md), [MVP plan](docs/mvp.md) and [roadmap](docs/roadmap.md)
- [Cheatsheet](docs/cheatsheet.md)
