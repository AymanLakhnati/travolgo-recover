@echo off
REM TravolGo Recover: one command. Creates the venv + installs on first run, then starts API (:8000) and UI (:3000).
setlocal
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul
if not exist .venv (
  echo [setup] creating Python venv...
  python -m venv .venv || goto :err
  .venv\Scripts\python -m pip install -q -r backend\requirements.txt || goto :err
)
if not exist frontend\node_modules (
  echo [setup] installing frontend deps...
  pushd frontend & call npm install --no-audit --no-fund & popd
)
if not exist data\travolgo.db ( pushd backend & ..\.venv\Scripts\python -m scripts.seed & popd )
set PYTHONUTF8=1
start "TravolGo API" cmd /k "cd /d %~dp0backend && ..\.venv\Scripts\python -m uvicorn app.main:app --port 8000"
start "TravolGo UI" cmd /k "cd /d %~dp0frontend && npm run dev"
echo.
echo   UI:  http://localhost:3000     API docs: http://localhost:8000/docs
echo   (DEMO_MODE in .env decides replay vs live; default replay, no API key needed)
timeout /t 8 >nul & start http://localhost:3000
exit /b 0
:err
echo setup failed & exit /b 1
