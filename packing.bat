@echo off
setlocal
REM Keep this file ASCII-only: cmd parses .bat files in the console code page (e.g. Big5),
REM and multi-byte UTF-8 comments can swallow the following line.
echo =====================================
echo Packing project to release.zip ...
echo =====================================

set OUTPUT=release.zip

REM Remove the old archive first so a failed build can't leave a stale one to upload by mistake
if exist %OUTPUT% del %OUTPUT%

REM Build the frontend here (tsc type-check + vite build + unit tests); prod never runs npm
echo Building frontend ...
pushd frontend
if not exist node_modules (
    call npm ci --no-audit --no-fund || goto :frontend_failed
)
call npm run build || goto :frontend_failed
call npm test || goto :frontend_failed
popd

REM Zip the project; frontend\dist is shipped, backend\dist is not
"%~dp07za.exe" a -tzip %OUTPUT% * -xr!database -xr!.vscode -xr!data -xr!node_modules -x!.env -x!.gitignore -x!%OUTPUT% -xr!.git -x!README.md -x!test.html -x!backend\dist -x!7za.exe -xr!example -xr!uploads -x!release* -xr!.github -xr!.claude -x!.env.test
if errorlevel 1 (
    echo [ERROR] 7za failed. release.zip is incomplete; do not upload it.
    pause
    exit /b 1
)

echo =====================================
echo Done! Output: %OUTPUT%
echo =====================================
pause
exit /b 0

:frontend_failed
popd
echo =====================================
echo [ERROR] Frontend build or tests failed. release.zip was NOT created.
echo =====================================
pause
exit /b 1
