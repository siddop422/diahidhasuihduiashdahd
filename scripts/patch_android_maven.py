#!/usr/bin/env python3
"""Put Google's Maven Central mirror before Maven Central in generated Android Gradle files."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ANDROID = ROOT / "android"
MIRROR = "https://maven-central.storage-download.googleapis.com/maven2/"

def main():
    changed = []
    for path in ANDROID.rglob("*"):
        if not path.is_file() or path.suffix not in (".gradle", ".kts"):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        if "mavenCentral()" not in text:
            continue
        if path.suffix == ".kts":
            line = f'maven("{MIRROR}")'
        else:
            line = f'maven {{ url "{MIRROR}" }}'
        updated = text.replace("mavenCentral()", line + "\n            mavenCentral()")
        if updated != text:
            path.write_text(updated, encoding="utf-8")
            changed.append(str(path.relative_to(ROOT)))
    print("Added Maven Central mirror before central in:", ", ".join(changed) or "no generated files needed patching")

if __name__ == "__main__":
    main()
