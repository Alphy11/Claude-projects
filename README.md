# WilliamsPhamily

Real-time multilingual conversation assistant. Streams audio from a device
microphone to a server-side STT engine, receives transcription tokens
annotated with speaker identity and translation, and plays translated output
through the device speaker.

Language pairs: English ↔ Vietnamese, English ↔ Korean, Vietnamese ↔ Korean.

See `SPEC.md` for the full engineering specification.

## Layout

```
artifacts/
  listener-app/      React + Vite frontend
  api-server/        Express + WebSocket backend
  mockup-sandbox/    Design preview Vite dev server
lib/
  api-spec/          OpenAPI 3.x YAML
  api-zod/           Generated Zod schemas
  api-client-react/  Generated TanStack Query hooks
  db/                Drizzle ORM schema + PG client
```

## Setup

```bash
pnpm install
```

## Develop

```bash
# Frontend (port 5173)
pnpm dev:app

# Backend (set PORT and SONIOX_API_KEY)
PORT=8787 SONIOX_API_KEY=... pnpm dev:api

# Mockup sandbox (port 5174)
pnpm dev:mockup
```

## Environment variables

### Backend (`artifacts/api-server`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | yes | — | HTTP/WS listen port |
| `SONIOX_API_KEY` | yes | — | Master Soniox API key |
| `DEFAULT_OBJECT_STORAGE_BUCKET_ID` | no | — | GCS bucket for audio archives |
| `MAX_SESSION_MINUTES` | no | `90` | Per-session hard ceiling |
| `RECORD_FIXTURE` | no | — | If `"true"`, log WS frames to `fixtures/` |
| `NODE_ENV` | no | `development` | |

### Frontend (`artifacts/listener-app`)

| Variable | Description |
|---|---|
| `VITE_ACCESS_CODE` | Access code for the `AccessGate` (bypassed in dev) |
| `VITE_API_URL` | Backend URL for the dev proxy (default `http://localhost:8787`) |

## Build

```bash
pnpm build
```
