#!/bin/sh
# Animated Linkoo mascot WebPs -> public/mascot/anim/<mood>@1x|@2x.webp (infinite loop, 12 fps).
# Usage: linkoo-mascot-anim.sh procedural [sheet.png]
#          Free animations from the static sheet frames: idle thinking working waiting done error offline.
#          --from <anim>=<png>@<side>,<x>,<y>  (repeatable; anim = working|waiting|error) uses a still as source:
#          pad 60px with #E4DCDC, crop a side x side box at (x,y) in unpadded coords, scale to 512.
#        linkoo-mascot-anim.sh video <clip.mp4> <mood> [--crop WxH+X+Y] [--start S] [--dur D] [--pingpong]
#          Turns a generated clip into a loop (crop -> square scale -> 256/128px).
# After generating, make the background transparent: uv run -q --with pillow --with numpy --with scipy python scripts/linkoo-mascot-key.py public/mascot/anim/*.webp
# Env: ANIM_Q (lossy quality, default 70); ANIM_KEEP=<dir> keeps the source PNG frames for inspection. Targets: <=150 KB @2x, <=60 KB @1x; if over, one retry
#      with lower quality and 8 fps.
# Crop conventions match linkoo-mascot.sh (cell 843x848: side 720, left 60, top 50, per-frame offsets).
set -eu
DEFAULT="/Users/armingkings/ClaudeCodeDirectories/Websites/Linking Mobbin Hex/mascota-3d/expresiones-violeta.png"
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/mascot/anim"
Q="${ANIM_Q:-70}"; FPS=12; S=512; MAX2=153600; MAX1=61440
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

die() { echo "$*" >&2; exit 1; }
size() { wc -c < "$1" | tr -d ' '; }
dim() { sips -g "$1" "$2" | awk -v k="$1" '$1==k":"{print $2}'; }

off() { case "$1" in
  neutral) echo '0 0';; happy) echo '6 4';; thinking) echo '9 -1';;
  surprised) echo '2 5';; sleepy) echo '6 8';; love) echo '12 6';; *) echo '0 0';; esac; }
idx() { case "$1" in neutral) echo 0;; happy) echo 1;; thinking) echo 2;; surprised) echo 3;; sleepy) echo 4;; love) echo 5;; esac; }

# base <sheet> <name> -> $TMP/base-<name>.png (512 square, full-res crop)
base() {
  src=$1; name=$2; W=$(dim pixelWidth "$src"); H=$(dim pixelHeight "$src")
  cw=$((W / 3)); ch=$((H / 2)); i=$(idx "$name")
  set -- $(off "$name")
  cx=$((i % 3 * cw + $1)); cy=$((i / 3 * ch + $2))
  side=$((720 * ch / 848)); x=$((cx + 60 * cw / 843)); y=$((cy + 50 * ch / 848))
  sips -c "$side" "$side" --cropOffset "$y" "$x" "$src" --out "$TMP/c-$name.png" >/dev/null
  sips -z "$S" "$S" "$TMP/c-$name.png" --out "$TMP/base-$name.png" >/dev/null
}

# render <name> <outdir> <dur> <pad> <sx> <sy> <angle_rad> <dx> <dy>
# Expressions use t (seconds); dx/dy are in 256px-frame pixels. Subject is scaled by pad first
# and anchored at bottom centre, so moves/rotation never expose the edges.
render() {
  name=$1; od=$2; dur=$3; pad=$4; sx=$5; sy=$6; ang=$7; dx=$8; dy=$9
  mkdir -p "$od"; n=$(awk -v d="$dur" -v f="$FPS" 'BEGIN{printf "%d", d*f+0.5}')
  C=$((S * 3))
  ffmpeg -v error -y -framerate "$FPS" -loop 1 -i "$TMP/base-$name.png" -framerate "$FPS" -loop 1 -i "$TMP/base-$name.png" -frames:v "$n" -filter_complex "
[0]scale=$C:$C,boxblur=40[bg];
[1]scale=w='$S*$pad*($sx)':h='$S*$pad*($sy)':eval=frame:flags=bicubic[l];
[bg][l]overlay=x='$S*1.5-w/2+2*($dx)':y='$S*1.5-h+2*($dy)':eval=frame,
rotate=a='$ang':ow=$C:oh=$C:c=black,
crop=$S:$S:$S:'$S*1.5-$S*(1+($pad-1)/2)',format=rgb24" "$od/f%03d.png"
}

# encode <framesdir> <mood> [fps]  -> both sizes, retry once if over budget
encode() {
  fd=$1; mood=$2; q=$Q; fps=$FPS
  if [ -n "${ANIM_KEEP:-}" ]; then mkdir -p "$ANIM_KEEP/$mood"; cp "$fd"/f*.png "$ANIM_KEEP/$mood/"; fi
  for pass in 1 2; do
    d=$((1000 / fps)); ok=1
    for s in 1 2; do
      px=$((128 * s)); sd="$TMP/s$s"; rm -rf "$sd"; mkdir -p "$sd"
      for f in "$fd"/f*.png; do
        sips -z "$px" "$px" "$f" --out "$sd/$(basename "$f")" >/dev/null
      done
      img2webp -loop 0 -lossy -q "$q" -m 6 -d "$d" "$sd"/f*.png -o "$OUT/$mood@${s}x.webp" >/dev/null
      sz=$(size "$OUT/$mood@${s}x.webp"); max=$MAX2; [ "$s" = 1 ] && max=$MAX1
      [ "$sz" -le "$max" ] || ok=0
    done
    [ "$ok" = 1 ] && break
    [ "$pass" = 1 ] || break
    q=$((q - 20)); fps=8
    # drop to 8 fps by sampling frames
    if [ "$mode" = video ]; then re_extract 8; fd="$TMP/v"; else
      k=0; rm -rf "$TMP/thin"; mkdir -p "$TMP/thin"; i=0
      for f in "$fd"/f*.png; do
        if [ $((i * 8 / 12)) -ge "$k" ]; then k=$((k + 1)); cp "$f" "$TMP/thin/f$(printf %03d $k).png"; fi
        i=$((i + 1))
      done; fd="$TMP/thin"
    fi
  done
  echo "$mood: @2x $(size "$OUT/$mood@2x.webp") B, @1x $(size "$OUT/$mood@1x.webp") B (q$q, ${fps}fps)"
}

