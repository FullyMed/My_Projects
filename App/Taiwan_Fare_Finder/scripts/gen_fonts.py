"""Cut the static Radio Canada weights the app ships from the variable font.

Flutter doesn't map FontWeight onto a variable font's wght axis: with only the
variable file bundled, every weight rendered as Regular. So pubspec.yaml lists
one static file per weight, and this script makes them.

Two changes to the original, both allowed by its license (assets/fonts/OFL.txt,
no reserved font name): the width is set to 90 so long labels fit a phone, and
an arrow is drawn in, because the font has no "→" and routes are written
"Taipei → Tainan".

Run from the project root (needs fontTools: `pip install fonttools`):

    python scripts/gen_fonts.py
"""
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SOURCE = "assets/fonts/RadioCanada-VariableFont_wdth,wght.ttf"
WIDTH = 90
WEIGHTS = {400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold"}
# Arrow stroke per weight, in font units (1000 per em), matched to the stems.
STROKE = {400: 78, 500: 94, 600: 112, 700: 130}


def arrow(stroke):
    """A right arrow, 860 wide, centred on the middle of the capitals."""
    pen = TTGlyphPen(None)
    mid, tip, head, half = 345, 800, 230, stroke / 2
    diag = stroke * 0.7071
    outline = [
        (60, mid - half), (tip - stroke * 1.2, mid - half),
        (tip - head - diag, mid - head), (tip - head, mid - head - diag),
        (tip + diag * 0.3, mid),
        (tip - head, mid + head + diag), (tip - head - diag, mid + head),
        (tip - stroke * 1.2, mid + half), (60, mid + half),
    ]
    pen.moveTo(outline[0])
    for point in outline[1:]:
        pen.lineTo(point)
    pen.closePath()
    return pen.glyph()


for weight, name in WEIGHTS.items():
    font = instancer.instantiateVariableFont(TTFont(SOURCE), {"wght": weight, "wdth": WIDTH})
    font["glyf"]["arrowright"] = arrow(STROKE[weight])
    font["hmtx"]["arrowright"] = (860, 60)
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[0x2192] = "arrowright"
    font["OS/2"].usWeightClass = weight
    for record in font["name"].names:
        if record.nameID in (2, 17):
            record.string = name
        elif record.nameID == 4:
            record.string = f"Radio Canada {name}"
        elif record.nameID == 6:
            record.string = f"RadioCanada-{name}"
    out = f"assets/fonts/RadioCanada-{name}.ttf"
    font.save(out)
    print(f"wrote {out}")
