@echo off
title Soliha Cooking - update
cd /d "%~dp0"
echo Getting the latest changes from GitHub...
for /f %%i in ('git rev-parse HEAD:package-lock.json') do set BEFORE=%%i
git pull
if errorlevel 1 (
  echo.
  echo Something went wrong with git pull. Copy the message above and send it to Claude.
  pause
  exit /b 1
)
for /f %%i in ('git rev-parse HEAD:package-lock.json') do set AFTER=%%i
if not "%BEFORE%"=="%AFTER%" (
  echo.
  echo Packages changed - running npm install...
  call npm install
) else (
  echo.
  echo Packages did not change - npm install not needed.
)
echo.
echo Done! Your folder is up to date.
pause
