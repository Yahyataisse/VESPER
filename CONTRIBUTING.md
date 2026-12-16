# Contributing to VESPER

Thanks for helping make personal cloud storage easier to operate and audit.

## Development

1. Install Node.js 22.13 or later.
2. Copy `.env.example` to `.env`, set a random `JWT_SECRET` (32+ characters), and keep `.env` private.
3. Run `npm install` and then `npm run dev` from the repository root.
4. Run `npm test` and `npm run build` before opening a pull request.

## Pull requests

- Keep changes focused and explain user-visible behavior.
- Include tests for API behavior and security boundaries.
- Do not commit credentials, user data, databases or generated build output.
- Document new configuration and API behavior.
- Use conventional, descriptive commit messages where practical.

## Security-sensitive changes

Treat path handling, authorization, share tokens, upload limits and cryptographic choices as security boundaries. Never trust a client-provided filesystem path. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
