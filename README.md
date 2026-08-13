# HORSE SAYS NO 🐴🚫🌈

A very goofy three-cup monte game where a rainbow voxel horse says **no** to you.
Out loud. Constantly. In whatever voice your browser has lying around.

Built for a phone: portrait, full-screen, one thumb. **No build step, no
dependencies.** Open `index.html` and get refused.

## How to play

Three rounds. That's the whole game — about a minute.

1. The horse shows you the ball and hides it under a cup.
2. The cups shuffle. The horse says no about it.
3. Tap the cup you think it's under (or press `1` `2` `3` — left, middle, right).
4. The horse says no several more times, then reveals whether you were right.
5. After round three you get a scorecard built for your run, ready to share.

All three cups are the same colour on purpose — otherwise you'd just follow the
colour instead of watching the shuffle. There's no timer that can lose the round
for you; the bar at the bottom is only a speed bonus draining away.

The horse also, at random: refuses your cup outright and makes you pick again,
says no to gravity, says no to physics, or eats the ball (which counts as a win,
and which the horse resents). It will never refuse the cup that's actually
hiding the ball — that would make the round unwinnable.

Hear enough NOs and the horse starts to love you. That's worth points.

## Technical bits

Everything renders into one pixel buffer, scaled up with
`image-rendering: pixelated`. There is no WebGL and no canvas 2D drawing beyond a
single `putImageData` per frame.

The buffer is 240 wide and its **height follows the phone's aspect ratio**
(336–528), so the game fills the screen without letterboxing. The scene is
anchored a fixed distance from the bottom edge, so a taller screen grows the sky
rather than the foreground, and the rainbow arch is sized off the horizon so it
always spans whatever sky there is.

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
Only the parts that sit against the sky get the extra pass.

**Slots vs. cups.** A cup's identity is what the ball is tied to; a slot is a
position on screen. The label under a cup is its *slot*, so the left cup is
always 1, and `pickCup()` takes a cup object so no caller can mix the two up.

### Debug hooks

- `?state=pick` (or `intro`, `hide`, `shuffle`, `reveal`, `gameover`, …) jumps straight to a state
- `?score=1279&nos=31&won=3&round=3` seeds the numbers, handy with `state=gameover`
- `?sim=1` plays the game by itself with random picks; `?sim=ball` always taps the
  cup holding the ball, which should always score

### Sound

Audio starts on your first tap, because browsers insist. There are no sound
toggles on screen — everyone wants the horse to talk. `M` mutes, for anyone
playing at a desk. If your browser has no speech synthesis, the horse falls back
to a synthesised vowel that is arguably worse and definitely still a no.
