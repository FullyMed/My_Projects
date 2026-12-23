#!/bin/bash
# Gives every CSS and JS link on every page a new ?v=, so returning visitors
# fetch the new files. Run it after changing any CSS or JS:
#   bash tools/bump-version.sh               today's date
#   bash tools/bump-version.sh 2026-12-24-2  a second change on the same day
set -e
cd "$(dirname "$0")/.."
VERSION=${1:-$(date +%F)}
[[ "$VERSION" =~ ^[0-9-]+$ ]] || { echo "Use digits and hyphens only, like 2026-12-24-2."; exit 1; }
sed -i -E "s/\?v=[0-9-]+\"/?v=$VERSION\"/g" ./*.html
echo "Every page now links to ?v=$VERSION"
