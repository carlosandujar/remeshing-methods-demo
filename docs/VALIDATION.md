# Verification record — deliveries 1–4

Date: 28 November 2026. Host: Windows, Node.js 24.11.0; browser checks use the installed Google Chrome through Playwright 1.56.1 with software WebGL rendering.

## Automated geometry checks

`npm test`: 17 passing tests covering:

- OBJ negative/slash indices, polygon preservation, concave triangulation and round-trip export.
- Oriented manifold topology of all procedural examples.
- Split/collapse Euler characteristic, half-edge twins and local diagonal flips.
- Atomic rejection of degenerate relocation and invalid tetrahedron collapse.
- Protected corner retention and split propagation of curve labels.
- Bow-tie vertex and inconsistent winding diagnostics.
- Equilateral triangle and square reference quality; concave quad classification.
- Mixed Voronoi area partition for acute, right and obtuse triangles.
- Closest-point queries and a known plane translation for two-way sampled fidelity.
- Immutable original input, all isotropic phases and improved quality on the irregular patch.
- All recorded states, including individual operations, preserving boundary curves.
- Valid and distinct ordinary/area-equalizing variants.
- Invalid custom return values, bounded exact history and parameter validation.

`npm run check`: syntax checks on first-party JavaScript plus demo configuration validation.

## Browser regression checks

`npm run test:browser`: eight checks:

1. Local asset loading without external requests, both WebGL canvases, full remeshing, cached analysis, shared quality histograms and replay.
2. Quad OBJ import with 4 vertices, 4 edges and 1 face; selection independent between viewers; box with 8 vertices, 12 edges and 6 polygon faces.
3. Invalid editable code preserves the last completed result; an infinite loop can be canceled and controls recover.
4. Changing the model supersedes an active calculation and resets its result/history.
5. CSP blocks a network request attempted from an editable callback.
6. Narrow viewport layout has no horizontal overflow and keeps both viewers and controls accessible.
7. Orbit, pan and zoom preserve camera synchronization: screenshots of equal-sized, overlay-free original/result canvases are byte-identical after manipulation.
8. During delayed OBJ loading, remeshing/apply controls stay disabled until the replacement model is installed, preventing a stale-model run.

Desktop and narrow screenshots are generated under ignored `artifacts/` and inspected visually. Test failures retain screenshots/traces under ignored `test-results/`.

## Model exercise

`npm run benchmark` runs three iterations with the default uniform target ratio 0.09 and area equalization enabled. It validates every phase snapshot and records raw measurements under ignored `artifacts/benchmark.json`.

| Model | Original faces | Result triangles | Mean triangle quality before | After | Sampled max distance / original extent |
| --- | ---: | ---: | ---: | ---: | ---: |
| Irregular patch | 162 | 298 | 0.799 | 0.949 | 0.475% |
| Irregular sphere | 528 | 882 | 0.737 | 0.968 | 1.039% |
| Torus | 672 | 618 | 0.826 | 0.946 | 1.542% |
| Cylinder | 102 polygons | 986 | — | 0.928 | 0.770% |
| Sharp box | 6 quads | 1,516 | — | 0.954 | Below numerical precision |
| Human head | 2,198 | 1,143 | 0.705 | 0.764 | 6.305% |

All six runs finish with valid, oriented manifold outputs and 16 phase snapshots, in addition to the initial original state kept by the UI. On this host, Node calculation plus per-phase topology validation took approximately 0.4–1.9 seconds per model. These timings exclude rendering, UI transfers and fidelity analysis, and are not a browser performance guarantee.

The head demonstrates the fidelity cost of the deliberately coarse shared target: reducing target length is necessary to retain smaller features. Surface reprojection constrains vertices, not all points in the interiors of new faces; new triangles may bridge curved or finely detailed regions. Distance metrics expose that tradeoff. No hard approximation-error bound, global self-intersection guarantee or arbitrary-input topology guarantee is claimed.

## Scope remaining

Deliveries 5 and 6 (quad-dominant and dual contouring) are not implemented or offered as working algorithms. Delivery 7's combined integration remains pending. The current application contains only the isotropic algorithm, with quads supported in input, visualization and quality analysis.

The reference Barycentric weights folder was only read. Application files, vendored assets, models, tests and documentation were created under the main remeshing project. No Git repository or remote was initialized, and nothing was published.
