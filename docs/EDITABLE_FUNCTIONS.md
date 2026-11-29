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
