# Final art

Put a picture here and name it in `assets/manifest.json` (`"file": "cumulus-load-balancer.webp"`).
Vite copies this folder to the top of `dist/` unchanged, and the game loads
`art/<file>` relative to the page. Until an entry names a file, or if its file fails to
load, the game draws its placeholder in code.

What to make, at what size, with which anchor, frames and layers, is listed in
`docs/ASSET_LIST.md`, generated from the manifest (`npm run assets:list`).

## Adding a picture

1. Save it here, in `public/art/`, as WebP (PNG works too), with a lowercase name and
   hyphens: `start-key-art.webp`. Keep transparency where the entry needs it (logos,
   clouds, Cloudlings). Drawing at twice the listed size keeps it sharp on high-density
   screens; the game scales it to the listed size.
2. In `assets/manifest.json`, find the entry (`"ui.start-key-art"`) and change
   `"file": null` to `"file": "start-key-art.webp"`. Nothing else needs to change.
3. Run `npm run assets:list` to bring `docs/ASSET_LIST.md` up to date (a test checks it,
   and another checks the named file is here).
4. Check it: `npm run dev` and look; then `npm test` and `npm run lint` (run
   `npm run format` if Prettier complains).
5. Commit the picture, the manifest and the asset list together.

## The start screen

- `ui.start-key-art`: 16:9, covering the whole screen (1280 × 720; 2560 × 1440 for
  sharpness). The title, tagline and Start button sit on top, centred in about the
  middle third, so keep that area calm.
- `ui.title-logo`: 4:1 with a transparent background (640 × 160; 1280 × 320 for
  sharpness). It replaces the title's words on the start screen and, at half size, at the
  top of the level menu. The words stay in the page for screen readers.
