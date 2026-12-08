# SCRYER

A browser feedback visualizer: two video channels, an analog-style feedback loop on the GPU, audio-reactive modulation, and a recorder that feeds its own output back in.

No build step. Serve the folder and open it:

```bash
python3 -m http.server 8987 --directory scryer
```

## Signal path

```
channel A (generator | webcam | video | image | clip) ─┐
                                                          ├─ A↔B mix ─ luma key ─┐
channel B (same choices) ────────────────────────────────┘                       │
                                                                                   ▼
          ┌──────────── last frame ── zoom+steps / rotate / drift / warp / tear / smear ── rgb split / hue / bands ── blend ──┐
          └──────────────────────────────────── ping-pong half-float buffers ◄───────────────────────────────┘
                                                                                   │
                                                     desync ── mirror / kaleidoscope ── screen, output window, recorder
```

- **Generators:** rings, spectrum, blob, grid, goo, diamonds, neon, static, scope. They read the spectrum and waveform from a 512×2 texture.
- **Loop:** Feedback sets how long trails last. Smear moves the picture along its own brightness slope. Bands redraws brightness as colour contours. Tear slides horizontal slices. RGB split pulls red ahead and blue behind. Steps makes rows zoom by different amounts, so trails come out as stairs.
- **Output:** Desync imitates analog video losing its sync: lines jitter, the picture rolls, colour drains out, snow and dropouts appear.
- **Modulation:** every parameter is `base + amount × source × range`. The sources are bass, mid, high, level and two LFOs. Audio bands auto-range, so any input level uses the full 0..1.
- **Re-sampling:** Rec captures the output as WebM, with audio when an input is active. The clip lands in the library and can go into either channel.
- **MIDI:** press MIDI, then Learn. Click a row, then move a knob. The mappings are kept in localStorage.
- **Slots:** keys 1–4 load a slot, Shift+1–4 saves one.

## Looks

The look menu has starting points, each made after studying one Sleepy Circuits video pack. No footage from the packs is used: the looks are SCRYER's own generators and settings.

| Look | Studied from | What it borrows |
|---|---|---|
| goopy | Goopy Gradients — particlesintowaves | melting RGB/magenta contour bands |
| moving inward | Moving Inward — Mystic Circuits | mirrored shapes, stepped rainbow trails |
| red green blue | Red Green Blue — Kid Kadian | thin neon lines with R, G, B pulled apart |
| de-synced | De-Synced — mute.fx | analog sync loss, grey snow, rolling picture |
| organized noise | Organized Noise — particlesintowaves | 1-bit noise fields: specks, static, dashes |

## Files

| File | What it does |
|---|---|
| `index.html`, `style.css` | Interface |
| `output.html` | Clean output window, fed by `canvas.captureStream()` |
| `js/main.js` | WebGL2 passes, sources, UI, recorder, MIDI, slots |
| `js/shaders.js` | All GLSL: generators, media fit, feedback, present |
| `js/audio.js` | Mic and file input, analyser, auto-ranging bands |
| `js/params.js` | Parameter table, LFOs, modulation matrix |
| `js/looks.js` | The five starting looks |
