PY=.venv/Scripts/python
.PHONY: setup run api ui seed precompute eval test e2e e2e-real clean-live

setup:
	python -m venv .venv && $(PY) -m pip install -r backend/requirements.txt && cd frontend && npm install
api:
	cd backend && PYTHONUTF8=1 ../$(PY) -m uvicorn app.main:app --port 8000
ui:
	cd frontend && npm run dev
run:
	@echo "run 'make api' and 'make ui' in two terminals (or run.bat on Windows)"
seed:            # regenerates the 300 chats. WARNING: wipes model outputs in the DB (cache/ restores them via precompute)
	cd backend && ../$(PY) -m scripts.gen_data
precompute:      # needs ANTHROPIC_API_KEY. Re-runs are free (served from cache/llm)
	cd backend && PYTHONUTF8=1 ../$(PY) -m scripts.precompute --sync && ../$(PY) -m scripts.eval && ../$(PY) -m scripts.precompute_c
eval:
	cd backend && ../$(PY) -m scripts.eval
test:
	cd backend && ../$(PY) -m pytest tests -q
e2e:             # hermetic, mock fixtures
	cd frontend && npx playwright test
e2e-real:        # against API on :8000 (run it with DEMO_MODE=1); E2E_BASE_URL=http://localhost:3000 targets the stage build
	cd frontend && E2E_REAL=1 npx playwright test
clean-live:      # remove live-simulated chats (ids >= 1000) from the demo DB
	$(PY) -c "import sqlite3;c=sqlite3.connect('data/travolgo.db');[c.execute(f'delete from {t} where {k}>=1000') for t,k in [('message','conv_id'),('triage','conv_id'),('autopsy','conv_id'),('winbackdraft','conv_id'),('conversation','id')]];c.commit()"
