# Remeshing Lab

A static geometry processing laboratory with synchronized 3D views, editable JavaScript functions and step-by-step isotropic remeshing. Implementation covers deliveries 1–4 of [the plan](IMPLEMENTATION_PLAN.md). Quad-dominant and dual contouring belong to later deliveries.

## Run

With Node.js 20 or newer:

```sh
npm start
```

Open http://127.0.0.1:4174. No package installation or build is required to run the application. Serve `app/` with any static HTTP server; opening `index.html` through `file://` is unsupported. Three.js 0.170.0 and CodeMirror 5.65.16 are included locally, so the application needs no CDN or backend. Imported meshes and edited code stay in the browser.

## Explore

1. Choose a model or import OBJ. The original retains polygon faces; the isotropic method operates on a triangulated copy.
2. Set target edge length, iterations, smoothing and feature protection. Target length is a fraction of the original bounding-box extent, in the original coordinate system.
3. Run remeshing. Both cameras remain linked; selections are independent. Use the Pick selector for faces, edges or vertices.
4. Move the evolution slider or play the stored states. Use Advanced to record individual operations on small meshes.
5. Color by face quality, valence, length, area or surface distance. Both histograms share the same scale. Inspect the comparison table and individual elements.
6. Edit Target length, Flip criterion or Tangential smoothing and press Apply & run or Ctrl+Enter. Run uses previously applied code, leaving drafts unapplied. Restore changes only the selected draft.
7. Export the currently displayed result as OBJ. Mesh details records the completed run's parameters and code.

## Checks

```sh
npm test
npm run check
```

Browser regression checks require development dependencies (`npm ci`) and an installed Chrome or a compatible Playwright Chromium. See [verification](docs/TECHNICAL.md#verification).

## References and credits

- Botsch & Kobbelt, [A Remeshing Approach to Multiresolution Modeling](https://cg.cs.tu-dortmund.de/publications/2004-remeshing.pdf), section 4. This app implements the remeshing component, with explicit surface reprojection and feature constraints; it does not implement the multiresolution application.
- The companion Barycentric weights demo by C. Andújar provided the interaction reference and the MIT-licensed polygon ear-clipping routine. Its source folder is not modified.
- Three.js and CodeMirror retain their MIT licenses under `app/vendor/`.
- The MakeHuman head retains its CC0 license and [credits](app/examples/CREDITS.md).

See [technical details and limits](docs/TECHNICAL.md), [editable functions](docs/EDITABLE_FUNCTIONS.md) and [the implementation plan](IMPLEMENTATION_PLAN.md).
