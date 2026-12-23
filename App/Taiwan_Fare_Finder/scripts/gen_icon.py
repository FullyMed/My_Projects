"""Generates the Taiwan Fare Finder app icon from scratch with Pillow.

One-off design script — not part of the app build. Run with:
    python scripts/gen_icon.py
Produces assets/icons/app_icon.png (1024x1024), the source flutter_launcher_icons
uses to regenerate the Android/iOS/web icon sets.
"""

from PIL import Image, ImageDraw

SCALE = 2  # supersample for anti-aliased edges, then downsample
W = H = 1024 * SCALE

BLUE = (22, 65, 168)  # the sign field in lib/theme.dart, #1641A8
WHITE = (255, 255, 255)

img = Image.new("RGB", (W, H), BLUE)
draw = ImageDraw.Draw(img)

# The app's route line: an origin ring and a destination dot, joined by a solid
# line, printed on a white station sign. It rises to the right so it reads as a
# trip and not as a slider. Everything stays inside the middle 66%, because
# Android and maskable web icons crop to a circle.
cx, cy = W / 2, H / 2
half_w, half_h = 640, 400
draw.rounded_rectangle([cx - half_w, cy - half_h, cx + half_w, cy + half_h], radius=110, fill=WHITE)

stroke = 68
mark = 146  # outer radius of both ends
ax, ay = cx - 360, cy + 150
bx, by = cx + 360, cy - 150

draw.line([(ax, ay), (bx, by)], fill=BLUE, width=stroke)
draw.ellipse([ax - mark, ay - mark, ax + mark, ay + mark], fill=BLUE)
draw.ellipse([ax - mark + 68, ay - mark + 68, ax + mark - 68, ay + mark - 68], fill=WHITE)
draw.ellipse([bx - mark, by - mark, bx + mark, by + mark], fill=BLUE)

img = img.resize((1024, 1024), Image.LANCZOS)
img.save("assets/icons/app_icon.png")
print("Wrote assets/icons/app_icon.png", img.size, img.mode)
