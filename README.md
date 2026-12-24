# Traffic Rules and Fine Advisor

A small neuro-symbolic website for AIC372 (Knowledge Representation and Reasoning).

Deep Learning evidence is converted into symbolic facts only when its confidence
is at least tau = 0.70. A forward-chaining inference engine then applies 25
Horn-clause rules to derive violations, fine category, licence review, advice
and a full reasoning trace.

## Structure

- `frontend/` — HTML, CSS and JavaScript interface
- `backend/server.py` — Python standard-library backend and inference engine
- `api/` — Vercel serverless wrappers for the backend API

## Run locally

```bash
python3 backend/server.py
```

Then open http://localhost:8000

## API

- `GET /api/health`
- `GET /api/rules`
- `POST /api/advise`

Fine categories only — official amounts must be verified from the current schedule.
