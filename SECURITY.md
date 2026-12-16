# Security policy

## Supported versions

Security fixes target the latest supported release. VESPER is currently pre-1.0; deployments should track the default branch and review updates before upgrading.

## Reporting a vulnerability

Do not open a public issue for an exploitable vulnerability. Contact the maintainer through the private vulnerability reporting feature on the GitHub repository, including affected version, impact and a minimal reproduction. Allow time for triage and a coordinated fix before disclosure.

## Deployment requirements

- Use HTTPS through a trusted reverse proxy for any network-accessible deployment.
- Set a high-entropy `JWT_SECRET` of at least 32 characters and never reuse it.
- Restrict network access and protect host backups; the database contains account and share metadata.
- Keep Node.js, Docker and dependencies patched. Do not mount the storage volume into untrusted containers.
- Use strong unique account passwords and restrict access to the first-run setup window.
- Review proxy upload limits and timeouts. Avoid placing sensitive data in public share links.

## Current limitations

This initial release uses bearer tokens held in browser session storage, does not provide MFA, does not encrypt file contents, and has not undergone an independent security audit. It is not suitable for regulated workloads without additional controls and review. A share password is currently supplied as a query parameter to the download endpoint; do not use password-protected links where URL logging is uncontrolled.
