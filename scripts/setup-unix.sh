#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
  cp .env.example .env
  secret=$(openssl rand -hex 32)
  sed "s/^JWT_SECRET=.*/JWT_SECRET=$secret/" .env > .env.tmp
  mv .env.tmp .env
  printf '%s\n' 'Created .env with a fresh JWT secret.'
else
  printf '%s\n' 'Existing .env preserved.'
  if grep -q '^JWT_SECRET=replace-with-at-least-32-random-characters' .env; then
    secret=$(openssl rand -hex 32)
    sed "s/^JWT_SECRET=.*/JWT_SECRET=$secret/" .env > .env.tmp
    mv .env.tmp .env
  fi
  for key in VESPER_ADMIN_NAME VESPER_ADMIN_EMAIL VESPER_ADMIN_PASSWORD; do
    if ! grep -q "^${key}=" .env; then
      printf '%s=\n' "$key" >> .env
    fi
  done
fi
chmod 600 .env
npm install
printf '%s\n' 'Setup complete. Start development with: npm run dev'
