# Phase 7: integration, performance and release verification

Date: 29 November 2026. Tested on Windows with Node.js 24.11.0 and Google Chrome 158.0.8127.38. Browser checks use SwiftShader software WebGL at 1440×1000, DPR 1; mobile layout is also checked at 390×844.

## UI and behavior

- Header: “Designed by C. Andujar”; the preceding brand icon and viewport numbering are removed.
- Redundant labels about linked cameras, independent selection and shared coordinates are removed. Method guides, status labels and code help focus on remeshing rather than Workers, caches or memory policies.
- Controls, parameters, diagnostic toggles and measurement definitions have focus/hover tooltips. Tooltips support Escape and stay within the viewport.
- Front diagnostic points remain visible, while rear points are hidden by both opaque and translucent surfaces. A framebuffer-pixel regression verifies both cases.
- Unequal viewport widths retain matching camera poses; narrow screens preserve author credit and avoid horizontal overflow.
- Idle cameras stop causing repeated draws. Repeated model replacement releases old resources; renderer geometry counts remain stable across three cycles of three models.
- Failed quality analysis terminates its Worker and recovers on a subsequent model. Calculation cancellation, code errors, algorithm switching and pending model loading retain their preceding behavior.
- Cached analyses now have an independent 8 MiB LRU budget. Cache eviction cannot delete geometry steps, and snapshot eviction releases associated analyses.

## Automated checks

The numerical suite passes all 34 tests, including bounded metric caching and eviction. The browser suite passes all 18 tests, covering the preceding interaction checks, student-facing UI, occlusion, resources, analysis recovery and the packaged site.

`npm run check` parses first-party JavaScript and validates all three descriptors. `git diff --check` checks patch whitespace. Screenshot review covers desktop, method diagnostics and mobile layout.

The distribution test regenerates `dist/`, checks every asset against its SHA-256 manifest, serves below `/teaching/remeshing/`, runs all three algorithms and parses an exported OBJ to confirm genuine quad faces. It also checks required license notices. No publication is performed.

## Geometry/parameter matrix

`npm run verify:matrix` verifies 17 cases. Every emitted mesh passes manifold, orientation and degeneracy diagnostics, and the original input remains unchanged. Sixteen cases produce valid outputs; the deliberately unresolved thin shell reports the expected resolution diagnostic.

| Method | Cases |
| --- | --- |
| Isotropic | Irregular patch; dense sphere; anatomical head; patch with a hole; disconnected closed components; sliver triangles |
| Quad-dominant | Irregular patch; dense cylinder; sphere; sliver triangles; sharp box |
| Dual contouring | Coarse sphere; rotated sphere at depth 5; torus; disconnected components; scaled/translated box; unresolved thin shell |

Selected measurements:

| Case | Output faces | Sampled max distance / original extent |
| --- | ---: | ---: |
| Head, isotropic target 0.06, two iterations | 2,050 | 2.338% |
| Patch with a hole, isotropic | 171 | 0.717% |
| Dense cylinder, quad-dominant, six iterations | 345 | 1.292% |
| Sliver triangles, quad-dominant | 57 | Below numerical precision |
| Sphere, dual depth 3 | 202 | 3.070% |
| Rotated sphere, dual depth 5 | 3,030 | 0.287% |
| Disconnected components, dual depth 4 | 220 | 0.000153% |

These are sampled estimates, not exact Hausdorff bounds. The thin-shell case illustrates a sampling failure below the grid scale. A closed input alone is not a guarantee that all features or topology will survive any chosen resolution.

## Browser timing and retained resources

`npm run profile:browser` measures the actual UI path on a fresh local server. A 74,706-byte head OBJ takes 42.5 ms to read and parse in this sample. Per-method measurements use default method parameters; the isotropic sphere uses the dense preset.

| Method / model | Calculation wall / algorithm Worker | Snapshot delivery mean / max | Main-thread validation | Quality compute / wall | Retained geometry / metrics |
| --- | --- | --- | --- | --- | --- |
| Isotropic / dense sphere | 1,851 / 1,568 ms | 11 / 79 ms | 342 ms | 272 / 496 ms | 1.79 / 0.55 MiB |
| Quad-dominant / cylinder | 4,252 / 4,125 ms | 7 / 14 ms | 132 ms | 240 / 417 ms | 4.68 / 0.29 MiB |
| Dual / sharp box | 662 / 500 ms | 64 / 91 ms | 11 ms | 173 / 368 ms | 2.99 / 0.34 MiB |

Computation, snapshot delivery and main-thread validation overlap; these columns must not be summed. Delivery includes data serialization, the sandbox relay and event-queue latency. Geometry/analysis memory uses serialized-size estimates rather than total heap ownership. The first run also prepares local evaluator modules (162 ms in this sample); following runs reuse that source preparation.

Synchronized render submissions, including an explicit graphics-context completion, average 0.13–0.33 ms per viewport for these small meshes at the recorded canvas sizes (718 pixels wide, 361–396 high). This is not an FPS guarantee for larger models, different devices or heavier diagnostics. No continuous frames are generated when idle.

Final renderer counts are 2–5 allocated geometries, zero textures and two shader programs per view for these configurations. After each completed analysis/calculation, the associated Workers and sandbox iframe are gone. Resource counters and repeated replacement tests provide evidence against accumulation in these paths; they do not constitute a whole-process heap proof or cross-platform certification.

## Limits and release decisions

The measured cases support retaining the existing defaults: isotropic target ratio 0.09 with three iterations; quad target ratio 0.12 with eight alignment iterations; dual depth 4 with QEF regularization 1e-5. Geometry history remains approximately 24 MiB/80 states, with a separate 8 MiB metric cache. A current oversized snapshot or analysis is retained rather than making the selected mesh unusable.

Existing protective limits remain: 60-second calculation timeout, 30,000 input vertices / 60,000 input faces / 12 MB OBJ, 35,000 allocated result vertex slots, 150,000 face slots and dual depth 2–6. These limits bound work and memory; they do not promise fast execution at every maximum on every machine. Depth 5 with a rotated sphere is exercised here; arbitrary depth-6 models are not certified.

The static package includes licenses and a reproducible content manifest. Source, tests, student exercises, algorithm approximations, editable contracts and hosting instructions are documented. `.gitignore` already excludes generated distributions, profiling captures, matrix reports and installed dependencies; all new source and documentation files remain versionable.

The companion barycentric folder is untouched. Owner-supplied example assets are preserved. Only the local distribution is prepared; publishing and Git commits are outside this release task.
