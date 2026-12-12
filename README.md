# Sharpen Edges for Safelight

A [Safelight](https://github.com/anthonyreimche/SafeLight) extension that firms
up soft edges without halos. It works in CIE Lab, after the tone and colour
edits: each pass looks at a pixel's neighbours along four lines (across, down
and both diagonals), and where the pixel sits part-way up an edge it moves it
toward the value those neighbours point to. Flat areas and noise barely move;
edges that are already crisp are left nearly alone.

## Controls

- **Iterations** (1 to 4): how many times the sharpening runs. Each pass works
  on the result of the one before.
- **Amount** (0 to 100): how far each pass pulls a pixel toward its estimate.
  0 is off, and is where a photo starts, so an untouched photo costs nothing.
  A typed value outside the range is held to it, as is a typed iteration count.
- **Luminance only**: sharpens lightness alone. Off, it sharpens a and b (the
  two colour axes) as well, which also firms up colour edges.
- **Steady**: eases each of the edge tests in instead of switching it on or
  off. With it off, at a high amount over several iterations, a change far
  smaller than a level elsewhere in the edit can flip a single noisy pixel by
  a visible step, so nudging an earlier control makes pixels flicker. With it
  on, far fewer pixels flip, and by much less, though at a high amount over
  four iterations on a noisy area a few can still move by a few levels. The
  same amount sharpens a little less. It is stored with the edit, so a photo
  looks the same wherever it opens.

Preferences ▸ Extensions ▸ Sharpen Edges decides whether new sharpening
starts with Steady on: on a photo not yet sharpened, in a mask the panel has
just been added to, and after the photo panel's Reset. The exception is a
mask: a mask's own Reset in the Masking panel turns Steady off, whatever the
preference. It is off unless you turn it on; photos and masks already
sharpened keep their own setting.

The panel also works inside a mask, so the sharpening can be local.

## Languages

From 1.1.0, on Safelight 3.2.11 or newer, the panel and Preferences ▸ Sharpen
Edges follow Safelight's language: English, French, German, Simplified
Chinese and Traditional Chinese. The translations are in `locales/`, keyed by
the English text. Undo's step names stay in English, because they are saved
with the edit.

## Notes

- The sharpening hands on no change for lightness at L* 92 and up, or for the
  outer two rows and columns of the frame. A full-size export can still
  differ there by a level in one channel at a few pixels, from how the rest
  of the render reads and rounds the frame while the stage runs.
- A deep colour outside the gamut, such as a saturated blue whose red is
  below 0, can have a lightness below 0. It is sharpened as it is, like any
  other pixel, so the amount scales its change as well.
- The sharpening works on the pixels it is given. In Develop, at a render
  resolution below the photo's own size, the same amount looks stronger than
  in an export at full size. Judge it at 100%.
- Between iterations the Lab state is carried at near-float precision. The
  last draw hands on only what the sharpening changed, which is added to the
  pixel as the edit holds it, so a pixel the sharpening leaves alone gets
  nothing added. That holds where the image the passes read differs from the
  pixel itself, as it does under a lens profile's vignetting correction or at
  100% in Develop.
- A pass is one draw and the three channels share it, so the cost is the
  iterations times a 17-texel read per pixel, and one more read on the last
  draw.
- It runs in the display phase in linear Rec. 709, unclipped, ahead of any
  later sharpening or effects stage.

## Development

```
npm run check       # typecheck, build dist/, unit tests
npm run test:gpu    # the shaders on the real renderer (needs a SafeLight checkout)
npm run update-types
```

`test/reference/rtref.ts` is a float32 transcription of the original
algorithm; a fixture beside it holds the original program's output on a small
scene, and `rtref.test.ts` holds the transcription to it.
The GPU spec holds the shaders to the transcription. Source headers carry the
credits and the licence is GPL-3.0-or-later.
