"""Packs the files the live site needs into release/three-frogs-<version>.zip.

    python tools/build-release.py

Upload the zip to public_html and extract it there. It's a list of what goes in,
not of what stays out: notes, tests, database files and the original pictures
stay home. db_config*.php is never packed, so the server keeps its own.
"""
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "Assets/Images"

pages = sorted(ROOT.glob("*.html"))
code = [f for folder in ("CSS", "JS") for f in (ROOT / "Assets" / folder).rglob("*") if f.is_file()]
php = [f for f in (ROOT / "Assets/PHP").glob("*.php") if not f.name.startswith("db_config")]
fonts = [f for f in (ROOT / "Assets/Fonts").iterdir() if f.is_file()]

# Pictures: these folders, and whatever else a page or script names
used = "\n".join(f.read_text(encoding="utf-8") for f in pages + [f for f in code if f.suffix in (".css", ".js")])
used = used.replace("%20", " ")
pictures = [f for folder in ("Covers", "Avatars", "favicon_io") for f in (IMAGES / folder).iterdir()]
pictures += [f for f in IMAGES.iterdir() if f.is_file() and f"Images/{f.name}" in used]

versions = set(re.findall(r'\?v=([0-9-]+)"', used))
if len(versions) != 1:
    sys.exit(f"The pages don't agree on a version: {sorted(versions)}. Run tools/bump-version.sh first.")

files = pages + [ROOT / name for name in (".htaccess", "robots.txt", "sitemap.xml")] + code + php + fonts + pictures
target = ROOT / "release" / f"three-frogs-{versions.pop()}.zip"
target.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as package:
    for file in files:
        package.write(file, file.relative_to(ROOT).as_posix())
print(f"{target.relative_to(ROOT).as_posix()}: {len(files)} files, {target.stat().st_size / 1e6:.1f} MB")
print("Before uploading, follow the Pending checklist in CLAUDE.md (database migrations first).")
