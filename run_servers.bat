@echo off
echo Starting servers...

:: Try to find Python executable
set PYTHON_EXE=python
where python >nul 2>&1
if %errorlevel% neq 0 (
    echo Error: Python not found in PATH
    echo Please ensure Python is installed and added to PATH
    pause
    exit /b 1
)

echo Debug: Using Python at: %PYTHON_EXE%
echo Debug: Current directory is: %CD%
echo Debug: Batch file location is: %~dp0

:: Start Node API server (from project\server)
echo Starting Node API server...
start "Node API" cmd /k "cd /d %~dp0server && node index.js"

:: Start Flask ML server (from project\server)
echo Starting Flask ML server...
start "Flask ML Server" cmd /k "cd /d %~dp0server && "%PYTHON_EXE%" -u server.py"

:: Start any local Python test server if present (server.py under src/components)
if exist "%~dp0src\components\server.py" (
    start "Python Server" cmd /k "cd /d %~dp0src\components && python server.py"
) else (
    echo No Python server found at src\components\server.py - skipping
)

:: Start Vite dev server from project root
start "Vite Dev" cmd /k "cd /d %~dp0 && npm run dev"

echo All servers started.
pause
