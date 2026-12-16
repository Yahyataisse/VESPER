# Installation

## Requirements

- Node.js 22.13+ and npm 10+
- A writable data directory with enough free space for your files
- Windows 10+, a current Linux distribution, or macOS 12+

## Windows (PowerShell)

From the repository root, run `scripts/setup-windows.ps1`. It creates a private `.env` with a randomly generated JWT secret and installs dependencies. Then run `npm run dev`. Open `http://localhost:5173` and complete the first-run owner setup.

## Linux and macOS

Run `./scripts/setup-unix.sh` from the repository root, then `npm run dev`. Open `http://localhost:5173`. The script creates `.env` only when it does not already exist.

## Manual setup

1. Copy `.env.example` to `.env`.
2. Replace `JWT_SECRET` with at least 32 random characters; never commit `.env`.
3. Run `npm install`.
4. Run `npm run dev` for development or `npm run build` followed by `npm start` for production.
5. Visit the client and create the owner account. VESPER stores the database and uploaded files below `VESPER_DATA_DIR` (default `./data`).

Set `PORT`, `DATABASE_PATH`, `MAX_UPLOAD_BYTES`, `DEFAULT_QUOTA_BYTES`, `PUBLIC_URL` and `CORS_ORIGIN` as required. Keep data storage outside disposable build directories and back it up regularly.

## Create the owner account from `.env`

Before the first start, set these values in the repository `.env`:

```dotenv
VESPER_ADMIN_NAME=Your Name
VESPER_ADMIN_EMAIL=you@example.com
VESPER_ADMIN_PASSWORD=replace-with-a-unique-password-of-at-least-12-characters
```

When the database is empty, VESPER creates the Owner account automatically and stores only a bcrypt password hash; it never writes or logs the plain password. Restarting VESPER does not replace an existing account. Leave all three values empty to use the in-browser first-run setup instead. Do not commit `.env`.
