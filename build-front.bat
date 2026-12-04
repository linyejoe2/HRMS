REM Rebuild frontend\dist only on the dev machine (prod has no node_modules and uses the shipped dist)
if exist frontend\node_modules (
    pushd frontend
    call npm run build || (popd & exit /b 1)
    popd
)
docker compose build frontend
docker compose up -d
