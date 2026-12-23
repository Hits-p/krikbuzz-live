@echo off
cd /d "%~dp0"
echo Open http://localhost:3000 and keep this window open
node --env-file-if-exists=.env server.js
pause
