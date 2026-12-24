#!/usr/bin/env bash
set -euo pipefail
# Ignore near-invisible shadow tails when measuring, then crop the untouched RGBA pixels.
tool=convert
if command -v magick >/dev/null; then tool=magick; fi
bounds=$("$tool" "$1" -alpha extract -threshold 5% -format '%@' info:)
[[ "$bounds" =~ ^[1-9][0-9]*x[1-9][0-9]*\+[0-9]+\+[0-9]+$ ]] || exit 1
"$tool" "$1" -crop "$bounds" +repage -define png:exclude-chunk=date,time "PNG32:$2"
