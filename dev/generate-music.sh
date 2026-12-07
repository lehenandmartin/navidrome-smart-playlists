#!/bin/sh
# Generate short, tagged silent audio files for testing smart playlist rules.
# Usage: generate-music.sh <output dir>
set -eu
OUT="${1:-./dev/music}"

# t <file> <artist> <album> <year> <track> <title> <genre> <bpm> <mood> [extra ffmpeg args...]
t() {
  file="$1"; artist="$2"; album="$3"; year="$4"; track="$5"; title="$6"; genre="$7"; bpm="$8"; mood="$9"
  shift 9
  [ -f "$file" ] && return 0
  mkdir -p "$(dirname "$file")"
  ffmpeg -loglevel error -nostdin -f lavfi -i "anullsrc=r=44100:cl=stereo" -t "$track" \
    -metadata artist="$artist" -metadata album_artist="$artist" -metadata album="$album" \
    -metadata date="$year" -metadata track="$track" -metadata title="$title" \
    -metadata genre="$genre" -metadata bpm="$bpm" -metadata mood="$mood" \
    "$@" "$file"
}
MP3="-c:a libmp3lame -b:a 64k"

A="Neon Harbor"; D="$OUT/$A/Night Signals (1986)"
t "$D/01.mp3" "$A" "Night Signals" 1986 1 "Night Signals" "Synthpop" 120 "Energetic" $MP3
t "$D/02.mp3" "$A" "Night Signals" 1986 2 "Velvet Static" "Synthpop" 98 "Melancholic" $MP3
t "$D/03.mp3" "$A" "Night Signals" 1986 3 "Harbor Lights (Live)" "Synthpop" 126 "Energetic" $MP3
t "$D/04.mp3" "$A" "Night Signals" 1986 4 "Slow Tide" "Ambient" 70 "Calm" $MP3
D="$OUT/$A/Afterglow (1994)"
t "$D/01.flac" "$A" "Afterglow" 1994 1 "Afterglow" "Rock" 140 "Energetic"
t "$D/02.flac" "$A" "Afterglow" 1994 2 "Paper Moon" "Rock" 85 "Romantic"
t "$D/03.flac" "$A" "Afterglow" 1994 3 "Remix of Nothing (Remix)" "Electronic" 128 "Happy"

A="Lena Marlow"; D="$OUT/$A/Quiet Rooms (2012)"
t "$D/01.flac" "$A" "Quiet Rooms" 2012 1 "Morning Tea" "Jazz" 72 "Calm"
t "$D/02.flac" "$A" "Quiet Rooms" 2012 2 "Blue Hour" "Jazz" 66 "Melancholic"
t "$D/03.flac" "$A" "Quiet Rooms" 2012 3 "Christmas in the Kitchen" "Jazz" 90 "Happy"
t "$D/04.flac" "$A" "Quiet Rooms" 2012 4 "Rain Study (Acoustic)" "Folk" 60 "Sad"

A="Kilowatt Kids"; D="$OUT/$A/Overdrive (2021)"
t "$D/01.mp3" "$A" "Overdrive" 2021 1 "Overdrive" "Metal" 180 "Aggressive" $MP3
t "$D/02.mp3" "$A" "Overdrive" 2021 2 "Party Machine" "Dance" 130 "Party" $MP3
t "$D/03.mp3" "$A" "Overdrive" 2021 3 "Workout Anthem" "Hip-Hop" 95 "Energetic" $MP3

# Album covers, so previews show real-looking artwork.
# cover <album dir> <color 1> <color 2>
cover() {
  [ -f "$1/cover.jpg" ] && return 0
  ffmpeg -loglevel error -nostdin -f lavfi -i "gradients=s=600x600:c0=$2:c1=$3:x0=0:y0=0:x1=600:y1=600:d=1" -frames:v 1 "$1/cover.jpg"
}
cover "$OUT/Neon Harbor/Night Signals (1986)" 0x1d2b53 0xe0607e
cover "$OUT/Neon Harbor/Afterglow (1994)" 0xf2a541 0x7a1f2b
cover "$OUT/Lena Marlow/Quiet Rooms (2012)" 0x2f4f4f 0xd9cbb0
cover "$OUT/Kilowatt Kids/Overdrive (2021)" 0x111111 0xc8f03c

echo "Test music ready in $OUT"
