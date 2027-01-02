# Image credits

Every image in this folder is listed here with its source and license. A test (`src/theme/__tests__/imageBudget.test.ts`) fails if a file is missing from the table or too large.

| File | What it is | Source | License | Budget |
|---|---|---|---|---|
| `horizon-dusk.webp` | Out-of-focus dusk over water, 720 x 1600 | Drawn by `scripts/make-horizon.py` from color ramps and random noise. No photo and no AI image model was used. | Made for this project, no outside license | 60 KB |
| `grain.webp` | Seamless film grain with alpha, 128 x 128 | Drawn by `scripts/make-horizon.py` from random noise | Made for this project, no outside license | 12 KB |

The whole folder stays under 100 KB.

To render both again, from `mobile/`: `python -X utf8 scripts/make-horizon.py` (needs numpy and Pillow).
