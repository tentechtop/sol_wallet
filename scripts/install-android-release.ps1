param(
  [string]$DeviceId = "",
  [switch]$SkipLaunch
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function Write-Step {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Message
  )

  Write-Host "[install-release] $Message"
}

function Require-Command {
  param(
    [Parameter(Mandatory = $true)]
    [string]$CommandName
  )

  $command = Get-Command -Name $CommandName -ErrorAction SilentlyContinue
  if ($null -eq $command) {
    throw "未找到命令: $CommandName"
  }
}

function Get-ConnectedDeviceIds {
  $deviceLines = & adb devices | Select-Object -Skip 1
  $connectedDeviceIds = @()

  foreach ($deviceLine in $deviceLines) {
    if ($deviceLine -match "^([^\s]+)\s+device$") {
      $connectedDeviceIds += $Matches[1]
    }
  }

  return $connectedDeviceIds
}

function Resolve-TargetDeviceId {
  param(
    [string]$PreferredDeviceId
  )

  [string[]]$connectedDeviceIds = @(Get-ConnectedDeviceIds)
  if ($connectedDeviceIds.Count -eq 0) {
    throw "没有检测到已连接的 Android 设备"
  }

  if ([string]::IsNullOrWhiteSpace($PreferredDeviceId)) {
    if ($connectedDeviceIds.Count -gt 1) {
      throw "检测到多个设备，请使用 -DeviceId 指定目标设备: $($connectedDeviceIds -join ', ')"
    }
    return $connectedDeviceIds[0]
  }

  if ($connectedDeviceIds -notcontains $PreferredDeviceId) {
    throw "指定设备不在线: $PreferredDeviceId。当前在线设备: $($connectedDeviceIds -join ', ')"
  }

  return $PreferredDeviceId
}

function Invoke-ProcessStep {
  param(
    [Parameter(Mandatory = $true)]
    [string]$FilePath,
    [Parameter(Mandatory = $true)]
    [string[]]$ArgumentList,
    [Parameter(Mandatory = $true)]
    [string]$WorkingDirectory
  )

  Write-Step ("执行: " + $FilePath + " " + ($ArgumentList -join " "))
  Push-Location -Path $WorkingDirectory
  try {
    & $FilePath @ArgumentList
    if ($LASTEXITCODE -ne 0) {
      throw "命令执行失败: $FilePath $($ArgumentList -join ' ')"
    }
  }
  finally {
    Pop-Location
  }
}

$scriptDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDirectory
$androidDirectory = Join-Path $projectRoot "android"
$gradleWrapperPath = Join-Path $androidDirectory "gradlew.bat"
$packageName = "com.poswallet.mobile"
$previousAndroidSerial = $env:ANDROID_SERIAL

try {
  Require-Command -CommandName "adb"

  if (-not (Test-Path -Path $gradleWrapperPath)) {
    throw "未找到 Gradle 包装器: $gradleWrapperPath"
  }

  $targetDeviceId = Resolve-TargetDeviceId -PreferredDeviceId $DeviceId
  $env:ANDROID_SERIAL = $targetDeviceId

  Write-Step "目标设备: $targetDeviceId"
  Invoke-ProcessStep -FilePath $gradleWrapperPath -ArgumentList @("installRelease") -WorkingDirectory $androidDirectory

  if (-not $SkipLaunch.IsPresent) {
    Invoke-ProcessStep `
      -FilePath "adb" `
      -ArgumentList @("-s", $targetDeviceId, "shell", "monkey", "-p", $packageName, "-c", "android.intent.category.LAUNCHER", "1") `
      -WorkingDirectory $projectRoot
  }

  Write-Step "完成"
}
finally {
  $env:ANDROID_SERIAL = $previousAndroidSerial
}
