@echo off
REM TravolGo Recover: STAGE MODE. Production build of the UI (built once, no dev compile lag) + API without reload.
REM run.bat is the dev launcher; this one is for presenting. Set NO_BROWSER=1 to skip opening the browser.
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
  pushd frontend & call npm install --no-audit --no-fund || goto :err
  popd
)
if not exist frontend\.next\BUILD_ID (
  echo [build] building the UI once ^(about a minute^)...
  pushd frontend & call npm run build || goto :err
  popd
)
if not exist data\travolgo.db ( pushd backend & ..\.venv\Scripts\python -m scripts.seed & popd )
set PYTHONUTF8=1
start "TravolGo API" cmd /k "cd /d %~dp0backend && ..\.venv\Scripts\python -m uvicorn app.main:app --port 8000"
start "TravolGo UI" cmd /k "cd /d %~dp0frontend && npm start"
echo.
echo   UI:  http://localhost:3000     API: http://localhost:8000/api/health
echo   Rebuild the UI after frontend changes: delete frontend\.next and rerun this file.
if not defined NO_BROWSER ( ping -n 9 127.0.0.1 >nul & start http://localhost:3000 )
exit /b 0
:err
echo setup failed
exit /b 1
