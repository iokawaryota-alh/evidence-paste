param(
  [string]$Url = "http://127.0.0.1:8000/index.html",
  [string]$OutFile = "playwright/artifacts/home.png"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command playwright -ErrorAction SilentlyContinue)) {
  throw "playwright CLI was not found."
}

$outDir = Split-Path -Parent $OutFile
if ($outDir) {
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null
}

Write-Host "Capturing screenshot from $Url"
playwright screenshot --device="Desktop Chrome" $Url $OutFile
Write-Host "Saved to $OutFile"
