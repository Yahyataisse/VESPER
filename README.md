<div align="center">

# ✦ VESPER

### The evening star of your data. Your files. Your rules. Your server.

**A self-hosted personal cloud with a clear, private home for your files.**

[![License: MIT](https://img.shields.io/badge/License-MIT-f5c76b.svg?style=flat-square)](LICENSE)
[![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20Linux%20%7C%20macOS-7c5cff?style=flat-square)](#installation)
[![Version](https://img.shields.io/badge/version-0.1.0-8b93b0?style=flat-square)](CHANGELOG.md)
[![Docker](https://img.shields.io/badge/Docker-self--hosted-2496ed?style=flat-square&logo=docker&logoColor=white)](#docker-quick-start)

**Your files stay on infrastructure you control.**

[Quick start](#docker-quick-start) · [Documentation](docs/installation.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

</div>

---

## Why VESPER?

Venus—the Evening Star—is a beacon in the night sky. VESPER brings that idea to your digital life: a calm, elegant place for your files, hosted on your own server. No cloud account from a third party is required. You choose where the data lives and who can reach it.

## ✦ What works today

| Capability | Status |
|---|---|
| First-run owner setup, password login and configurable account storage quota | Available |
| Local filesystem storage with SQLite metadata | Available |
| Multiple file upload, download, search and usage dashboard | Available |
| Starred files, soft-delete trash and restore API | Available |
| Share links with optional password, expiry and download limit | Available |
| Owner/editor/viewer role foundation and audit events | Available |
| Night/day themes, responsive UI, English/Arabic direction toggle | Available |
| Docker deployment, health endpoint and OpenAPI reference | Available |
| Resumable 10GB+ chunk uploads, desktop GUI sync, folder ACLs, TOTP, E2EE, WebDAV, PostgreSQL, rich previews, QR, versioning and public showcases | Not included in this initial release |

The project is a working, security-conscious foundation—not a claim that every item in the requested long-term feature set is complete. See the [roadmap](#roadmap) and current [API reference](docs/api-reference.md) before deploying for multi-user or regulated workloads.

## Docker quick start

Install Docker Engine and the Compose plugin, then from the repository root:

```sh
cp .env.example .env
```

Set a unique `JWT_SECRET` of at least 32 characters and set `PUBLIC_URL` to the URL users will visit. Then start VESPER:

```sh
docker compose up --build -d
```

Open `http://localhost:4000` and create the owner account. Uploaded files and the SQLite database are persisted in the `vesper-data` volume. See [deployment guidance](docs/deployment.md) for reverse proxy and HTTPS notes.

> The initial owner setup endpoint is intentionally available only while the user database is empty. Expose the service publicly only behind HTTPS and a trusted reverse proxy.
>
> Set `VESPER_ADMIN_NAME`, `VESPER_ADMIN_EMAIL`, and `VESPER_ADMIN_PASSWORD` in `.env` before the first start to create the Owner automatically. Leave them empty to use the first-run browser wizard. Never commit `.env`.

## Screenshots

The repository does not ship screenshots yet. Run the app locally and contribute captures to `docs/screenshots/` when the UI is ready for a release.

## Features

- **Your server, your storage:** local disk-backed files and SQLite by default.
- **Simple file workflow:** upload, search, download, favorite and recover from trash.
- **Star Links:** share a file with optional password, expiry and download cap.
- **Private by default:** password hashes, signed API tokens, rate-limited auth, secure headers, ownership checks and randomized storage keys.
- **A sky that fits your screen:** responsive night-mode UI with an optional daylight theme and Arabic right-to-left layout.
- **Portable deployment:** Node.js on Windows, Linux and macOS, or Docker Compose.
- **LAN sharing:** Generate a local-network Star Link and QR code for phones and devices on the same network, without internet access.
- **Outside-network sharing:** Set `PUBLIC_URL` to a public HTTPS origin with router/VPS forwarding; generated public links and QR codes use that origin.
- **Trash:** Restore files or permanently delete them from the Trash view; permanent deletion removes both metadata and physical storage.

## Tech stack

| Layer | Technology |
|---|---|
| API | Node.js 22.13+, TypeScript, Express, Zod, JWT, bcryptjs, built-in SQLite |
| Database | SQLite via better-sqlite3 |
| File storage | Local filesystem, opaque randomized storage keys |
| Web client | React, TypeScript, Vite, Lucide |
| Deployment | Docker Compose, persistent named volume |
| API docs | OpenAPI 3.1 |

## Installation

- [Windows, Linux and macOS development setup](docs/installation.md)
- [Docker, VPS, Nginx and HTTPS deployment](docs/deployment.md)
- [REST API reference](docs/api-reference.md)

The web client and API run together in production. For local development, start both with `npm run dev`. The API listens on port `4000`; Vite serves the client on port `5173` and proxies `/api` requests.

## Roadmap

1. Resumable chunk uploads and upload-session cleanup.
2. Folder hierarchy, per-folder ACLs, admin user management and enforced quotas.
3. Version history, cross-device sync protocol and conflict handling.
4. TOTP, encrypted-at-rest key management and WebDAV.
5. PostgreSQL driver, search indexing, previews and public showcases.
6. Desktop sync applications and broader localization.

Roadmap items are planned work and are not present in the current release.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) first. Be clear about the threat model and include tests for security-sensitive changes.

## License and author

VESPER is released under the MIT License. See [LICENSE](LICENSE).

**KYRO DEV YAHYA** · [github.com/Yahyataisse](https://github.com/Yahyataisse)

</div>
