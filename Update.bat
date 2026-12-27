@echo off
rem Gets the newest version of Stefs Adventure from GitHub and replaces the game files in this folder.
rem Saves are stored in the browser, so they are not touched.
title Stefs Adventure - Update
set "GAME_DIR=%~dp0"
rem Everything stands in one block, because this file replaces itself during the update.
(
powershell -NoProfile -Command ^
 "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; $code = 0;" ^
 "$game = $env:GAME_DIR; $temp = Join-Path $env:TEMP ('StefsAdventure-' + [guid]::NewGuid());" ^
 "function Get-GameVersion($dir) { [regex]::Match([IO.File]::ReadAllText((Join-Path $dir 'js\config.js')), 'VERSION = .(\d+\.\d+)').Groups[1].Value };" ^
 "function Get-Number($text) { [double]::Parse($text, [Globalization.CultureInfo]::InvariantCulture) };" ^
 "try {" ^
 "  if (-not (Test-Path -LiteralPath (Join-Path $game 'index.html')) -or -not (Test-Path -LiteralPath (Join-Path $game 'js\config.js'))) { throw 'This is not the game folder. Extract the ZIP file first and keep Update.bat next to index.html.' };" ^
 "  if (Test-Path -LiteralPath (Join-Path $game '.git')) { throw 'This folder belongs to Git. Run git pull instead.' };" ^
 "  Write-Host 'Looking for the newest version...';" ^
 "  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12;" ^
 "  [void](New-Item -ItemType Directory -Path $temp); $zip = Join-Path $temp 'game.zip'; $new = Join-Path $temp 'new';" ^
 "  Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/Stef115/stefs-adventure/releases/latest/download/Stefs-Adventure.zip' -OutFile $zip;" ^
 "  Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($zip, $new);" ^
 "  $source = Join-Path $new 'Stefs Adventure'; if (-not (Test-Path -LiteralPath (Join-Path $source 'index.html'))) { throw 'The download is not complete.' };" ^
 "  $old = Get-GameVersion $game; $latest = Get-GameVersion $source;" ^
 "  if ((Get-Number $latest) -le (Get-Number $old)) { Write-Host ('You already have the newest version: ' + $old) }" ^
 "  else { Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination $game -Recurse -Force; Write-Host ('Done! Updated from ' + $old + ' to ' + $latest + '.'); Write-Host 'Open index.html to play. If the game is still open, reload the page.' }" ^
 "} catch { $code = 1; Write-Host ('The update did not work: ' + $_.Exception.Message); Write-Host 'You can also download the game here: https://github.com/Stef115/stefs-adventure' }" ^
 "finally { if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue } };" ^
 "exit $code"
echo.
pause
exit /b
)
