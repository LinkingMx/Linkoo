#!/bin/sh
# Regenerate Linkoo mascot avatar frames (public/mascot/<name>@1x|@2x.webp).
# Usage: linkoo-mascot.sh [sheet.png]            3x2 grid sheet (default source below)
#        linkoo-mascot.sh --single <png> <name>  standalone portrait, same crop
# After generating, make the background transparent: uv run -q --with pillow --with numpy --with scipy python scripts/linkoo-mascot-key.py public/mascot/*.webp
# Grid order: neutral happy thinking / surprised sleepy love.
# Crop box (relative to a cell of W x H = sheet/3 x sheet/2, 843x848 reference):
#   square side 720*H/848, left 60*W/843, top 50*H/848.
set -eu
DEFAULT="/Users/armingkings/ClaudeCodeDirectories/Websites/Linking Mobbin Hex/mascota-3d/expresiones-violeta.png"
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/mascot"
Q="${MASCOT_Q:-80}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

# Per-frame alignment offsets (px, at 843x848 cell scale), measured on the dark visor
# bbox (gray<45) per cell: dx = center X - 421, dy = top Y - 114; then verified on
# output scanlines (visor edges at y=85/95 of 256px frames agree within 2px).
# Re-measure if the source sheet changes.
off() { case "$1" in
  neutral) echo '0 0';; happy) echo '6 4';; thinking) echo '9 -1';;
  surprised) echo '2 5';; sleepy) echo '6 8';; love) echo '12 6';; *) echo '0 0';; esac; }

# frame <png> <name> <cellX> <cellY> <cellW> <cellH>
frame() {
  src=$1; name=$2; cx=$3; cy=$4; cw=$5; ch=$6
  set -- $(off "$name"); cx=$((cx + $1)); cy=$((cy + $2))
  side=$((720 * ch / 848)); x=$((cx + 60 * cw / 843)); y=$((cy + 50 * ch / 848))
  sips -c "$side" "$side" --cropOffset "$y" "$x" "$src" --out "$TMP/$name.png" >/dev/null
  for s in 1 2; do
    px=$((128 * s))
    sips -z "$px" "$px" "$TMP/$name.png" --out "$TMP/$name$s.png" >/dev/null
    cwebp -quiet -q "$Q" -m 6 "$TMP/$name$s.png" -o "$OUT/$name@${s}x.webp"
  done
}
dim() { sips -g "$1" "$2" | awk -v k="$1" '$1==k":"{print $2}'; }

if [ "${1:-}" = "--single" ]; then
  [ $# -eq 3 ] || { echo "usage: $0 --single <png> <name>" >&2; exit 1; }
  w=$(dim pixelWidth "$2"); h=$(dim pixelHeight "$2")
  frame "$2" "$3" 0 0 "$w" "$h"
else
  SRC="${1:-$DEFAULT}"
  W=$(dim pixelWidth "$SRC"); H=$(dim pixelHeight "$SRC")
  cw=$((W / 3)); ch=$((H / 2)); i=0
  for name in neutral happy thinking surprised sleepy love; do
    frame "$SRC" "$name" $((i % 3 * cw)) $((i / 3 * ch)) "$cw" "$ch"
    i=$((i + 1))
  done
fi
ls -l "$OUT"
