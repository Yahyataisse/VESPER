# Deployment

## Docker Compose

Copy `.env.example` to `.env`, set `JWT_SECRET` to a unique random value of 32+ characters and set `PUBLIC_URL` to your public HTTPS URL. Run `docker compose up --build -d`. The Compose service stores persistent files and SQLite data in the `vesper-data` named volume. Use `docker compose logs -f` to inspect startup and `docker compose down` to stop it without deleting data.

## VPS and reverse proxy

Place VESPER behind a maintained reverse proxy such as Nginx or Caddy. Expose only HTTPS (443) to the internet; do not publish the API port directly. Forward the original host and client IP headers and set a request-body limit and timeout compatible with `MAX_UPLOAD_BYTES`. Restrict access to the host's data volume and back up the data directory as a consistent unit.

Example Nginx location configuration (adapt certificates, DNS and limits to your environment):

```nginx
server {
    listen 443 ssl http2;
    server_name cloud.example.net;
    client_max_body_size 10g;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

Obtain and renew TLS certificates with your chosen ACME client. Set `PUBLIC_URL=https://cloud.example.net` and `CORS_ORIGIN` to the exact browser origin. Never use wildcard CORS for a public instance.

## Backups and upgrades

Back up the SQLite database and file directory together while the service is stopped, or use a SQLite-aware backup procedure. Verify restore procedures before relying on backups. Preserve the same JWT secret across upgrades or existing browser sessions will need to sign in again. Pull updates, rebuild the image and review release notes before restarting.
