@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
node --disable-warning=ExperimentalWarning src\cli.mjs sync
set "code=%ERRORLEVEL%"
popd
pause
exit /b %code%
