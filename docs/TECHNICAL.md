# Technical details

## Architecture

Buildless ES modules under `app/`. The JSON demo descriptor owns labels, defaults, bounds, stage names and editable-function references. `execution/config.js` validates known algorithm and parameter identifiers; the descriptor does not execute code.

`Mesh` maintains vertex/face incidence, polygon edges and half-edges with next, previous and twin links. Split, collapse, flip and vertex relocation update the local patch rather than rebuilding whole-mesh adjacency. Null slots preserve surviving vertex/face IDs; new elements receive appended IDs. IDs do not establish correspondence between views or runs. OBJ export compacts indices.

The original mesh is deeply frozen. Result meshes are independent. Polygon triangulation is auxiliary, with a mapping from each render triangle back to its polygon. Edge, face and valence counts always use polygon connectivity. The isotropic working mesh is explicitly triangulated; those diagonals are then real edges of the working triangulation.

OBJ supports positive/negative position indices, slash references, comments and continuations. Normals, UVs and materials are ignored; coincident positions are not implicitly welded. Simple concave polygons use dominant-plane ear clipping. Nonplanarity is reported. Syntactically invalid input preserves the previous mesh. Topologically invalid but renderable input remains inspectable with remeshing disabled.

## Remeshing and constraints

The method runs split, collapse, valence-improving flip, tangential smoothing and optional area-weighted equalization. The defaults split above 4/3 and collapse below 4/5 of the sizing function. Collapse rejects prospective edges beyond the upper threshold to reduce split/collapse cycling. Flips reduce squared valence error (6 interior, 4 boundary); constrained edges cannot flip.

Reference curves are classified on the original polygonal surface, avoiding artificial feature labels on triangulation diagonals. Boundary edges are always restricted. Feature edges use the angle between adjacent polygon normals and can be disabled independently. Curve ends, junctions and sufficiently sharp turns are fixed corners. Split propagates curve labels. Collapse enforces link/incidence conditions, rejects incompatible constraint merges and retains constrained endpoints. Relocation projects curve vertices to the original polyline and ordinary vertices to a triangle AABB index of the original surface. Proposals are Jacobi-style; acceptance is sequential with local area and orientation checks.

These are deliberate extensions to the isotropic article's treatment of a smooth base surface. The area-weighted pass uses mixed Voronoi vertex areas: circumcentric contributions for acute triangles and a half/quarter split for obtuse triangles. Isotropic presets remain uniform; a custom target-length function may define spatial sizes. Principal-frame estimation is provided separately by the quad-dominant demo.

Local rejection protects orientation and nondegeneracy, not global intersection freedom. Feature angles and turn thresholds are geometric heuristics. The method can reject many collapses around tightly constrained curves. Original connected components and curved boundaries are supported; no disk-topology requirement is imposed.

## Isolation, cancellation and history

The UI fetches a fixed list of local source modules and constructs a classic Worker source in memory. A sandboxed opaque-origin iframe launches the disposable blob Worker under a CSP that blocks network access (`connect-src 'none'`, `default-src 'none'`). The editable functions execute only there, never in the UI or metrics Worker. There is no build dependency or worker-side module download.

Callback contexts are deeply frozen; numeric return values are checked. The UI validates every returned mesh independently before accepting a completed run. Compilation errors, callback errors, budgets and cancellation preserve the preceding completed history. Revision IDs suppress results from replaced models/runs. Termination stops infinite loops. The calculation limit is 60 seconds. The isolated evaluator is for local experiments; arbitrary user code can intentionally forge its own results, and the geometry validator is not a formal security proof.

Histories contain exact geometry, faces, constraints, stage, iteration, operation totals, execution revision and elapsed time. At most 80 states and approximately 24 MB of serialized geometry are retained; the initial and latest state are always preserved, even if either alone exceeds the budget. Old intermediate states are evicted and counted. Playback never interpolates or recomputes code, so nondeterministic callbacks replay their stored geometry exactly. Individual-operation recording is limited to inputs with at most 250 starting triangles. Finer detail can evict earlier phase snapshots.

