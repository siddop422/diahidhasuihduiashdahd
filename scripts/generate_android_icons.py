#!/usr/bin/env python3
"""Generate legacy and adaptive Android launcher icons after 'cap add android'."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "android" / "app" / "src" / "main" / "res"
ICON = Image.open(ROOT / "assets" / "icon.png").convert("RGBA")

def main():
    RES.mkdir(parents=True, exist_ok=True)
    for bucket, size in [
        ("mipmap-mdpi", 48), ("mipmap-hdpi", 72), ("mipmap-xhdpi", 96),
        ("mipmap-xxhdpi", 144), ("mipmap-xxxhdpi", 192)
    ]:
        folder = RES / bucket
        folder.mkdir(parents=True, exist_ok=True)
        resized = ICON.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(folder / "ic_launcher.png", optimize=True)
        resized.save(folder / "ic_launcher_round.png", optimize=True)

    foreground = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    draw = ImageDraw.Draw(foreground)
    draw.rounded_rectangle((282, 150, 742, 874), radius=76, fill=(53, 59, 68, 255), outline=(117, 126, 139, 255), width=10)
    draw.rounded_rectangle((315, 260, 709, 425), radius=18, fill=(14, 17, 20, 255))
    draw.rounded_rectangle((335, 280, 689, 405), radius=9, fill=(190, 204, 177, 255))
    for x in (365, 420, 475, 530, 585, 640):
        draw.rounded_rectangle((x, 325, x + 26, 375), radius=5, fill=(29, 43, 31, 255))
    for row in range(4):
        for col in range(4):
            x, y = 330 + col * 88, 470 + row * 88
            color = (31, 91, 145, 255) if (row == 0 and col == 3) or (row == 3 and col == 3) else ((164, 55, 48, 255) if row == 0 and col == 0 else (224, 230, 236, 255))
            draw.rounded_rectangle((x, y, x + 67, y + 60), radius=11, fill=color)
    nodpi = RES / "drawable-nodpi"
    nodpi.mkdir(parents=True, exist_ok=True)
    foreground.save(nodpi / "ic_launcher_foreground.png", optimize=True)

    adaptive = RES / "mipmap-anydpi-v26"
    adaptive.mkdir(parents=True, exist_ok=True)
    adaptive_xml = """<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground"/>
</adaptive-icon>
"""
    (adaptive / "ic_launcher.xml").write_text(adaptive_xml, encoding="utf-8")
    (adaptive / "ic_launcher_round.xml").write_text(adaptive_xml, encoding="utf-8")
    values = RES / "values"
    values.mkdir(parents=True, exist_ok=True)
    (values / "ic_launcher_background.xml").write_text(
        '<resources>\n    <color name="ic_launcher_background">#17191D</color>\n</resources>\n',
        encoding="utf-8"
    )
    print("Installed Android launcher icons.")

if __name__ == "__main__":
    main()
