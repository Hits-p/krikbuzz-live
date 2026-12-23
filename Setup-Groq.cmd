@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $secret=Read-Host 'Paste Groq key (hidden)' -AsSecureString; $key=[Net.NetworkCredential]::new('', $secret).Password.Trim(); if($key -notmatch '^gsk_[a-zA-Z0-9_-]+$'){throw 'Invalid key format'}; $path=Join-Path (Get-Location) '.env'; $lines=if(Test-Path -LiteralPath $path){Get-Content -LiteralPath $path | Where-Object {$_ -notmatch '^\s*GROQ_API_KEY\s*='}}; [IO.File]::WriteAllLines($path,[string[]](@($lines)+@('GROQ_API_KEY='+$key)),[Text.UTF8Encoding]::new($false)); Write-Host 'Saved locally. Restart the server to activate Groq.'"
pause
