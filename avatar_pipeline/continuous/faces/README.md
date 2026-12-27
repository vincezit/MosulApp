# Gym face editor

Open Gym → Face. Style contains hair, eye colour, skin tone and expression. Shape and Features contain the 12 original controls and 28 extra ones.

## Mobile assets

The two files in `packs` hold four expressions, brow offsets and the skin shading masks. The files in `identities` hold only the additional sliders. Each body file contains sparse offsets for skin, brows and eyes. The renderer requests only the active body and hairstyle when a new slider has a nonzero value. Changes to the face reuse the posed body until muscle weights or surface settings change.

The packs are generated offline from MPFB targets using the vertex order in the Champion finish GLBs. Mesh topology or vertex-order changes require a fresh export. The Blender authoring workspace uses `portraits.sh` for expressions and `identities.sh` for sliders after the hm08 extraction. The app uses the exported binaries directly.

Keep the rows of `src/utils/avatar/faceControls.json` in order. Each control uses a positive and, where available, a negative MPFB target. Each shape stores a start vertex, count, quantization step, relative uint16 indices, and signed xyz byte offsets padded to a four-byte boundary.

## Saved faces

Two high bits in byte 1 of the public token hold the expression index. Existing tokens use neutral and keep their original bytes. Profiles with extra slider edits have a 30-byte suffix containing 0x46, a reserved byte and 28 slider percentages biased by 100. The decoder ignores former experimental face indices while retaining slider edits. Older clients that validate exact lengths may reject extended profiles.

## Verification

From the project directory, `node avatar_pipeline/continuous/faces/expressions.mjs` verifies geometry and profile round trips. `node avatar_pipeline/continuous/browser.mjs --portraits` runs the isolated UI test and writes screenshots under /tmp/portrait-*.png.
