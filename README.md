# SCRYER

**A feedback visualizer for the browser.** It has two video channels, an analog-style feedback loop running on the GPU, modulation that follows the music, and a recorder whose clips you can feed back in as sources.

![SCRYER cycling through its five looks](docs/img/scryer.gif)

**Open it:** <https://saulofilho.github.io/scryer/>

No install and no build step. Serve the folder, open it, press **Mic**.

```bash
python3 -m http.server 8987
```

Then open <http://localhost:8987>. To open straight into a look, add `?look=` to the address, for example <http://localhost:8987/?look=moving-inward>.

---

## Looks

The **look…** menu in the top bar has five starting points. Each one came from studying a video pack in the [Sleepy Circuits](https://sleepycircuits.com) collection. SCRYER uses no footage from the packs: every look is built from SCRYER's own generators and settings, and you can take it anywhere from there.

| | |
|---|---|
| ![goopy](docs/img/look-goopy.jpg) | ![moving inward](docs/img/look-moving-inward.jpg) |
| **goopy** · `?look=goopy`<br>Melting contour bands in saturated red, green, blue and magenta. Studied from *Goopy Gradients* by particlesintowaves. | **moving inward** · `?look=moving-inward`<br>Mirrored shapes that shrink toward the centre, leaving stepped rainbow outlines. Studied from *Moving Inward* by Mystic Circuits. |
| ![red green blue](docs/img/look-red-green-blue.jpg) | ![de-synced](docs/img/look-de-synced.jpg) |
| **red green blue** · `?look=red-green-blue`<br>Thin neon chevrons with the red, green and blue channels pulled apart. Studied from *Red Green Blue* by Kid Kadian. | **de-synced** · `?look=de-synced`<br>Analog video losing its sync: jittering lines, a rolling picture, snow and dropouts. Studied from *De-Synced* by mute.fx. |
| ![organized noise](docs/img/look-organized-noise.jpg) | |
| **organized noise** · `?look=organized-noise`<br>1-bit noise fields: sparse specks, dense static, horizontal dashes. Studied from *Organized Noise* by particlesintowaves. | |

These stills were captured with no audio input. With music playing, the looks pulse: zoom, split, tear and desync are modulated by the bass and level.

---

## The interface

![The SCRYER interface](docs/img/interface.jpg)

- **Top bar:** audio input (mic, file or off, with a dot that glows with the level), the look menu, record (it turns into a timer while recording), a clean output window for a second screen, fullscreen, MIDI and Learn, four preset slots (a dot marks a filled one), random and clear.
- **Picture:** what the audience sees, framed by a small HUD that appears on hover and stays up while recording: the current look, frame rate and record time. Messages show briefly as a toast. You can drop a video, an image or an audio file straight onto it.
- **Deck:** the source for channels A and B, with a crossfader between them. The crossfader is a second handle on the A ↔ B parameter.
- **Analyzer:** a log-scale spectrum with the waveform over it, and one column per modulation source (bass, mid, high, level, both LFOs) with a falling peak cap. Each source has a colour, and that colour is used everywhere the source appears.
- **Clips:** each recording becomes a card with a moving thumbnail, its length, **→ A** / **→ B** to send it back into a channel, and **Save**.
- **Panel on the right:** one row per parameter:

  `name · fader · live value · mod source · mod amount`

  Faders fill from zero, so bipolar ones like Zoom or RGB split grow left or right from the middle. Picking a source turns the pill that source's colour and shows a small amount fader. A glowing tick on the main fader, and the number beside it, follow the modulated value live. Short choices (Blend, Mirror, LFO shapes) are segmented buttons, and the LFO shapes are drawn as little waveforms. Double-click any fader to reset it.

---

## How it works

```
 channel A ─┐   generators · webcam · video · image · recorded clip
            ├─ A↔B crossfade ─ luma key ─┐
 channel B ─┘                            │ inject
                                         ▼
      ┌─► last frame ─► zoom · steps · rotate · drift · warp · tear · smear
      │                 ─► rgb split · hue shift · bands · fade ─► blend
      │                                                              │
      └────────────── ping-pong half-float framebuffers ◄────────────┘
                                         │
                          desync ─► mirror / kaleidoscope
                                         │
                         screen · output window · recorder
```

Each frame takes four WebGL2 passes, each drawn as one fullscreen triangle:

1. **Channels.** A and B each render their source into a texture. Generators read the spectrum and waveform from a 512×2 texture that is refreshed every frame.
2. **Feedback.** The previous frame is resampled with zoom, rotation and displacement, faded, then blended with the A/B mix. It renders into half-float buffers, so long trails fade smoothly instead of banding.
3. **Present.** Optional desync damage and mirror or kaleidoscope folding, then the result goes to the screen.
4. **Record.** `canvas.captureStream()` feeds both the output window and the WebM recorder.

The audio bands are **auto-ranging**. Each band tracks a floor that drops at once and rises slowly, and a peak that jumps at once and falls slowly. So a quiet mic and a loud line input both use the full 0–1 range.

### Generators

| Name | What it draws |
|---|---|
| `rings` | Concentric rings, bent by the mids and brightened by the spectrum |
| `spectrum` | Radial spectrum bars mirrored around a ring that grows with the bass |
| `blob` | Domain-warped noise thresholded into a blob that swells with the bass |
| `grid` | A perspective grid scrolling toward the viewer |
| `goo` | Twice-warped noise painted as saturated RGB contour bands |
| `diamonds` | Mirrored diamonds shrinking inward with stepped outlines and a glossy core |
| `neon` | Thin V and X lines, with each colour channel running slightly late |
| `static` | 1-bit noise: sparse when quiet, dense when loud. **Scale** stretches it into dashes |
| `scope` | The waveform drawn as three glowing traces |

### Parameters

| Group | Parameter | What it does |
|---|---|---|
| Loop | Feedback | How long trails last (0 = none) |
| | Zoom | Positive pushes trails outward, negative pulls them in |
| | Rotate · Drift | Spin, and a slow wander of the whole loop |
| | Hue shift | Rotates the colour of the trails each frame |
| | Warp | Sine-wave displacement |
| | Smear | Moves the picture along its own brightness slope, which makes it look melted |
| | Bands | Redraws brightness as colour contours |
| | Tear | Slides random horizontal slices sideways |
| | RGB split | Red runs ahead, blue lags behind (negative flips the direction) |
| | Steps | Rows further from the middle zoom harder, so trails come out as stairs |
| Mix | Inject | How much of the A/B mix enters the loop each frame |
| | Luma key | Lets in only the parts of the source brighter than this, measured on the strongest channel |
| | A ↔ B | Crossfade between the two channels |
| | Blend | mix · add · lighten · difference |
| Output | Desync | Line jitter, block jumps, colour drain, snow and dropouts. Past 0.5 the picture also rolls |
| | Mirror | off · mirror x · mirror xy · kaleido 6 · kaleido 8 |
| Channels | Speed · Scale | Per-channel animation speed and size |
| LFOs | Rate · Shape | sine · tri · saw · square · random (sample and hold) |

Every value is computed as `base + amount × source × range` and clamped to the parameter's limits. The sources are **bass**, **mid**, **high**, **level**, **lfo1** and **lfo2**.

---

## Playing it

| Key | Action |
|---|---|
| `R` | Start or stop recording |
| `X` | Clear the loop |
| `F` | Fullscreen the picture |
| `O` | Open the output window (double-click it to go fullscreen on a projector) |
| `Z` | Random settings |
| `1`–`4` | Load a slot. `Shift` + `1`–`4` saves the current state into it |

**Re-sampling.** Record a few seconds, send the clip into a channel, and record again. Each pass runs the picture through the loop once more, as on the hardware video loopers that inspired this.

**MIDI.** Press **MIDI**, then **Learn**. Click a row, then turn a knob on your controller. The mapping is remembered in this browser, and the CC number appears in the row's corner.

**Sources.** In a channel menu, *webcam* asks for the camera and *load file…* takes a video or an image. Recorded clips and loaded files appear under *Library*.

### Browser support

SCRYER needs a browser with WebGL2, so any current Chrome, Edge, Firefox or Safari. The mic, webcam and MIDI only work on `localhost` or over HTTPS. Web MIDI works in Chrome and Edge, but Safari does not have it.

---

## Install it

SCRYER is an app: install it from the browser menu ("Install", or "Add to Home Screen" on a phone) and it opens in its own window, also without internet. `sw.js` lists the files it keeps; it is generated, and needs a rebuild when a file is added, renamed or removed.

## Files

| File | What it does |
|---|---|
| `index.html`, `style.css` | Interface |
| `output.html` | Clean output window, fed by `canvas.captureStream()` |
| `js/main.js` | WebGL2 passes, sources, UI, recorder, MIDI, slots, looks |
| `js/shaders.js` | All GLSL: generators, media fit, feedback, present |
| `js/audio.js` | Mic and file input, analyser, auto-ranging bands |
| `js/params.js` | Parameter table, LFOs, modulation matrix |
| `js/looks.js` | The five starting looks |
| `docs/img/` | The images in this README, all captured from SCRYER itself |

## Credits

SCRYER is a study inspired by the [Hypno 2](https://sleepycircuits.com/hypno-2-audio-visualizer-w-pi5) by Sleepy Circuits, a hardware audio visualizer and video re-sampler. It is not affiliated with Sleepy Circuits. The looks are named after the video packs they were studied from, and credit goes to those packs' artists: particlesintowaves, Mystic Circuits, Kid Kadian and mute.fx.
