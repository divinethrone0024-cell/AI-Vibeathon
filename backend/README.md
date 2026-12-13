# NexusVision backend

FastAPI + PostgreSQL service that accepts CCTV videos, runs the AI pipeline in the
background and serves events, evidence images and the annotated video.

## Setup (Windows, Python 3.12)

```
cd backend
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```
Edit `.env` and set:
- `POSTGRES_PASSWORD`: any password; it is never committed.
- `JWT_SECRET`: at least 32 random characters. The API refuses to start without it. Generate one with
  `python -c "import secrets; print(secrets.token_urlsafe(48))"`.

## Database

```
docker compose up -d
alembic upgrade head
```
Check: start the API and open http://localhost:8000/health/db

## Users (there is no public sign-up)

```
python -m app.scripts.manage seed-demo        # the 5 demo accounts from the frontend; prompts for a password
python -m app.scripts.manage create-user --email a@b.com --name "A B" --role operator --org-id ORG-2026-001 --org-name "Police Operations"
```
Roles: `super_admin`, `organization_admin`, `operator`, `analyst`, `viewer`. Re-running only creates what is missing.

## Run

```
uvicorn app.main:app --reload --port 8000
```
Interactive docs: http://localhost:8000/docs

## Tests

```
python -m pytest
```
Uses a temporary SQLite database by default. To run against Postgres:
`set TEST_DATABASE_URL=postgresql+psycopg://USER:PASSWORD@localhost:5432/nexusvision_test`
(use a throwaway database: the tests drop and recreate the tables).

## Authentication and permissions

`POST /api/v1/auth/login` with `{"email", "password", "role", "organization_id"}` returns a bearer token
(`organization_id` is required for organization roles and must be omitted for `super_admin`, like the portal UI).
Send it on every call: `Authorization: Bearer <token>`. Tokens last `JWT_EXPIRE_MINUTES` (60); there is no refresh yet,
so the frontend signs in again on a `401`. After 5 failed logins an account is locked for 15 minutes (`429`).

Permissions per role are the same table as `frontend/src/auth/auth.ts`; the backend enforces them
(`app/core/permissions.py`, kept in sync by `tests/test_permissions_sync.py`).

- Analysis endpoints need `video.analyze`; the audit log needs `audit.view`.
- Tenant isolation: users only see their own organization's analyses (other orgs get `404`).
  `super_admin` sees everything.
- `<img>` and `<video>` cannot send headers, so call `POST /api/v1/analyses/{id}/media-token` and append
  `?token=<token>` to the evidence/video URLs. The token works for that one analysis for 5 minutes.

## Audit log

`GET /api/v1/audit-logs` (needs `audit.view`; organization users see only their own organization).
Filters: `action`, `module`, `result` (Success/Failed/Stopped), `actor`, `q`, `date_from`, `date_to`,
`limit`, `offset`; `organization_id` for super admin.
Recorded: logins (success, failure, lockout), permission denials, uploads, analysis completed/failed,
and every view of results, evidence and annotated video. Passwords and tokens are never stored.
The table is append-only: there is no edit/delete API and PostgreSQL rejects `UPDATE`/`DELETE` on it.

## API

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/auth/login` | public. Returns the bearer token |
| GET | `/api/v1/auth/me` | current user and permissions |
| POST | `/api/v1/analyses` | multipart: `video` file + `config` JSON string. Returns `202` |
| GET | `/api/v1/analyses` | history, newest first; `limit`, `offset`, `status` |
| GET | `/api/v1/analyses/{id}` | status: queued / processing / completed / failed |
| GET | `/api/v1/analyses/{id}/results` | `409` until completed |
| POST | `/api/v1/analyses/{id}/media-token` | short-lived token for evidence/video URLs |
| GET | `/api/v1/analyses/{id}/evidence/{event_id}` | JPEG (Bearer or `?token=`) |
| GET | `/api/v1/analyses/{id}/video` | MP4, supports Range (Bearer or `?token=`) |
| GET | `/api/v1/audit-logs` | audit trail |

`config` (JSON string; coordinates are normalized 0..1). Both `restricted_zone` and `virtual_line` are
**required** because the AI pipeline always runs all rules. Unknown fields are rejected, not ignored.
```json
{"restricted_zone": [[0.39,0.35],[0.61,0.35],[0.89,0.98],[0.15,0.98]],
 "virtual_line": [[0.28,0.70],[0.78,0.70]],
 "frame_stride": 5, "confidence_threshold": 0.1,
 "target_width": 854, "target_height": 480}
```
Only the two shapes are required; the rest show their defaults (the AI engineer's tested values).
Event types produced: `restricted_zone_intrusion`, `line_crossing`, `unattended_object_candidate`
(unattended-object detection runs with the AI engine's built-in settings).

Errors always look like `{"error": {"code": "...", "message": "..."}}`.

## AI integration

Only `app/services/ai_service.py` touches `ai_engine`. It builds
`VideoAnalysisPipeline(normalized_zone, normalized_line, model_path, frame_stride, target_width,
target_height, confidence_threshold)` for every job (so jobs never share tracker state), calls
`.run(video_path, output_dir)` and reads `unified_events.json`, `unified_analysis.mp4` and `evidence/*.jpg`
from the job's own output folder. Server paths in its output are stripped before anything reaches the API.

Setup (same venv as the backend):
```
python -m pip install -r requirements-ai.txt     # ultralytics + torch + opencv (large download)
```
and in `.env`: `AI_ENGINE_PATH=..` (the repo root, the folder that contains `ai_engine/`).
The YOLO weights (`models/yolo11n.pt`) are downloaded automatically on the first analysis (internet needed once).

The pipeline writes the annotated video as `mp4v`, which browsers cannot play, so the backend re-encodes it
to H.264 with ffmpeg (`imageio-ffmpeg` is installed with `requirements.txt`; or set `FFMPEG_PATH`).
If ffmpeg is unavailable the analysis still succeeds and a warning is logged.

If `ai_engine` or `ultralytics` cannot be imported, jobs end as `failed` with
"The AI pipeline is not installed on this server" (details in the server log).
