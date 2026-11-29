# Restricted Delaunay surface refinement

This fourth demo is a teaching adaptation of Boissonnat and Oudot, *Provably Good Surface Sampling and Approximation*, SGP 2003. It implements surface sampling and restricted Delaunay refinement only. Reference: https://www-graphics.stanford.edu/courses/cs468-05-winter/Papers/Oudot_Boissonnat/oudot_boissonnat_SGP.pdf

## Input and scope

Inputs must be closed, oriented, nondegenerate manifold surfaces without protected curves or corners. Open models remain viewable, with Run and Apply disabled. Direct algorithm calls also reject constraints/corners. The reference is the original polygon mesh's auxiliary triangle surface, not an analytic smoothing of that mesh. Sharp features are not protected or recovered. This is the explicitly agreed exception to feature handling in the other demos.

Source meshes can have multiple components. Initial sampling reserves twelve samples per component; if the requested count cannot cover that minimum, the run rejects the request. Closure, orientation, component count and total Euler characteristic are checked before accepting an output. These checks are useful diagnostics, not a proof of geometric fidelity, per-component genus correspondence, or absence of self-intersections.

## Construction

1. Normalize input coordinates using the original bounds. Generate seeded, area-weighted triangle candidates, then greedily space the initial samples within each component. This initialization improves spacing; it does not certify an epsilon-sample.
2. Recompute the samples' complete 3D Delaunay tetrahedralization with the local `delaunay-triangulate` bundle. Build face-to-tetrahedron adjacency.
3. For an internal triangular face, its dual is the segment between the two tetrahedral circumcenters. A hull face has an outward unbounded dual ray. Clip these duals to the reference AABB for intersection queries and display; the surface lies inside these bounds.
4. Intersect each dual with the reference triangle AABB tree. A face with a crossing belongs to the restricted complex. Choose the farthest empty-ball center when there are multiple valid crossings, and flag such facets for refinement. Orient each face from the intersected reference triangle normal.
5. Rank facets that fail topology, size, shape or approximation criteria. Insert the selected surface intersection and repeat. Topology repairs and multiple crossings take precedence over the editable numeric priority.

`delaunay-triangulate` uses lifted convex hulls and robust orientation arithmetic, but its finite upper caps can expose nonempty-sphere cells near coplanarity. The adapter verifies tetrahedral empty spheres and discards such cells, and separately verifies empty balls at candidate intersections. Singular circumcenters and unusable duals are skipped. These guards use floating-point tolerances and do not turn this implementation into an exact geometric kernel. Missing or inconsistent complexes fail output validation rather than being repaired with unrelated triangles.

There is no planar parameterization, tangent-plane Delaunay surrogate, projected planar-circumcenter insertion, feature protection by balls, adaptive density, Lloyd optimization, volume refinement, or paper-level smooth-surface guarantee. Tetrahedra are auxiliary; exported results contain surface triangles only.

## Uniform criteria and stopping

All size/error ratios are relative to the original maximum bounding-box extent. Default parameters:

| Parameter | Default | Meaning |
| --- | ---: | --- |
| Target edge length | 0.22 | Surface ball radius at most target / sqrt(3) |
| Minimum angle | 20 degrees | Lower angle target for every restricted triangle |
| Approximation | 0.02 | Maximum distance from planar facet circumcenter to surface ball center |
| Initial samples | 64 | Spaced initial surface samples |
| Insertion budget | 80 | Additional samples, at most 600 |
| Sampling seed | 42 | Repeatable initialization |

The surface ball has its center at a dual-surface intersection and passes through the facet's vertices. Its center generally differs from the facet circumcenter. The approximation criterion is their distance, not distance to the nearest surface point and not a Hausdorff bound. Triangle quality and sampled bidirectional fidelity remain available through the shared metrics.

`Criteria satisfied` means the tested facets meet all configured criteria and the output passes topology checks. `Insertion budget reached` returns a valid closed output with the number of remaining failing facets explicitly reported. Neither a zero numeric priority nor a custom ranking can declare a failing facet satisfactory. If the complex is still invalid or has incompatible component/Euler counts at the budget, the run fails and the preceding completed result is preserved. Very close candidate insertions can also stop refinement without meeting the criteria.

The existing 60-second cancellation limit applies. Complete reconstruction after every insertion is deliberately simpler than maintaining incremental tetrahedra; budgets are not performance promises. Use small examples for inspection. Up to 856 samples are possible from the parameter bounds, but some inputs will reach the time limit first.

## Steps, visualization and editing

Each insertion records a Choose facet state before insertion and an Insert surface sample state after it. Both retain the chosen facet's actual geometry and measurements. The new sample, newly created restricted facets, clipped dual, surface ball, and planar circumcenter can be shown. In a post-insertion state the ball describes the preceding choice; the new sample lies at its center, so that old ball is no longer empty of the updated sample set.

States whose restricted complex is not yet a valid closed surface show the translucent original plus the candidate complex. They cannot be exported and do not receive result-quality measurements. Other states support the existing independent selection, metrics, color maps and triangular OBJ export. All sample points obey depth occlusion. The inspector reports exact recorded values rather than recomputing a different construction.

The result retains sample IDs across insertions; samples unused by the current restricted facets can remain as isolated positions. V counts therefore count retained samples, while topology checks and Euler counts use vertices incident to surface faces. OBJ export compacts unused indices.

`facetPriority(context)` ranks failing facets. Lengths in the context are converted back to original model units; angles use degrees. See EDITABLE_FUNCTIONS.md. The callback cannot move insertion points or modify Delaunay connectivity.

Histories retain exact snapshots under the existing approximately 24 MiB / 80-state policy. Long refinements can discard early intermediate choices; the initial original and latest result remain. Playback does not repeat random sampling or evaluate custom code.

## Dependency and distribution

The vendored browser bundle is generated from `delaunay-triangulate` 1.1.6 and its dependencies, twelve MIT-licensed packages in total, fixed by package-lock.json. Its twelve JavaScript modules and all package licenses are included in `app/vendor/delaunay/`. Run `npm ci` then `npm run vendor:delaunay` to regenerate it. Normal use requires no install, CDN, build, network service or backend.

The Worker source loader includes this one trusted local dependency in its fixed module registry. User callbacks retain the existing sandbox, disabled network, numeric validation and cancellation behavior.
