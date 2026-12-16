# Vesper Sync command-line companion

A small cross-platform, read-only mirror utility for downloading files from a VESPER instance. It requires Node.js 20+ and a bearer token from the VESPER API. It is not a GUI application and does not provide bidirectional or selective sync in this initial release.

Set `VESPER_URL` to the instance origin, `VESPER_TOKEN` to a valid access token, and `VESPER_SYNC_DIR` to the local destination, then run `node desktop/pull.mjs`. It polls on the configured interval (`VESPER_SYNC_INTERVAL_MS`, default 60 seconds), stores a local manifest, downloads newly seen files, and preserves local edits by reporting rather than overwriting mismatches. Keep the token private and use HTTPS for remote instances.
