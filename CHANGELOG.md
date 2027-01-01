# Changelog

All notable changes to ezups.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versioning: [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The version lives in `package.json` — one source of truth. A release tag must
match it: `docker-publish.yml` and `release.yml` both fail the run when the tag
and the file disagree (`v2.0.1` ↔ `"version": "2.0.1"`).

## [Unreleased]

## [2.2.1] - 2027-01-01

### Changed
- Dependencies updated.

## [2.2.0] - 2026-12-08

### Changed
- **The upload limit can't be dodged with a made-up header.** ezups took the last `X-Forwarded-For` entry (or `X-Real-IP`) from anyone, so a client that reached the port directly could pick a fresh bucket per request. It now follows the ez standard: `X-Forwarded-For` is read only from a trusted proxy (`TRUSTED_PROXIES`, default `private`), walked from the right past trusted hops, and `X-Real-IP` is not read. A malformed value stops the start, and the effective value is logged at startup.
- `compose.example.yml` is proxy-neutral: the published `:latest` image on a published port, data in `./<app>-data`, no proxy labels. The README's **Run behind a reverse proxy** section covers the rest.

## [2.1.1] - 2026-12-06

### Changed
- Dependencies updated to their latest releases, with Biome 2.6.10 as the linter.

## [2.1.0] - 2026-11-22

### Upgrading
Everything now lives in one folder, `/data` (`DATA_DIR`): `ezups.sqlite`, `uploads/` and `logs/`.

1. Stop the container.
2. In your data folder, move `db/ezups.sqlite` (with any `-wal`/`-shm` files) up one level; `uploads/` stays where it is.
3. Mount the folder as `- ./ezups-data:/data` instead of the two old volumes, and start it.

If you skip this, the app keeps using the old locations and logs a warning, so nothing is lost.

### Changed
- Logs go to the console (`docker logs`) and to rotating files in `$DATA_DIR/logs` (`ezups.log`): 5 MB per file, 3 files kept. Each process writes its own file.
- All state lives under one folder, `DATA_DIR` (`/data` in the image, `data/` when run from source), declared as a Docker volume. See **Upgrading**.
- The Docker image follows the ez standard: Alpine, runs as the unprivileged `bun` user (uid 1000), and a `HEALTHCHECK` that reports healthy within seconds of start.
- CI is two workflows, `test.yml` and `publish.yml`. Merging to `master` publishes `:<version>`, `:latest` and `:sha-<commit>` after the tests (and an image boot check) pass; a `vX.Y.Z` tag is optional and adds a GitHub Release.
- Every push to `development` publishes `:development` and `:sha-<commit>` after the tests, so unreleased changes can be tried without touching `master`.
- The retention sweep runs inside the app, daily at 01:00, instead of a root cron (the duplicate 02:00 run is gone), so the container no longer runs as root. Docker installs use the frozen lockfile.
- Header, sidebar and sign-in use the shared ez `Brand`: the ez icon and the lowercase name.
- Dependencies updated (majors kept only where the tests passed), Docker image on oven/bun 1.4.5, Biome as the linter, and the shared ez favicon.

## [2.0.1] - 2026-10-27

Uploads returned 500 for eight days. This release is the fix, the hardening that
came out of it, and the CI that ships it.

### Added

- **Corrupt-database failover.** A damaged database is quarantined
  (`ezups.sqlite.corrupt-<timestamp>`, plus its `-wal`/`-shm`) and replaced with a
  fresh one, at boot or on the first query that reports `SQLITE_CORRUPT` /
  `SQLITE_NOTADB`. The damaged bytes are kept for a manual carve; recovery is
  capped at `DB_MAX_RECOVERIES` per process; `DB_AUTO_RECOVER=0` restores
  fail-fast.
- `POST /api/v1/sweep` — retention + orphan sweep, loopback-only, `?dryRun=1` to
  report without deleting. Runs daily at 01:00.
- `tests/` — `http`, `upload-orphan`, `sweep`, `limits`, `db-recovery` (19 tests).
- CI, following the ezllm convention: `test.yml` (reusable gate) feeding
  `docker-publish.yml` (GHCR, `latest` main-only) and `release.yml` (runnable
  bundle + SHA256SUMS on the GitHub Release).

### Fixed

- Uploads 500ing after the SQLite file was corrupted on 2026-10-19: the
  `uploads` b-tree root pointed at pages that did not exist.
- Share links vanishing on `docker compose up -d`: `db/` and `uploads/` lived only
  in the container writable layer and are now on bind mounts.
- `/healthcheck` reporting healthy with a dead database — it now pings SQLite.
- Corrupt databases being masked at boot by a catch-all around the schema
  migration; `PRAGMA quick_check` now runs on start.
- Orphaned upload bytes when the DB insert failed (the file was written before
  the row).
- `bun test` failing on any machine with port 5000 taken; the suite now binds
  an ephemeral port.
- Client lint/build, Docker build and a version/tag mismatch were only discovered
  at deploy time; all three are now part of the test gate.

### Security

- Rate-limit bypass closed: the limiter trusted the first `X-Forwarded-For` hop,
  which is client-controlled, so a forged header gave a fresh bucket per request
  and made the six-character share keys enumerable. The last hop (appended by
  traefik) is used now.
- Oversize uploads are rejected from `Content-Length` **before** the multipart
  body is buffered — previously a huge POST was an OOM before the size check.

### Changed

- The daily 01:00 `DELETE /purge` (which wiped every upload regardless of age) is
  replaced by the retention sweep. `DELETE /api/v1/purge` still exists for a
  manual wipe.
- `PRAGMA synchronous=FULL` and `busy_timeout=5000`, so a hard stop cannot leave
  a half-applied commit and a concurrent write retries instead of 500ing.
- Branch `unstable` renamed `development`; `main` is the production branch.
- `MAX_UPLOAD_SIZE`, `PURGE_MAX_AGE_DAYS`, `DB_AUTO_RECOVER` and friends are
  documented in the README and `.env.example`.

## [2.0.0] - 2026-08-20

### Changed

- Rewritten on Bun + Elysia with `bun:sqlite` — no Express, no multer, uploads
  read straight off the Fetch request.
- New React 19 + Vite UI (dark by default), XHR upload progress, streaming
  download, RFC 5987 filenames, delete-after-download.
- Security: strict CSP, HSTS, `X-Frame-Options`, loopback-only destructive
  routes, per-IP rate limit, no public file listing.

## [1.0.0] - 2022-07-28

### Added

- First tagged release: Express + multer upload/download by key, optional
  password, delete-after-download, daily purge cron, Docker image.
