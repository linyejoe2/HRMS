REM Rebuild frontend\dist only on the dev machine (prod has no node_modules and uses the shipped dist)
if exist frontend\node_modules (
    pushd frontend
    call npm run build || (popd & exit /b 1)
    popd
)
docker compose build
docker compose up -d

echo 10/23/25 16:35
echo feat: Enhance attendance clock-in/out logic to retain earliest clock-in and latest clock-out records
