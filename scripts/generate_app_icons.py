#!/usr/bin/env python3
"""Generate the same custom calculator icon for web, Windows and Tauri."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
N = 1024

def font(size):
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "C:/Windows/Fonts/arial.ttf",
    ):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            pass
    return ImageFont.load_default()

def build():
    im = Image.new("RGBA", (N, N), (20, 24, 31, 255))
    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).rounded_rectangle((24, 24, 1000, 1000), radius=220, fill=255)
    im.putalpha(mask)

    shadow = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((205, 106, 819, 936), radius=105, fill=(0, 0, 0, 135))
    shadow = shadow.filter(ImageFilter.GaussianBlur(28))
    im = Image.alpha_composite(im, shadow)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((188, 82, 802, 912), radius=100, fill=(53, 59, 68, 255), outline=(117, 126, 139, 255), width=10)
    d.rounded_rectangle((207, 101, 783, 893), radius=82, outline=(25, 28, 34, 255), width=8)
    d.text((250, 142), "KHATARNAK", font=font(38), fill=(227, 233, 240, 255))
    d.rounded_rectangle((585, 147, 744, 188), radius=8, fill=(27, 21, 22, 255), outline=(13, 14, 17, 255), width=4)
    for x in range(596, 738, 26):
        d.line((x, 153, x, 182), fill=(93, 54, 48, 255), width=9)
    d.rounded_rectangle((246, 225, 744, 431), radius=26, fill=(14, 17, 20, 255), outline=(8, 10, 12, 255), width=7)
    d.rounded_rectangle((270, 249, 720, 406), radius=12, fill=(190, 204, 177, 255), outline=(112, 126, 104, 255), width=4)
    d.text((302, 274), "DEG", font=font(20), fill=(52, 65, 50, 255))
    d.text((316, 318), "123456", font=font(66), fill=(29, 43, 31, 255))
    labels = [["AC", "DEL", "%", "/"], ["7", "8", "9", "x"], ["4", "5", "6", "-"], ["1", "2", "3", "="]]
    for r, line in enumerate(labels):
        for c, label in enumerate(line):
            x, y = 252 + c * 124, 478 + r * 103
            fill = (31, 91, 145, 255) if label in ("/", "x", "-", "=") else ((164, 55, 48, 255) if label == "AC" else ((23, 26, 31, 255) if label == "DEL" else (224, 230, 236, 255)))
            d.rounded_rectangle((x, y + 9, x + 102, y + 89), radius=14, fill=(8, 10, 13, 190))
            d.rounded_rectangle((x, y, x + 102, y + 80), radius=14, fill=fill, outline=(255, 255, 255, 35), width=3)
            f = font(34)
            b = d.textbbox((0, 0), label, font=f)
            color = (250, 252, 255, 255) if label in ("AC", "DEL", "/", "x", "-", "=") else (27, 31, 37, 255)
            d.text((x + (102 - (b[2] - b[0])) / 2, y + (80 - (b[3] - b[1])) / 2 - 4), label, font=f, fill=color)
    d.rounded_rectangle((364, 858, 626, 872), radius=7, fill=(29, 35, 42, 255))
    im.putalpha(mask)
    return im

def main():
    icon = build()
    assets = ROOT / "assets"
    web = ROOT / "web" / "icons"
    tauri = ROOT / "src-tauri" / "icons"
    for folder in (assets, web, tauri):
        folder.mkdir(parents=True, exist_ok=True)
    icon.convert("RGB").save(assets / "icon.png", optimize=True)
    for size in (180, 192, 512):
        icon.resize((size, size), Image.Resampling.LANCZOS).save(web / f"icon-{size}.png", optimize=True)
    for size in (32, 128, 256):
        icon.resize((size, size), Image.Resampling.LANCZOS).save(tauri / f"{size}x{size}.png", optimize=True)
    icon.resize((256, 256), Image.Resampling.LANCZOS).save(
        tauri / "icon.ico", format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    )
    print("Generated custom calculator icons.")

if __name__ == "__main__":
    main()
