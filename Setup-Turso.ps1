param([switch]$Test)
$ErrorActionPreference='Stop'
function Convert-TursoEndpoint([string]$value){
 $value=($value.Trim() -replace '^TURSO_DATABASE_URL\s*=\s*','').Trim().Trim([char]34,[char]39).Trim()
 if($value -match '^(?:(libsql|https|turso)://)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.turso\.io)(?::443)?/?$'){
  $protocol=if($Matches[1] -eq 'turso'){'turso'}else{'libsql'}
  return $protocol+'://'+$Matches[2].ToLowerInvariant()
 }
}
if($Test){
 foreach($sample in 'libsql://demo.turso.io','https://demo.turso.io/','TURSO_DATABASE_URL="libsql://demo.turso.io"','demo.turso.io','turso://demo.turso.io'){
  if(!(Convert-TursoEndpoint $sample)){throw 'URL test failed'}
 }
 if(Convert-TursoEndpoint 'https://demo.turso.io.example.com'){throw 'Domain test failed'}
 Write-Host 'URL tests passed'
 return
}
do{
 $url=Convert-TursoEndpoint (Read-Host 'Paste the Database URL from Turso, then press Enter')
 if(!$url){Write-Host 'Copy the Database URL ending in .turso.io, not the dashboard link. Try again.'}
}until($url)
if($url.StartsWith('turso://')){Write-Host 'Turso engine detected. Compatibility must be checked before migration.'}
do{
 $secret=Read-Host 'Paste the read/write database token (hidden)' -AsSecureString
 $token=([Net.NetworkCredential]::new('', $secret).Password.Trim() -replace '^TURSO_AUTH_TOKEN\s*=\s*','').Trim().Trim([char]34,[char]39)
 if($token -notmatch '^[a-zA-Z0-9._=-]{30,}$'){Write-Host 'Please copy the full database token and try again.'}
}until($token -match '^[a-zA-Z0-9._=-]{30,}$')
[IO.File]::WriteAllLines((Join-Path (Get-Location) '.env.turso'),[string[]]@(('TURSO_DATABASE_URL='+$url),('TURSO_AUTH_TOKEN='+$token)),[Text.UTF8Encoding]::new($false))
Write-Host 'Saved locally. You can close this window.'
