# Remeshing Lab

A static geometry processing laboratory with synchronized 3D views, editable JavaScript functions and stored execution stages. Implementation covers deliveries 1–6 of [the plan](IMPLEMENTATION_PLAN.md): isotropic, incremental quad-dominant and uniform dual-contouring demos.

## Run

With Node.js 20 or newer:

```sh
npm start
```

Open http://127.0.0.1:4174. No package installation or build is required to run the application. Serve `app/` with any static HTTP server; opening `index.html` through `file://` is unsupported. Three.js 0.170.0 and CodeMirror 5.65.16 are included locally, so the application needs no CDN or backend. Imported meshes and edited code stay in the browser.

## Explore

1. Choose a model or import OBJ. The original retains polygon faces. Surface methods use a triangulated working copy; dual contouring requires a closed surface.
2. Choose the algorithm and its parameters. Surface target length is a fraction of the original bounding-box extent. Dual contouring uses octree depth, placement strategy, regularization and grid rotation. Switching algorithms preserves separate code drafts, applied code and parameter settings.
3. Run remeshing. Both cameras remain linked; selections are independent. Use the Pick selector for faces, edges or vertices.
4. Move the evolution slider or play the stored states. Use Advanced to record individual operations on small meshes.
5. Color by face quality, valence, length, area or surface distance. Both histograms share the same scale. The quad demo also shows cross-field error/confidence, direction crosses and candidate diagonals. Dual contouring shows cells, signs, Hermite samples/normals and dual vertices; Inspect cell exposes exact per-cell data.
6. Select a key function and press Apply & run or Ctrl+Enter after editing. Run uses previously applied code, leaving drafts unapplied. Restore changes only the selected draft. Functions differ by algorithm.
7. Export the currently displayed result as OBJ. Mesh details records the completed run's parameters and code.

## Checks

```sh
npm test
npm run check
```

Browser regression checks require development dependencies (`npm ci`) and an installed Chrome or a compatible Playwright Chromium. See [verification](docs/TECHNICAL.md#verification).

`npm run benchmark:new` exercises both added algorithms on the predefined models and writes measurements to ignored `artifacts/`.

## Teaching scope

The quad-dominant demo implements the incremental collinearity/snapping/distribution forces, local connectivity updates and real polygon extraction. It uses uniform initialization, tangent-plane coordinates and chain-average aggregation, and retains a conforming triangle/quad mesh instead of generating the paper's T-junction layouts. It does not reproduce the paper's near-all-quad percentages.

Dual contouring has uniformly sized active octree leaves and a single vertex per cell. QEF placement includes box constraints, rank-deficiency handling and an explicitly counted coarse-quad safety correction. It does not include adaptive extraction or OpenVDB. See [algorithm specifications and simplifications](docs/ALGORITHMS_5_6.md).

## References and credits

- Botsch & Kobbelt, [A Remeshing Approach to Multiresolution Modeling](https://cg.cs.tu-dortmund.de/publications/2004-remeshing.pdf), section 4. This app implements the remeshing component, with explicit surface reprojection and feature constraints; it does not implement the multiresolution application.
- Lai, Kobbelt & Hu, [An Incremental Approach to Feature Aligned Quad Dominant Remeshing](https://www.graphics.rwth-aachen.de/media/papers/spm08_011.pdf), SPM 2008.
- Ju, Losasso, Schaefer & Warren, [Dual Contouring of Hermite Data](https://www.cs.wustl.edu/~taoju/research/dualContour.pdf), SIGGRAPH 2002, uniform-grid component.
- The companion Barycentric weights demo by C. Andújar provided the interaction reference and the MIT-licensed polygon ear-clipping routine. Its source folder is not modified.
- Three.js and CodeMirror retain their MIT licenses under `app/vendor/`.
- The MakeHuman head retains its CC0 license and [credits](app/examples/CREDITS.md).

See [technical details and limits](docs/TECHNICAL.md), [editable functions](docs/EDITABLE_FUNCTIONS.md) and [the implementation plan](IMPLEMENTATION_PLAN.md).