Geometry history accounting estimates serialized snapshot size, not total JS/GPU overhead. Analyses have a separate 8 MiB least-recently-used cache; evicting metrics leaves geometry steps intact, and evicting a geometry step also releases its metrics. A single current analysis may exceed the cache budget so the selected mesh remains measurable. Geometry guards: 35,000 allocated vertex slots, 150,000 face slots, 12 split passes, and bounded callback displacement/sizing. OBJ input is limited to 12 MB, 30,000 vertices and 60,000 faces. These are protective limits, not promises of interactive performance for every input.

## Metrics

Metrics run in a separate trusted module Worker and are cached per snapshot. Switching cameras or display modes never runs remeshing again. Changing the snapshot cancels stale analysis. Completion, calculation errors and script-loading failures all terminate their associated analysis Worker; stale replies cannot terminate a newer request.

- Triangle quality: `4 sqrt(3) A / (a²+b²+c²)`, 1 for an equilateral triangle. Minimum corner angle in degrees.
- Quad angles use unsigned 3D angles between adjacent sides. Side ratio is longest/shortest side. Relative warpage is the maximum distance to the centroid plane with Newell normal, divided by longest side. Concavity uses signed successive turns relative to that normal. Degenerate or concave quads receive display quality 0; otherwise display quality is `(1 - maximum angle error / 90) / sideRatio / (1 + 4 * warpage)`, clamped below at 0. This is a teaching score, not the triangle measure or a FEM Jacobian metric.
- Face area is the sum of auxiliary triangle areas. Vertex area is distributed equally among the vertices of each polygon. For a triangulation this is barycentric area.
- Means are arithmetic over finite measurable elements. Variation uses population standard deviation divided by mean (CV). No area weighting is applied to face means.
- Vertex valence counts polygon edges. Interior, boundary and constrained-feature populations are separate. Pure triangle/quad meshes have interior references of 6/4; mixed polygons have no single regularity target. The valence surface map displays the mean degree of a face's vertices; select a vertex for its actual degree.
- Length error is `abs(length / uniformTarget - 1)`. This baseline follows the UI's uniform target; it does not reevaluate custom sizing code for metrics.
- Fidelity uses up to 800 deterministic samples in each direction, from a sequence of triangle centroids and vertices. Surface distance uses closest points on the other mesh's triangulated surface. Normal errors compare sampled triangle normals with closest-triangle normals; edge ties and faceted input affect them. Each face also gets a centroid-distance display value, independently of the bounded summary sample set. These are estimates, not exact Hausdorff bounds, topology guarantees or global intersection tests.
- Shared map ranges: quality 0–1, mean valence 2–10, length 0–2× uniform target, area 0–target², distance 0–2% of original extent. Values outside a range saturate; end histogram bins include them. N-gon quality has no defined score and appears gray. Distances/lengths use model units; areas use squared units.
- Curvature-field alignment is available in the quad-dominant demo. Each edge's projected direction is compared against the closer axis of the reference cross, yielding 0–45 degrees. The surface map averages incident polygon-edge errors; its histogram counts faces. Confidence maps average reference-vertex anisotropy across each face (0–1). Flat/umbilic estimates have low confidence and their crosses are gray. The table separately reports the arithmetic mean over unique polygon edges; no area weighting is used.
- Curve alignment compares constrained-edge directions with the nearest original segment on the same reference curve (unsigned, 0–90 degrees). Protected-curve drift measures endpoint distances to that curve. These include both boundaries and protected sharp features. This is distinct from alignment to principal curvature directions.

The input validator flags duplicate faces, nonmanifold edges/vertex fans, inconsistent winding and degeneracy. It does not test all triangle-triangle intersections. Relative area tolerances scale with original bounding-box extent; floating-point checks are not exact predicates.

## Verification

`npm test` runs geometry, topology, constraints, algorithm and metric regressions with Node's test runner. `npm run check` parses first-party JS and validates the demo descriptor. `npm run test:browser` runs browser regressions with Playwright after `npm ci`.

