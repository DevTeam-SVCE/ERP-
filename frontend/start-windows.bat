@echo off
cd /d "%~dp0"
echo Installing packages (first time only, needs internet)...
call npm install
echo Starting the app. Open the Local address shown below in your browser.
call npm run dev -- --force --open
pause
