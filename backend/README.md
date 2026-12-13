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
Edit `.env` and set `POSTGRES_PASSWORD` (any password; it is never committed).

## Database

```
docker compose up -d
alembic upgrade head
```
Check: start the API and open http://localhost:8000/health/db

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

## API

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/analyses` | multipart: `video` file + `config` JSON string. Returns `202` |
| GET | `/api/v1/analyses/{id}` | status: queued / processing / completed / failed |
| GET | `/api/v1/analyses/{id}/results` | `409` until completed |
| GET | `/api/v1/analyses/{id}/evidence/{event_id}` | JPEG |
| GET | `/api/v1/analyses/{id}/video` | MP4, supports Range |

`config` example (all coordinates normalized 0..1):
```json
{"restricted_zone": [[0.1,0.1],[0.6,0.1],[0.6,0.9],[0.1,0.9]],
 "virtual_line": [[0.1,0.5],[0.9,0.5]],
 "detect_unattended": false,
 "frame_stride": 5, "confidence_threshold": 0.35,
 "image_size": 640, "track_timeout_seconds": 5.0}
```
At least one of `restricted_zone`, `virtual_line`, `detect_unattended` is required.

Errors always look like `{"error": {"code": "...", "message": "..."}}`.

## AI integration

Only `app/services/ai_service.py` touches `ai_engine`. It expects
`ai_engine.pipeline.video_analysis_pipeline.VideoAnalysisPipeline(config_dict).run(video_path=..., output_dir=...)`
to write `unified_events.json`, `unified_analysis.mp4` and `evidence/*.jpg` into `output_dir`.
Until that module exists, jobs end as `failed` with "The AI pipeline is not installed on this server".
Set `AI_ENGINE_PATH` in `.env` to the folder that contains `ai_engine/` (the repo root).
Install the AI engine's own requirements in the same venv.
