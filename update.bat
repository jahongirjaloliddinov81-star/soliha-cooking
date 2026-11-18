@echo off
REM ============================================================
REM  SOLIHA COOKING - upload your changes to GitHub
REM  After upload: Vercel updates the website automatically,
REM  and Supabase applies new database changes automatically.
REM ============================================================
cd /d "%~dp0"
echo.
echo ===== SOLIHA COOKING: upload changes to GitHub =====
echo.

git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
  echo STOP: this folder is not a Git project.
  goto end
)

echo [1/4] Downloading the newest version from GitHub...
git pull --ff-only
if errorlevel 1 (
  echo.
  echo STOP: GitHub has changes that clash with yours.
  echo Nothing was uploaded. Ask Claude what to do.
  goto end
)

echo.
echo [2/4] Looking for changes...
git add -A
git diff --cached --quiet
if not errorlevel 1 (
  echo No changes to upload. Everything is already on GitHub.
  goto end
)

REM Safety check: never upload secret key files
git diff --cached --name-only | findstr /i /r "\.env$ \.env\.local$ \.env\.production$ \.env\.development$" >nul
if not errorlevel 1 (
  git reset -q
  echo.
  echo STOP: a secret file .env was about to be uploaded.
  echo Nothing was uploaded. Ask Claude what to do.
  goto end
)

echo.
echo These files will be uploaded:
git diff --cached --name-status
echo.

echo [3/4] Saving a snapshot...
set "MSG="
set /p "MSG=Describe what changed (or just press Enter): "
if not defined MSG set "MSG=Update"
git commit -q -m "%MSG%"
if errorlevel 1 (
  echo STOP: saving the snapshot failed. Ask Claude what to do.
  goto end
)

echo.
echo [4/4] Uploading to GitHub...
git push
if errorlevel 1 (
  echo.
  echo STOP: upload failed. Your snapshot is saved on this laptop.
  echo Check your internet, then run update.bat again.
  goto end
)

echo.
echo DONE! The website will update in 1-2 minutes:
echo https://soliha-cooking.vercel.app

:end
echo.
pause
