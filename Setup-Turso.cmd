@echo off
cd /d "%~dp0"
title Krikbuzz - Turso setup (updated)
powershell.exe -NoProfile -Command "& ([scriptblock]::Create([IO.File]::ReadAllText((Join-Path (Get-Location) 'Setup-Turso.ps1'))))"
pause