# custom <key> <png>@<side>,<x>,<y> -> $TMP/base-<key>.png
custom() {
  key=$1; png=${2%@*}; box=${2#*@}; side=${box%%,*}; r=${box#*,}; bx=${r%%,*}; by=${r#*,}
  [ -f "$png" ] || die "no such file: $png"
  ffmpeg -v error -y -i "$png" -vf "pad=iw+120:ih+120:60:60:color=0xE4DCDC,crop=$side:$side:$((bx + 60)):$((by + 60)),scale=$S:$S:flags=lanczos" "$TMP/base-$key.png"
  HAVE="$HAVE $key"
}
# pick <key> <default-mood>: custom source if given, else the sheet frame
pick() { case "$HAVE" in *" $1"*) echo "$1";; *) echo "$2";; esac; }
HAVE=""
PI=3.14159265
procedural() {
  SRC=$DEFAULT
  while [ $# -gt 0 ]; do case "$1" in
    --from) custom "${2%%=*}" "${2#*=}"; shift 2;;
    *) SRC=$1; shift;; esac; done
  for n in neutral thinking surprised happy sleepy; do base "$SRC" "$n"; done
  mode=procedural
  # idle: breathing + blink (sleepy frames swapped in at ~2.2 s, 2 frames)
  B="1+0.009*(1-cos(2*$PI*t/3))"
  render neutral "$TMP/idle" 3 1.03 "$B" "$B" 0 0 0
  render sleepy "$TMP/idle-b" 3 1.03 "$B" "$B" 0 0 0
  for k in 026 027; do cp "$TMP/idle-b/f$k.png" "$TMP/idle/f$k.png"; done
  encode "$TMP/idle" idle
  render thinking "$TMP/thinking" 2 1.03 1 1 "1.5*$PI/180*sin(2*$PI*t/2)" 0 0
  encode "$TMP/thinking" thinking
  render "$(pick working neutral)" "$TMP/working" 1.2 1.03 1 1 0 0 "3*(1-cos(2*$PI*t/0.6))/2"
  encode "$TMP/working" working
  render "$(pick waiting surprised)" "$TMP/waiting" 1.6 1.06 1 1 0 0 "-6*sin($PI*min(t\,0.6)/0.6)"
  encode "$TMP/waiting" waiting
  P="min(t\,0.8)/0.8"
  render happy "$TMP/done" 1.2 1.08 "1+0.03*sin(2*$PI*$P)" "1-0.04*sin(2*$PI*$P)" 0 0 "-5*sin($PI*$P)"
  encode "$TMP/done" done
  render "$(pick error sleepy)" "$TMP/error" 2 1.03 1 1 0 "3*sin(2*$PI*3.5*t)*max(0\,1-t/0.8)" 0
  encode "$TMP/error" error
  render sleepy "$TMP/offline" 3 1.03 1 1 "1*$PI/180*sin(2*$PI*t/3)" 0 0
  encode "$TMP/offline" offline
}

# video <clip> <mood> [opts]
VCLIP=""; VSTART=""; VDUR=""; VCROP=""; VPP=0
re_extract() {
  f=$1; rm -rf "$TMP/v"; mkdir -p "$TMP/v"
  vf="fps=$f,scale=$S:$S:flags=lanczos"
  [ -z "$VCROP" ] || vf="crop=$(echo "$VCROP" | sed 's/^\([0-9]*\)x\([0-9]*\)+\([0-9]*\)+\([0-9]*\)$/\1:\2:\3:\4/'),$vf"
  [ "$VPP" = 0 ] || vf="$vf,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0"
  set -- -v error -y
  [ -z "$VSTART" ] || set -- "$@" -ss "$VSTART"
  [ -z "$VDUR" ] || set -- "$@" -t "$VDUR"
  ffmpeg "$@" -i "$VCLIP" -an -vf "$vf" "$TMP/v/f%03d.png"
}
video() {
  [ $# -ge 2 ] || die "usage: $0 video <clip.mp4> <mood> [--crop WxH+X+Y] [--start S] [--dur D] [--pingpong]"
  VCLIP=$1; mood=$2; shift 2
  while [ $# -gt 0 ]; do case "$1" in
    --crop) VCROP=$2; shift 2;; --start) VSTART=$2; shift 2;; --dur) VDUR=$2; shift 2;;
    --pingpong) VPP=1; shift;; *) die "unknown option $1";; esac; done
  [ -f "$VCLIP" ] || die "no such file: $VCLIP"
  mode=video; re_extract "$FPS"; encode "$TMP/v" "$mood"
}

case "${1:-}" in
  procedural) shift; procedural "$@";;
  video) shift; video "$@";;
  *) die "usage: $0 procedural [sheet.png] | video <clip.mp4> <mood> [--crop WxH+X+Y] [--start S] [--dur D] [--pingpong]";;
esac
