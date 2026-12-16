# REST API reference

Base path: `/api`. Requests use JSON unless noted. Authenticated endpoints require `Authorization: Bearer <token>`. Error responses use `{ "error": "..." }`. The machine-readable OpenAPI contract is in [openapi.yaml](openapi.yaml).

## Health and setup

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness check |
| GET | `/setup/status` | Check whether the first owner exists |
| POST | `/setup` | Create the first owner only |
| POST | `/auth/login` | Sign in and receive a 12-hour bearer token |
| GET | `/me` | Current account |

Setup/login accept `email`, `password` (minimum 12 characters), and setup optionally accepts `name`.

## Files

| Method | Path | Purpose |
|---|---|---|
| GET | `/files?q=term` | List/search current user's files |
| GET | `/files?starred=true` | List starred files |
| POST | `/files` | Multipart upload; field name is `file` |
| GET | `/files/{id}/download` | Download a file |
| PATCH | `/files/{id}/favorite` | Toggle favorite |
| DELETE | `/files/{id}` | Soft-delete to trash |
| GET | `/trash` | List trashed files |
| POST | `/trash/{id}/restore` | Restore a trashed file |
| GET | `/usage` | Storage usage and configured quota |

Uploads are bounded by `MAX_UPLOAD_BYTES`. The initial server accepts a single multipart file per request; resumable/chunked transfer is not implemented yet.

## Star Links

| Method | Path | Purpose |
|---|---|---|
| POST | `/files/{id}/shares` | Create share; accepts optional `password`, ISO `expiresAt`, and integer `maxDownloads` |
| GET | `/share/{token}` | Download a shared file; password currently passed as `?password=...` when required |
| DELETE | `/shares/{token}` | Revoke a share owned by the current account |

Share tokens are random, unguessable values. Public downloads return 404 for expired or exhausted links.

## Administration

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/activity` | Owner-only recent audit events |

This initial API does not provide general user provisioning, folder permissions, token refresh, WebDAV, MFA or an OpenAPI UI.