Browser configuration uses an installed Google Chrome when available. Set `BROWSER_EXECUTABLE` to an alternative Chromium executable, or install Playwright Chromium with `npx playwright install chromium`. Only development verification needs Playwright; serving `app/` does not.

Detailed processing stages, approximations and QEF safeguards are in [Quad-dominant remeshing and dual contouring](ALGORITHMS_5_6.md). See [Restricted Delaunay](RESTRICTED_DELAUNAY.md) for the fourth method's construction and limits.

`npm run verify:matrix` exercises a geometry/parameter matrix. `npm run profile:browser` measures processing stages, rendering and retained resources. See the [Classroom guide](CLASSROOM_GUIDE.md) for experiments and [Static distribution](DEPLOYMENT.md) for packaging and release checks.

## Rendering and inspection

Each viewport has a dirty flag. Camera changes, resizing, geometry changes, coloring, selection and diagnostic toggles invalidate the view. The animation callback renders only dirty views, avoiding continuous idle redraw. Model replacement disposes old geometries/materials while retaining the two WebGL contexts. A duplicate source rebuild during model installation was removed.

Diagnostic points use depth testing and do not write depth. They render after the surface in the transparent pass. Translucent reference stages add a colorless opaque depth pass using the same geometry, so the surface still occludes rear points. Shared geometry is disposed only once. Selected vertex points also respect depth. Browser tests compare actual framebuffer pixels for front/behind points in both opaque and translucent modes.

`applicationDiagnostics()` is a read-only local measurement export for verification, with capped timing histories, resource counts, camera poses and history/cache sizes. `measureRendering()` explicitly synchronizes the graphics context for profiling; normal interaction does not call it. Measurement data stays in memory and is not displayed or transmitted. Snapshot delivery timestamps cover serialization, the iframe relay and main-thread queuing; they are latency measurements, not pure memcpy throughput. Computation and validation can overlap, so profiling columns are not additive.

Tooltip text and method guides use remeshing terminology. Controls expose mouse and keyboard tooltips; measurement definitions and units are available on focus. Worker, cache, package and buffer details remain in these technical documents.

## Added algorithms and UI state

Four JSON descriptors drive the common selector, parameter controls, editor contracts, overlay toggles and closed-input requirements. Drafts, applied functions and parameters are stored separately per algorithm for the current page session. Switching algorithms cancels active work, clears its result history and preserves the chosen original model and camera pose. Open inputs remain inspectable in dual contouring and restricted Delaunay, with its Run/Apply actions disabled.

Cross-field samples use a bounded 50,000-entry reference-coordinate cache. Field/diagonal snapshots retain their original data. Dual snapshots retain active-cell masks, Hermite samples, ranks, actual residuals and placed vertices. Grid overlays display at most 1,200 active cells, 4,000 sign points, 2,500 Hermite points, 1,200 normals and 3,500 dual points; the cell inspector can inspect every active leaf. Computation and sign classification are not subsampled.

Dual extraction accepts depth 2–6 (4³–64³ cells). Sign classification uses triangle-AABB scanlines with deduplicated intersections. Ambiguous multi-crossing grid edges fail with a refinement/rotation diagnostic. Active leaves form a real sparse octree at a common depth. Stage snapshots before connectivity display a faint reference surface and diagnostics, not an extracted mesh; quality metrics and export are disabled there. QEF coordinates are cell-centered/scaled doubles with a symmetric pseudoinverse and box active-set enumeration. The box uses a relative inset of 1e-5 of cell width to avoid coincident wall vertices. If a coarse quad fails dominant-plane triangulation, implicated vertices are damped toward their cell mass points up to ten times, counted and revalidated. Failure preserves the preceding completed run. Grid-cell side length is the baseline for dual density metrics, including when the grid is rotated.

## Restricted Delaunay

The fourth descriptor registers uniform surface refinement, the editable facetPriority function, dual/ball/sample overlays and a facet inspector. Closed inputs without protected curves or corners are required. The trusted local Delaunay bundle is explicitly included in the sandbox source registry. See [construction, predicates, criteria and limitations](RESTRICTED_DELAUNAY.md).
