@echo off
cd /d "%~dp0..\..\apps\web" || exit /b 1
set "NODE_EXE=node"
if exist "%LOCALAPPDATA%\vite-plus\bin\node.exe" set "NODE_EXE=%LOCALAPPDATA%\vite-plus\bin\node.exe"
"%NODE_EXE%" "%~dp0..\..\node_modules\relay-compiler\cli.js" lsp --output=quiet-with-errors
