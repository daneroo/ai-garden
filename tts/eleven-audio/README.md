# Eleven Reader - Audio Book Production

This is the process to capture the audio for an epub book using ElevenReader
audio output capture

## TODO

- Automate the capture (Docker/Just/Gum)
  - Redirect the output to local directory

## Calibre Trim epub

**Working Dir**: `/Volumes/Space/Staging/ElevenReader-Trimmed-EPub`

- Open original epub in calibre (makes a copy)
- Edit in Calibre
  - Leave a title Page; make the title/author readable at the beginning
  - Remove unwanted "chapters"
  - Remove unreferenced images (report)
  - Remove endnotes at the end of each chapter, and note numbers in the text
    - Search & Replace, mode Regex, All text files, empty replacement
    - Patterns are from Broken China (Polity); check the markup of other books
    - Endnotes: `(?s)<section[^>]*class="notesSet".*?</section>`
    - Note numbers:
      `<sup><a [^>]*epub:type="noteref"[^>]*>[^<]*</a></sup>`
    - Then remove the dead "Notes" entries from the Table of Contents
  - Save and upload to Eleven Reader
  - Convention rename to _title_-Trimmed.epub

## Capture from Brave on the Mac (no Docker)

Records the sound of Brave only, never the screen. Needs macOS and `swiftc`.
First used 2027-01-01: _La Conscience_ (Hugo), voice Martin Dupont, 4m45s, no gaps.

- How it works: `brave-grab/grab.swift` uses Apple's ScreenCaptureKit with a
  filter on one app and `capturesAudio`, and writes a 48 kHz, 24-bit WAV
- It starts at the first sound and stops after 15 s of silence
- It is wrapped as a tiny app, so the recording permission covers only that app,
  not the terminal
- Everything Brave plays is recorded: pause other tabs, don't mute this one

```bash
./brave-grab/build.sh
./brave-grab/record.sh recording.wav
## 1. Turn on BraveGrab: System Settings > Privacy & Security >
##    Screen & System Audio Recording (the top list)
## 2. Wait for the "Glass" chime, then press play in ElevenReader (1.0x)

# Check: silences over 1 s, and dropouts (should only be the silence at the end)
ffmpeg -hide_banner -i recording.wav -af silencedetect=noise=-55dB:d=1 -f null - 2>&1 | grep silence_
ffmpeg -hide_banner -i recording.wav -af silencedetect=noise=-120dB:d=0.015 -f null - 2>&1 | grep silence_duration

# Trim the end (last silence_start + 1.5 s) and encode
ffmpeg -i recording.wav -t <end> -c:a libmp3lame -b:a 192k <title>.mp3
```

- Clean up: switch BraveGrab off in the same list, or remove it with `-`, and
  delete `brave-grab/BraveGrab.app`
- Not tried yet on a whole book:
  - pass a longer limit, e.g. `record.sh book.wav 15 36000`
  - a WAV file ends at 4 GB, about 4 h at this quality
  - keep the Mac awake: `caffeinate -i ./brave-grab/record.sh ...`

## Capture Eleven Reader audio (Docker)

**Working Dir**: `/Volumes/Space/Staging/ElevenReader-Captured-Audio`

- Upload the _X_-Trimmed.epub to ElevenReader (before any docker steps)
- Webtop is on host port 3010 (container port stays 3000), so prosodio
  bookplayer can keep running on 3000
  - check it is free: `lsof -nP -iTCP:3010 -sTCP:LISTEN`
  - bound on all interfaces on purpose (used remotely from the LAN); no password
- Record playback to .mp3 (see below)
  - Before starting capture: pick voice (Will), playback speed 1.0x (not 1.3x)
  - Hide the text display (playback more stable)
  - Two panes: top runs the capture, bottom does copy-out / progress checks
  - Reloading the outer (Mac) browser tab is safe: it is only a viewer;
    reloading Chromium inside the webtop interrupts playback
  - Webtop clock is UTC; started at 00:00 UTC it tracks recording position
  - Pace (Will, 1.0x): ~7.6 min/chapter; Sweet Silver Blues 58 ch = 6h48m
    (human narrator version was 5h20m)
- Restart a capture (wrong speed/voice): Ctrl-C loop, Ctrl-C capture, fix
  settings + rewind, restart capture (-y overwrites), play, then restart loop
  (loop before play alerts on the leading silence)
- Final Trim of mp3 (remove ending) - `open -a Audacity`
- or e.g.,
  `ffmpeg -ss 00:00:05.000 -to 13:52:02.000 -i original.mp3 -c copy trimmed.mp3`

