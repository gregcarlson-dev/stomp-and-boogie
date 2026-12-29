@echo off
title Stomp and Boogie: Shredded Rug Edition (Version 3)
cd /d "%~dp0"
echo ============================================================
echo   STOMP AND BOOGIE: SHREDDED RUG EDITION (Version 3)
echo   Starting local 100%% offline game server on http://localhost:8765
echo   Keep this window open while playing!
echo ============================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  python -m http.server 8765
  goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  py -3 -m http.server 8765
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  npx --yes http-server -p 8765 -c-1
  goto :eof
)

echo Python and Node were not found — starting built-in Windows PowerShell server...
start "" http://localhost:8765
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$l = New-Object System.Net.HttpListener; $l.Prefixes.Add('http://localhost:8765/'); $l.Start(); " ^
  "$root = (Get-Location).Path; " ^
  "while ($l.IsListening) { " ^
  "  $ctx = $l.GetContext(); $rel = $ctx.Request.Url.LocalPath.TrimStart('/'); if (-not $rel) { $rel = 'index.html' }; " ^
  "  $p = Join-Path $root ($rel -replace '/', '\'); " ^
  "  if (Test-Path $p -PathType Leaf) { " ^
  "    $ext = [IO.Path]::GetExtension($p).ToLower(); " ^
  "    $ct = switch ($ext) { '.html' {'text/html; charset=utf-8'} '.css' {'text/css'} '.js' {'application/javascript'} '.mjs' {'application/javascript'} '.wasm' {'application/wasm'} '.json' {'application/json'} '.mp3' {'audio/mpeg'} '.svg' {'image/svg+xml'} default {'application/octet-stream'} }; " ^
  "    $ctx.Response.ContentType = $ct; $bytes = [IO.File]::ReadAllBytes($p); $ctx.Response.OutputStream.Write($bytes,0,$bytes.Length); " ^
  "  } else { $ctx.Response.StatusCode = 404 }; " ^
  "  $ctx.Response.Close(); " ^
  "}"
