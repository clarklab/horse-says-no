# HORSE SAYS NO 🐴🚫🌈

A very goofy three-cup monte game where a rainbow voxel horse says **no** to you.
Out loud. Constantly. In whatever voice your browser has lying around.

**No build step, no dependencies.** Open `index.html` and get refused.

## How to play

1. The horse shows you the ball and hides it under a cup.
2. The cups shuffle. The horse says no about it.
3. Pick a cup — click it, or press `1` `2` `3`.
4. The horse says no several more times, then reveals whether you were right.
5. Three hearts. Rounds get faster. Quick play, then a share card of your shame.

The horse may also **refuse your cup outright** and make you pick again, say no to
gravity, say no to physics, or simply eat the ball. That last one counts as a win,
which the horse resents.

Say no enough times and the horse starts to love you (that's a free heart).

## Technical bits

Everything renders into one 384×240 pixel buffer, scaled up with
`image-rendering: pixelated`. There is no WebGL and no canvas 2D drawing beyond a
single `putImageData` per frame.

| File | What's in it |
| --- | --- |
| `src/pix.js` | The pixel buffer: packed-color writes, sprites, panels, text |
| `src/font.js` | 5×7 pixel font, poked in by hand |
| `src/r3d.js` | Software 3D: z-buffered scanline rasterizer, near-plane clipping, perspective-correct UVs, fog, dithered stipple |
| `src/models.js` | Sky, checkerboard ground, cups, ball, and the horse (voxel boxes plus a screen-space kawaii face pinned to its head) |
| `src/logo.js` | The extruded wordmark and the horse-head badge |
| `src/audio.js` | Plinky discordant toy piano: inharmonic partials, hammer noise, sour detune, generated reverb, plus the SFX and a whinny |
| `src/voice.js` | The NOs. `speechSynthesis` with randomised pitch/rate, and a formant-ish synthesised "no" as fallback |
| `src/game.js` | State machine, shuffle, scoring, HUD |
| `src/share.js` | Draws the score card at 400×210 and scales it 3× to 1200×630 |

The horse gets a dark silhouette by drawing it twice: once puffed up and pushed
away from the camera in dark, once normally on top — an inverted-hull outline.

### Debug hooks

- `?state=pick` (or `intro`, `hide`, `shuffle`, `reveal`, `gameover`, …) jumps straight to a state
- `?score=3480&nos=61&round=5` seeds the numbers, handy with `state=gameover`
- `?sim=1` plays the game by itself, for smoke tests

### Sound notes

Audio starts on your first click or keypress, because browsers insist. `M` toggles
music; the two buttons under the screen toggle music and the horse's voice
independently. If your browser has no speech synthesis, the horse falls back to a
synthesised vowel that is arguably worse and definitely still a no.
