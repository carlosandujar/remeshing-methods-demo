# Verification record — deliveries 5 and 6

Date: 29 November 2026. Host: Windows, Node.js 24.11.0; browser checks use installed Google Chrome through Playwright 1.56.1 with software WebGL.

## Numerical and structural verification

`npm test` passes 32 tests: the preceding 17 regressions and 15 new checks. New coverage includes:

- Coupled and rank-deficient symmetric linear systems.
- QEF corner recovery, planar rank deficiency and constrained out-of-box minimization.
- Deduplication of ray/triangle crossings at shared triangles.
- Fourfold frame ambiguity, explicit flat-region uncertainty and axial/circumferential directions on a cylinder.
- Incremental quad stages, immutable original input, actual four-index polygon faces, valid manifold incidence and reference-curve preservation.
- Invalid custom alignment displacements and invalid cell placements.
- Closed, consistently oriented dual output for box, sphere, cylinder and torus. Signed volume confirms outward orientation in these cases.
- Sharper box reconstruction with QEF than with centroid placement.
- Open-input rejection, exact stage metadata, rotated-grid placement bounds and independent configuration contracts.

`npm run check` parses 30 first-party JavaScript files and validates all three demo descriptors. Later tooling files may increase that count without changing the algorithm contracts.

## Browser verification

`npm run test:browser` passes all 12 tests in the final run: eight existing interaction regressions plus four new multi-demo checks:

1. Run the quad demo, inspect cross-field directions and candidate diagonals, display alignment/quality maps and replay stored preparation/extraction states.
2. Disable dual computation on open input; run a closed box, inspect Hermite/cell overlays and per-cell signs/samples, and disable export/quality analysis for reference-only stages.
3. Preserve independent drafts while switching algorithms, and cancel an infinite loop when switching away from its demo.
4. Select centroid/depth settings, then reject a nonfinite custom placement while retaining the preceding completed result.

The browser assertions wait for actual completion and cached analysis. Their 15-second assertion allowance accommodates the separate analysis Worker under software-rendering load; the calculation retains its independent 60-second limit. Screenshots are generated under ignored `artifacts/` and reviewed for polygon edges, overlays, labels and layout.

## Predefined-model exercise

`npm run benchmark:new` validates every emitted geometry state. Quad measurements use eight alignment iterations and a target ratio of 0.12. Dual measurements use depth 4 (16³ grid), constrained QEF, regularization 1e-5 and zero grid rotation.

| Algorithm | Model | Faces | Quads | Quad proportion | Sampled max distance / original extent |
| --- | --- | ---: | ---: | ---: | ---: |
| Incremental quad | Patch | 102 | 65 | 63.7% | 0.787% |
| Incremental quad | Cylinder | 291 | 247 | 84.9% | 1.507% |
| Incremental quad | Sphere | 305 | 189 | 62.0% | 1.767% |
| Incremental quad | Box | 497 | 333 | 67.0% | Below numerical precision |
| Uniform dual | Box | 910 | 910 | 100% | 0.000102% |
| Uniform dual | Sphere | 762 | 762 | 100% | 0.783% |
| Uniform dual | Cylinder | 606 | 606 | 100% | 0.000562% |
| Uniform dual | Torus | 436 | 436 | 100% | 2.241% |

The quad outputs are conforming mixtures of triangles and quads, not reproductions of the article's T-junction-heavy near-all-quad results. Low-confidence sphere/flat directions are shown explicitly. Closed reference models remain closed in these exercises; the patch retains an open boundary.

The dual sphere uses the documented polygon safeguard on eight vertices at this depth. Box, cylinder and torus require no damping in this exercise. The box has 904 rank-deficient QEFs out of 912 active leaves; their finite mass-point-centered solutions cover planar and edge regions naturally.

Timings are recorded in the generated JSON, not presented as universal performance estimates. Concurrent CPU tasks and software WebGL substantially affect browser latency. Distances are bounded deterministic sample sets, not exact Hausdorff bounds. Increasing depth can resolve some coarse features but does not guarantee arbitrary-input topology or intersection freedom.

## Scope and files

Only the main remeshing project was changed. The companion baricentric demo was not modified. No publication or repository commit was performed.

`.gitignore` already excludes `tmp/`, `artifacts/`, browser traces and installed dependencies; it was reviewed and needs no new exclusion for these deliveries. Descriptors, algorithms, editable examples, tests and documentation remain tracked source material.

See [algorithm specifications](ALGORITHMS_5_6.md) for implemented equations, reference-stage semantics, QEF safety corrections and the explicit teaching simplifications. Broader cross-platform/performance integration in delivery 7 remains a separate task.
