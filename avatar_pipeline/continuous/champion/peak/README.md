# Peak gym avatars

The gym, friend visits and 3D Lab use Peak automatically. The comparison controls remain development-only. From the project root run `npm run dev -- --host 127.0.0.1` and open `/?lab=continuous`. Start with Maximum, Gym lighting and Torso. Toggle Peak and Revised to compare the same build. Previous shows the earlier continuous sculpt. The Vascularity slider changes only the vessels. The studio never saves the settings.

## Art controls

- **Definition** grows smoothly from 36% local development. Fuller muscle bellies, relief in the anatomical grooves and short-range occlusion add separation. The texture follows the direction of the pectoral, deltoid, upper arm and quad fibres.
- **Vascularity** starts above 56% local development. Vessels have a broad displaced base and a finer normal gradient with a slight colour shift. Branches are strongest on the arms. Smaller branches extend across the legs and male chest. Front-facing reference masks fade towards the sides, so these details stay attached during rotation. The back relies on sculpt and shadow.
- The web renderer blends regional development from nearby muscle sliders at each vertex. The Blender masters have one **Development** key that drives both additional keys for a uniform build. Use Material Preview or rendered shading for the packed textures. Lighting and roughness differ between Cycles and the web renderer.

## Rebuild

Run these commands from the project root with Blender 5.2, the science Python environment with NumPy, SciPy and Pillow, and the project's installed Node dependencies. Override `BLENDER_BIN` or `SCIENCE_PYTHON` if needed.

```sh
avatar_pipeline/continuous/champion/peak/run.sh
node avatar_pipeline/continuous/champion/peak/proof.mjs
node avatar_pipeline/continuous/regression.mjs
```

The build reads the Revised masters and packs from `../finish`. With the original local art archive available, to regenerate those inputs separately, run `avatar_pipeline/continuous/champion/finish/run.sh transfer sculpt save review export check` first. Always rebuild the Peak maps after changing the reference mesh or vertex order.

1. `source.py` matches Blender points to glTF vertices and checks their positions.
2. `occlusion.py` estimates local occlusion from 104 directions.
3. `sculpt.py` and `fibres.py` produce the regional offsets, shadow weights and two slope maps per body in `maps/`. Each binary file begins with four little-endian uint32 values for version, vertex count, stride in floats and record count. The float32 records contain a vertex index, normal, definition and vein offsets, occlusion correction, UV, front mask and muscle weights in contract order.
4. `review.py` creates the two packed Blender files and Cycles contact sheets. `verify.py` checks triangle orientation and self-intersection at 62 configurations per body. Stages keep intermediate files in `/tmp`. After changing vessel paths, run `peak/run.sh sculpt review verify` from the champion directory if the source and occlusion caches still exist.
5. `proof.mjs` uses Chromium and a local Vite server on port 5196. It blocks external page requests, exercises the studio at 390 × 844 and renders the comparison sheets under the app's gym lights.

## Sheets in review

| Suffix | Left to right |
| --- | --- |
| -comparison | Revised, Peak at 100% |
| -detail | Revised, Peak, Peak rotated |
| -progression | 25%, 56%, 80%, 100%, 100% rear |
| Plain male or female filename | Cycles at 60%, maximum front, rotated and rear |

The maps and displacements target the reference pose. Physical device testing and memory profiling remain separate tasks.

## Adaptive training history

Open **Training history** in the comparison studio or in the 3D Lab Avatar panel. The simulation runs the gym scorer on synthetic sets. Volume is per exercise per week, distributed over the selected days. The recurring break preset skips three weeks in each thirteen-week block. The days off and comeback controls apply after that block. Switch back to **Manual** to restore the previous slider settings. No fixtures enter workout storage.

Size and condition are game attributes. They express training activity without estimating body fat or muscle tissue. Avatar-only movement rules supplement exercise tags. Direct contributions and inferred support are combined by maximum. Regional floors and anatomical links use only independently earned scores, so the support cannot compound. The hips require lower-body training. No changes to the exercise library or fatigue model are needed.

The engine groups each muscle's eligible sets by UTC day and Monday week. Eight sets in one day represent one reference week. Returns diminish with volume and frequency credit saturates at three distinct days. Chronic and recent curves contribute 60 and 40 potential points. A small lift bonus adds at most three points and the final stretch is compressed so high-frequency training can reach 100. Weak maintenance or breaks reduce readiness. Seven days off are free, thirty days off halve the last trained size, and a long break approaches 30% retention. Previous work speeds recovery independently of the size shown.

The gym averages the eleven upper and seven lower scores for badges. The three trunk controls affect the body independently. M2 adds a byte of condition per muscle after the size vector in the g2 token. The decoder accepts both earlier g2 lengths and compact v1 objects. Older installations with strict length checks need an update to display M2. Profiles send scores only, with no training log or break history.

Run from the app root with external page requests blocked by the browser scripts.

```sh
node avatar_pipeline/continuous/adaptive.mjs
node avatar_pipeline/continuous/regression.mjs
node avatar_pipeline/continuous/champion/peak/proof.mjs simulator
node avatar_pipeline/continuous/champion/peak/proof.mjs training
node avatar_pipeline/continuous/browser.mjs
node avatar_pipeline/continuous/browser.mjs --lab
```

Training sheets compare three months through five years. Rest sheets use 104 weeks, 16 sets per exercise and three days per week. The last column shows four weeks back after 90 days off. Routine sheets compare a balanced program, compounds alone, incomplete community tags, arms alone and upper body alone. To regenerate one sheet, append its name without the extension, for example `training female-routines`.
