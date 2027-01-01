# blood-one

A [Blood](https://github.com/anomalyco/blood) workspace, for trying the language.

## Status

- Blood 0.0.30, pinned in `workspace.blood`. It is pre-alpha: releases break code.
- `apps/hello`: the generated starter app
- `films/qcic_ring.blood`: the QCIC logo in 3D, rendered with Bloodshot: a ring that
  turns and eases in and out of a slight eye shape. `--set alert=1` adds a ribbon
  drifting to rust, and a blink
- `films/qcic_story.blood`: QCIC explained in 77 seconds, seven scenes. Its words live in
  `films/qcic_story.md`: edit that and render again, no rebuild
- `films/metal_picker.blood`: grid of metal balls, used to pick the ring's color
- `web/`: the same ring and ten-second loop, live in the browser with three.js,
  on midnight blue `#0c1628` (the dark side of the "prosodio" theme on the
  Scrobblecast site). A metal ball in the pupil means something triggered

## TODO

- [ ] QCIC ring: letters woven through it, starfield, scrollwork
- [ ] QCIC icon: the wide-band ring at Earth's tilt (`half_width=0.15 edge=0.034
      view=23.44`) for 64 px and up. 32 px is a stretch: needs a flat version
- [x] QCIC, the journey (the explainer, second version), in Full HD
      (see [Explainer](#explainer))
- [ ] Put the journey on YouTube
- [ ] iMetrical / ted1k mark: flat SVG of the two waves and the dot, low-res too
- [ ] One shared theme for QCIC, Scrobblecast and prosodio. Agree on one short list
      of color names first, then move one site at a time
  - Dark: midnight `#0c1628`, the ring's blue, one warm metal accent
  - Light: undecided. Maybe the paper idea: one color, like ink on paper
- [ ] Folder compare tool (directory-digester) as terminal, Mac and web apps

## Usage

```bash
export PATH="$HOME/.blood/bin:$PATH"   # not in any shell profile

blood check
blood lint
blood test
blood run hello.main
```

Add an app (`apps/*` are all members):

```bash
blood new apps/foo
```

Render the ring (films must sit inside a Bloodshot checkout, so copy it in):

```bash
cd scratch/bloodshot
cp ../../films/qcic_ring.blood src/examples/flagship/
./scripts/bloodshot build qcic_ring
./target/qcic_ring --params
./target/qcic_ring --still target/ring.png --at f0 --set gloss=0.1 --set view=55
./scripts/bloodshot render qcic_ring target/eye.mp4 --size 640x360 --scale 1 --fps 24 --set poses=240
```

Bundle the browser loop into one page, then open it (three.js comes from a CDN):

```bash
cd web
bun build ./loop.html --compile --target=browser --external three --outfile ../scratch/web/loop.html
open ../scratch/web/loop.html
```

## Explore

```bash
blood guide list              # topics, then: blood guide <topic>
blood pkg search              # all packages, or: blood pkg search epub
blood map --sig 'std.text.*'  # function signatures
ls ~/.blood/default/share/skill/examples
```

## Setup

```bash
curl -fsSL https://blood-lang.org/install.sh -o install.sh   # read it first
sh install.sh --version 0.0.30
```

Bloodshot, in the git-ignored `scratch/`, with its own copy of Blood. `--no-oidn`
skips a denoiser that would install into `~/.local/opt`:

```bash
git clone https://github.com/anomalyco/bloodshot scratch/bloodshot
cd scratch/bloodshot
git checkout 1109fe730da28542df982c8d6bfe0d7a88018ce1
./scripts/bloodshot setup --no-oidn
```

## Uninstall

Everything Blood put outside this folder:

- `~/.blood`: compiler, standard library, guides, agent skill (222 MB)
- `~/.cache/blood`: build cache and downloaded packages (404 MB after the ring, grows)
- `~/.cache/bloodshot`: render cache
- `/tmp/blood-*` and `$TMPDIR/blood-*`: empty lock and work folders

```bash
rm -rf ~/.blood ~/.cache/blood ~/.cache/bloodshot
rm -rf /tmp/blood-* "${TMPDIR:-/tmp}"/blood-*
```

Then delete `blood-one/`.

## Explainer

There are two. `films/qcic_journey.md` and `.blood` are the current one, 2:32 long.
`films/qcic_story.md` and `.blood` are the first draft, 77 seconds. Each film reads its
words from its own script. Both render the same way: put the film's name in place of
`qcic_story` here.

```bash
cd scratch/bloodshot
cp ../../films/qcic_story.blood src/examples/flagship/
./scripts/bloodshot build qcic_story
./target/qcic_story --lint --no-audio
BLOODSHOT_SPP=16 ./target/qcic_story --render target/qcic-story.mp4 --size 960x540 --scale 1 --fps 24 --trace-detail 1
```

- The text is laid out on 960x540 points: use `--size 960x540 --scale 1`, or
  `--size 1920x1080 --scale 2`. Other sizes misplace it
- It runs on a Mac only: the draft uses the system's Avenir Next, Georgia and Menlo,
  the journey uses Menlo and `films/fonts/` (EB Garamond, SIL Open Font License)
- The letters Q, C and I are outlines from EB Garamond (SIL Open Font License)
- Full HD takes about 2 hours on a Mac mini M2 Pro. Render it in parts
  (`--from 40s --to 80s --no-audio`) and join them with ffmpeg

The journey's sound:

- Typewriter: `films/sounds/`, an Olivetti Lettera 22 (CC0)
- Voice: the `VOICE` constant picks one from `films/voice/`: `martin-dupont`
  (ElevenReader, in the film), `tragedien` or `conteur` (Qwen3-TTS)
- `voice/align.ts` times each word of a known text in a recording, with `whisper-cli`
  and its `ggml-small.bin` model. It writes the film's word times and VTT files
- The whole poem, as a book with its recording and VTTs, is in `assets/`

```bash
bun voice/align.ts <recording> <text.txt> <model dir> films/voice/<name>
```

- Not in it yet: checksums of archives, the "unverifiable" gray state

Rules from QCIC's own glossary:

- The alarm color appears only for a live problem, never on a healthy page
- Copies converge or diverge: no vote on which one is right
- When the network is down the answer is "unverifiable", drawn gray, not broken

### Picking this up

For whoever continues, person or AI:

- Read Blood's own skill first: `~/.blood/default/share/skill/`. The language is new
- `films/` is the source. `scratch/` is git-ignored: copy the film in, then build
- Before a commit: `blood check`, `blood lint` and the film's `--lint`, all clean
- Look at one moment: `--still out.png --at 72s` (times need a unit).
  Try a setting without a rebuild: `--set letters=0.8`
- Render only one part: `--from 69s --to 77s`
- One render at a time: they share the GPU. The whole draft takes over ten minutes
- An opaque material with emission turns flat: brighten its color instead
- Ending, decided: the letters stand in front of the ring at size 0.9, crumble, and
  only the eye is left, with Hugo's line in French. No translation there, on purpose
