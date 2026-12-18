# Khatarnak Calculator

An offline-first scientific calculator packaged as a Windows desktop app and an Android app. Both native apps use the same calculator UI and calculation engine in `web/index.html`. No remote fonts, CDNs, external APIs, or network connection are needed for calculations.

## Features

- Standard and scientific modes: trigonometry, inverse trigonometry, logarithms, roots, powers, factorials, permutations/combinations, percentage and modulo.
- Exact integer/fraction arithmetic where possible, with approximate scientific results when required.
- Live expression preview, editable cursor, Ans, memory, history and copy.
- Themes and custom key colours, optional key sound and Android vibration.
- App-style fullscreen layout and a custom launcher/taskbar icon.
- Browser/PWA offline shell plus native Windows and Android builds.

## Build

Requires Node.js 22+, Python 3 with Pillow, Rust stable and Tauri's Windows prerequisites. Android builds also need Android SDK and JDK 21.

```sh
python -m pip install Pillow
python scripts/generate_app_icons.py
npm install
npm run tauri:build
npx cap add android
npx cap sync android
python scripts/generate_android_icons.py
cd android && ./gradlew assembleDebug
```

GitHub Actions builds a Windows NSIS setup EXE and an installable Android debug APK on pushes to `main` and manual workflow runs. Version tags matching `v*` also publish both files as GitHub Release assets.

## Packaging notes

- The Windows app uses WebView2 to keep the executable small. The installer bootstraps WebView2 when it is missing; calculator operation itself is offline.
- The Android APK is debug-signed for direct sideloading/testing, not Play Store production signing.
