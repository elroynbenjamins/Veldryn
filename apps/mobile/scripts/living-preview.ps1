# Build an offline, debug-signed APK with a separate application ID.
# Run in a child shell so the environment stays local to this build.
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot/../android"
$env:EXPO_NO_DOTENV = '1'
$env:NODE_ENV = 'production'
$env:CI = '1'
$env:EXPO_PUBLIC_SERVER_GAMEPLAY = 'false'
$env:EXPO_PUBLIC_LIVING_PREVIEW = '1'
$env:EXPO_PUBLIC_RELEASE_CHANNEL = 'preview'
$env:EXPO_PUBLIC_SUPABASE_URL = ''
$env:EXPO_PUBLIC_SUPABASE_ANON_KEY = ''
$env:VELDRYN_KEYSTORE_PATH = ''
./gradlew.bat :app:assembleRelease -PlivingPreview '-PreactNativeArchitectures=arm64-v8a,x86_64' --max-workers=3 -x lintVitalRelease --console=plain
if ($LASTEXITCODE) { throw 'Android build failed' }
$apk = Resolve-Path 'app/build/outputs/apk/release/app-release.apk'
$aapt = Get-ChildItem "$env:ANDROID_HOME/build-tools/*/aapt.exe" | Sort-Object FullName -Descending | Select-Object -First 1
$badging = & $aapt.FullName dump badging $apk
if ($LASTEXITCODE -or !($badging -match "package: name='com.elroybenjamins.veldryn.living'") -or
    ($badging -match 'android.permission.INTERNET|com.android.vending.BILLING') -or
    !($badging -match 'launchable-activity:')) { throw 'Preview package verification failed' }
Copy-Item -LiteralPath $apk -Destination '../Veldryn-Living.apk'
Get-FileHash '../Veldryn-Living.apk'
