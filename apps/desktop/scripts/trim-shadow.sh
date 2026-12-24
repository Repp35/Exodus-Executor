#!/usr/bin/env bash
set -euo pipefail
# Keep half the visible shadow on each side, never crop into the panel.
tool=convert
if command -v magick >/dev/null; then tool=magick; fi
read -r width height bounds < <("$tool" "$1" -alpha extract -threshold 5% -format '%w %h %@\n' info:)
[[ "$bounds" =~ ^([1-9][0-9]*)x([1-9][0-9]*)\+([0-9]+)\+([0-9]+)$ ]] || exit 1
w=${BASH_REMATCH[1]} h=${BASH_REMATCH[2]} x=${BASH_REMATCH[3]} y=${BASH_REMATCH[4]}
pad=$3
((width > 2 * pad && height > 2 * pad))
left=$(( (x + pad) / 2 ))
top=$(( (y + pad) / 2 ))
right=$(( (width - x - w + pad) / 2 ))
bottom=$(( (height - y - h + pad) / 2 ))
((left <= pad && top <= pad && right <= pad && bottom <= pad))
crop="$((width - left - right))x$((height - top - bottom))+$left+$top"
"$tool" "$1" -crop "$crop" +repage -define png:exclude-chunk=date,time "PNG32:$2"
