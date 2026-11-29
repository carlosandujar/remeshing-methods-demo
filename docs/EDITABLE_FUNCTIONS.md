# Editable functions

Each demo function is a standalone synchronous JavaScript declaration. The editor maintains one draft per function. Apply & run applies all drafts together only after a successful execution; Run uses the preceding applied code. An error leaves the preceding geometry, parameters and applied code intact.

Functions must use their documented inputs and return ordinary finite numbers or arrays. Contexts are isolated, copied and recursively frozen. There are no mesh mutation APIs, DOM or network access. Promises and typed-array coordinate results are rejected. Infinite loops are stopped by cancellation or the run timeout.

## targetLength(context)

Return a positive length in model units, between 0.0001 and 10 times the original maximum bounding-box extent. Context fields:

- `baseLength`: target ratio from the UI times original extent.
- `midpoint`: current edge midpoint `[x,y,z]`.
- `edgeLength`: current length.

Called during split and collapse phases. It can be evaluated more than once for an edge as topology evolves. For example, return `context.baseLength * (context.midpoint[2] > 0 ? 0.7 : 1.3)` to explore a two-level spatial sizing field.

## flipScore(context)

Return a finite score; positive means accept a topologically and geometrically valid candidate. `before`, `after` and `ideal` each contain four numbers for the endpoints of the current diagonal followed by the opposite vertices. Boundary ideal valence is 4, interior 6. Invalid flips and protected-edge flips are always rejected by the nucleus regardless of score.

## smoothVertex(context)

Return a proposed `[x,y,z]` position in model units. Context fields:

- `center`, `centroid`, `normal`: coordinate arrays; the normal is a unit area-weighted vertex normal.
- `strength`: UI smoothing strength.
- `areaWeighted`: whether this is the optional equalization pass. Its centroid weights neighbor positions by their mixed Voronoi vertex areas.
- `vertexId`: current vertex identifier.

The default removes the normal component of the centroid displacement. The core subsequently projects to the original surface or restricted polyline. Fixed corners are not passed to this callback. Locally inverted or degenerate relocation proposals are rejected. A displacement exceeding twice the original extent stops the calculation with an error.

## alignVertex(context) — quad-dominant

Return `[dx,dy]`, a displacement in the local cross frame in model units. `candidates` contains up to four `[x,y]` neighbors in +X,+Y,-X,-Y order; missing candidates are null. Coordinates use midpoint-frame curl compensation. `alpha`, `beta`, `damping` and `vertexId` are provided. The default computes the collinearity, snapping and distribution forces from section 4.3 of Lai–Kobbelt–Hu. The core subsequently aggregates transverse chain motion, projects to the reference surface/curves and rejects invalid local motion. A displacement exceeding the original extent is rejected.

## quadScore(context) — quad-dominant

Return a finite positive score to accept a valid convex candidate. `quality` is the quad display score, `minQuality` is the configured baseline, `diagonalError` and `sideError` are cross-field angles in degrees, `angleError` is maximum deviation from 90 degrees, and `postprocess` distinguishes the final quality-based merge. Topological, convexity and warpage checks cannot be bypassed with a high score. Nonpositive scores retain the triangles.

## placeVertex(context) — dual contouring

Return a finite `[x,y,z]` inside `min`/`max`. Coordinates use original model units in the grid frame, which can be rotated relative to the model; they are not normalized to [0,1]. `samples` contains the cell's geometric Hermite `{point,normal}` pairs, `centroid` is their mass point, `qefPoint` is the built-in constrained minimizer, and `rank`, `regularization`, `strategy` are also provided.

The default returns `qefPoint` or `centroid` according to the placement selector. Invalid/out-of-cell results stop the calculation. A subsequent polygon-validity safeguard may damp implicated vertices toward their mass points; its count is reported and actual residuals/positions are shown in Inspect cell. This safeguard is distinct from regularization and operates only when the proposed connected quads fail triangulation.

Each algorithm retains separate drafts, applied code and parameter values while switching within the page session. No browser persistence or external transmission is added.

## facetPriority(context) — restricted Delaunay

Return a finite nonnegative score for a facet that already fails refinement criteria. Larger values take priority. `radius` and `maxRadius` are the surface ball radius and configured upper bound; `error` and `maxError` are circumcenter-to-surface-center offset and its bound, all in model units. `minAngle` and `targetAngle` use degrees; `quality` is the triangle quality in [0,1]. `crossings` counts dual-surface intersections and `topologyIssue` flags facets implicated in a topology repair.

Topology and multiple-crossing repairs take precedence. Zero scores still permit refinement and do not suppress criteria. The core chooses the actual dual-surface insertion point, checks separation, rebuilds Delaunay and validates the output. Callback contexts are frozen. Nonfinite or negative scores stop the calculation and preserve the preceding completed result.
