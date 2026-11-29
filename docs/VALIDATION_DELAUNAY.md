# Fourth demo verification

Date: 29 November 2026. Version 0.8.0. Windows, Node.js 24.11.0, Google Chrome with SwiftShader; desktop 1440 x 1000 and narrow 390 x 844 viewports. The scope is closed surfaces without protected curves/corners and uniform refinement criteria. Adaptive density remains deferred.

## Numerical checks

The full numerical run passed 42 tests: the preceding 34 plus the initial eight fourth-demo regressions. After the final empty-ball guards, the fourth-demo suite was rerun successfully. Two additional cases for cospherical sites and disconnected components also pass, giving ten new numerical cases and 44 cases in the current suite.

The new cases verify:

- Descriptor and parameter validation, and explicit singular tetrahedral circumcenters.
- Closed, oriented triangular sphere and torus outputs with matching Euler characteristic and unchanged originals.
- Surface membership of all output samples; an inserted point exactly matches the preceding recorded surface ball center.
- Equal distances to all three chosen-facet vertices and empty surface balls against the complete sample set.
- Both finite Voronoi dual segments and unbounded hull rays, with intersections on the reference surface.
- Cospherical box samples retain a closed hull without perturbing site positions.
- Separate initial coverage of two disconnected closed components.
- Distinct stopping reasons for satisfied uniform criteria and exhausted insertion budget; zero priorities cannot suppress failing facets.
- Deterministic sampling/replay and translated/scaled coordinate consistency.
- Rejection of open inputs, protected curves/corners, invalid parameters, nonfinite callback scores and insufficient samples per component.
- Exported OBJ retains closed triangular connectivity.

Commands: `npm test`, then `node --test tests/restricted-delaunay.test.js` after the additional guards/cases.

## Browser and distribution checks

The complete browser suite passes 21 tests. The three fourth-demo cases cover open-input rejection, torus reconstruction, shared quality maps, triangle OBJ download, choice/insertion replay, overlays, numeric facet inspection, English scientific help, offline runtime assets, invalid callback recovery, cancellation, default sphere completion and narrow-screen layout. The preceding 18 cases continue to pass, including the source-loader changes shared by all methods, camera synchronization, point occlusion and resource cleanup.

The distribution test regenerates the package, checks asset hashes and required licenses including the Delaunay notices, serves under `/teaching/remeshing/`, and runs all four algorithms. Quad export remains verified in the existing distribution check; triangular export is verified in the fourth-demo browser case.

`npm run check` parses 38 first-party JavaScript files and validates four JSON descriptors. Patch whitespace checks pass. The vendor script successfully generated twelve local modules and twelve package license notices, with versions fixed in package-lock.json. `.gitignore` already excludes test reports, screenshots and the generated distribution; the runtime bundle remains versionable.

Screenshots reviewed include the default sphere, torus quality map, chosen-facet inspector, sample insertion and narrow viewport. Existing UPC typography/color choices and author credit remain.

## Observed default and limits

A recorded default sphere run reached Criteria satisfied after 61 insertions, producing 125 samples and 246 triangles from the 266-vertex/528-triangle input. A loaded software-rendered browser sample took 37.69 seconds; timing depends strongly on concurrent validation and device performance. This observation is not a performance bound. The existing 60-second cancellation limit remains.

Short torus runs intentionally reach the insertion budget with failing facets remaining, while still returning a validated closed genus-one surface. The UI reports that outcome explicitly. Incomplete or incompatible complexes are shown only as reference/diagnostic states and cannot be exported; an invalid final reconstruction preserves the preceding completed result.

The tetrahedralization and intersections use numerical tolerances. Component/Euler checks are diagnostics, not an equivalence or self-intersection proof. The implementation does not claim the reference paper's smooth-surface guarantees or protect sharp features. Full construction, criteria, dependency provenance and limits are in RESTRICTED_DELAUNAY.md.
