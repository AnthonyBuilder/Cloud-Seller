<#
  Gera o instalador do Windows NA SUA MÁQUINA e (opcionalmente) publica no GitHub Releases,
  sem depender do GitHub Actions (útil quando a conta tem problema de cobrança).

  Uso (PowerShell, na raiz do projeto):
    .\scripts\release-desktop.ps1 -ServerUrl https://seu-dominio.com
    .\scripts\release-desktop.ps1 -ServerUrl https://seu-dominio.com -Publish -Tag desktop-v1.1.0

  -Publish exige o GitHub CLI (https://cli.github.com) autenticado: gh auth login
#>
param(
  [Parameter(Mandatory = $true)][string]$ServerUrl,
  [switch]$Publish,
  [string]$Tag = 'desktop-v1.1.0',
  [string]$Repo = 'AnthonyBuilder/Cloud-Seller'
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

node scripts/check-backup.cjs
if ($LASTEXITCODE -ne 0) { throw 'Testes do backup falharam.' }

$env:CLOUD_SELLER_SERVER_URL = $ServerUrl
Push-Location desktop
npm ci
if ($LASTEXITCODE -ne 0) { throw 'npm ci falhou.' }
npm run dist:win
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o instalador.' }
Pop-Location

$exe = 'desktop\release\Cloud-Seller-Backup-Setup.exe'
if (-not (Test-Path $exe)) { throw "Instalador não encontrado em $exe" }
Write-Host "Instalador gerado: $exe" -ForegroundColor Green

if ($Publish) {
  gh release view $Tag --repo $Repo *> $null
  if ($LASTEXITCODE -eq 0) {
    gh release upload $Tag $exe --repo $Repo --clobber
  } else {
    gh release create $Tag $exe --repo $Repo --title $Tag --notes 'App de backup Cloud Seller' --latest
  }
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao publicar o release.' }
  Write-Host "Publicado: https://github.com/$Repo/releases/latest/download/Cloud-Seller-Backup-Setup.exe" -ForegroundColor Green
}