```bash
## -v also removes the anonymous /config volume (login, browser profile, recording)
docker rm -fv audio_ripper 2>/dev/null
docker run -d \
  --name audio_ripper \
  --security-opt seccomp=unconfined \
  -p 3010:3000 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --shm-size="1gb" \
  linuxserver/webtop:ubuntu-xfce  

# Open Desktop (webtop)
open http://localhost:3010

# install packages
docker exec -it -u 0 audio_ripper bash -c "apt update && apt install -y ffmpeg lame pulseaudio-utils"

# PulseAudio socket moved in the Selkies-based webtop (2026-12-07):
##   was /defaults/native, now /config/.XDG/pulse/native
##   pactl without PULSE_SERVER fails: "Connection refused"
## If checks fail again, find the socket:
##   docker exec audio_ripper find / -type s -name native 2>/dev/null

# confirm audio devices
docker exec -u abc -e PULSE_SERVER=unix:/config/.XDG/pulse/native audio_ripper pactl list short sources
## Expected output - output monitor is the one we will use
## 1       output.monitor  module-null-sink.c      s16le 2ch 48000Hz       RUNNING

# Verify the PulseAudio Socket Path
docker exec -u abc -e PULSE_SERVER=unix:/config/.XDG/pulse/native audio_ripper pactl info | grep "Server String"
## Expected output - used with ENV VAR "PULSE_SERVER"
## Server String: unix:/config/.XDG/pulse/native

# Manual: Setup the audio playbacK
## - Open Web Browser (Chromium) - Browser in Browser
## - Auth to ElevenReader 
##   - Select Book - Position playback
##   - Mute the "Outer" Browser tab (optional)
open http://localhost:3010/

# Start the capture listener
## TODO: Use a timestamp in the filename?
## Keep this running until capture is complete
## Ctrl-C to exit
## Overwrites (-y): copy out book 1 before capturing book 2
docker exec -it -u abc -e PULSE_SERVER=unix:/config/.XDG/pulse/native audio_ripper ffmpeg -f pulse -i output.monitor -ac 2 -y /config/recording.mp3
## ...
## size=     100kB time=00:00:07.03 bitrate= 116.9kbits/s speed=1.09x

# Progress check (bottom pane, while recording) / final copy-out
# copy out the file
docker cp audio_ripper:/config/recording.mp3 .
# check duration
ffmpeg -i ./recording.mp3 2>&1 | grep Duration
# check volume at end (last 60s): ~-20 to -30 dB = playing, ~-91 dB = silence
## ffmpeg keeps recording silence if playback stalls; duration alone won't show it
ffmpeg -sseof -60 -i ./recording.mp3 -af volumedetect -f null - 2>&1 | grep -E "mean_volume|max_volume"
## Expected output (playing)
## mean_volume: -26.9 dB
## max_volume: -4.4 dB

# Silence-watch loop (bottom pane, start AFTER pressing play)
## Every 2 min: copy-out, duration, end volume; herdr notification + stop on silence
while true; do date +%H:%M; docker cp audio_ripper:/config/recording.mp3 . ; ffmpeg -i ./recording.mp3 2>&1 | grep Duration ; v=$(ffmpeg -sseof -60 -i ./recording.mp3 -af volumedetect -f null - 2>&1 | grep -oE "mean_volume: -?[0-9.]+" | grep -oE -- "-?[0-9.]+"); echo "mean_volume: $v dB"; if [ "${v%.*}" -lt -60 ]; then herdr notification show "Recording silent" --body "last 60s mean $v dB" --sound request; break; fi; sleep 120; done

# Book over: Ctrl-C capture (top), final copy-out (bottom), keep a raw copy
docker cp audio_ripper:/config/recording.mp3 . ; ffmpeg -i ./recording.mp3 2>&1 | grep Duration
cp -p recording.mp3 <title>-raw.mp3
## all three must match before trimming / removing the container
docker exec audio_ripper sha256sum /config/recording.mp3; shasum -a 256 recording.mp3 <title>-raw.mp3

# Find trim points: first silence_end (start), last silence_start (end)
## -copyts keeps END timestamps absolute (seconds into the file)
echo START; ffmpeg -t 120 -i <title>-raw.mp3 -af silencedetect=noise=-60dB:d=1 -f null - 2>&1 | grep -E "silence_(start|end)"; echo END; ffmpeg -sseof -300 -copyts -i <title>-raw.mp3 -af silencedetect=noise=-60dB:d=2 -f null - 2>&1 | grep -E "silence_(start|end)"
## Sweet Silver Blues: START silence_end 4.69, END silence_start 24510.07 (6:48:30.07)

# Trim (pad ~0.5s before, ~1s after), then listen to both ends vs the epub
ffmpeg -ss 00:00:04.200 -to 06:48:31.000 -i <title>-raw.mp3 -c copy <title>.mp3

# Listen to both ends
## ffplay has no -sseof: for the end, use -ss with (duration - 20s)
ffplay -nodisp -autoexit -t 15 <title>.mp3
ffplay -nodisp -autoexit -ss 06:48:06 <title>.mp3

# Durations
for f in *.mp3; do printf "%-30s " "$f"; ffprobe -v error -show_entries format=duration -sexagesimal -of default=nw=1:nk=1 "$f"; done
```

## Set Chapter Marks (Whisper+Audiobookshelf)

After encoding the M4B, transcribe that recording with Whisper to get the VTT.
Follow [Prosodio’s chapter recovery guide](https://github.com/daneroo/prosodio/blob/main/thoughts/research/chapter-mark-recovery.md)
to match the EPUB headings to the narration, update Audiobookshelf’s
`metadata.json`, and verify the embedded chapter marks.
