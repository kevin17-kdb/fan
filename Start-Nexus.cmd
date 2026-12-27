@echo off
setlocal
cd /d "%~dp0"
set "NEXUS_AI=ollama"
if not defined OLLAMA_MODEL set "OLLAMA_MODEL=qwen2.5:3b"
where ollama >nul 2>&1
if errorlevel 1 (
  echo Install Ollama from https://ollama.com/download/windows and reopen this launcher to enable local AI.
  echo Starting Nexus without local inference.
  goto run
)
ollama list >nul 2>&1
if errorlevel 1 (
  start "Ollama" /min ollama serve
  timeout /t 4 /nobreak >nul
)
ollama show "%OLLAMA_MODEL%" >nul 2>&1
if errorlevel 1 (
  choice /m "Download the local AI model now"
  if not errorlevel 2 ollama pull "%OLLAMA_MODEL%"
)
:run
if not defined PORT set PORT=8080
set NEXUS_OPEN=1
py server.py
if errorlevel 1 pause
