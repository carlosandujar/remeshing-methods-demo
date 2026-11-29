# Remeshing specifications: deliveries 5 and 6

## Incremental quad-dominant remeshing

Reference: Lai, Kobbelt and Hu (SPM 2008), sections 3–4, https://www.graphics.rwth-aachen.de/media/papers/spm08_011.pdf.

Processing stages:

1. Estimate principal frames on the reference surface and smooth them as a 4-symmetric cross field. Mark low-confidence flat/umbilic regions; do not claim unique principal directions there.
2. Generate a uniform isotropic starting triangulation using the existing core. Uniform density is the agreed first-version scope; the article's curvature-sensitive particle initialization is not reproduced.
3. For each iteration, choose up to four incident alignment candidates, compensate their coordinates using midpoint frames, and compute collinearity, snapping and distribution forces (section 4.3). Fade the collinearity weight from 0.3 to zero, then increase distribution weight up to 0.2. Use damped motion, projection and existing reference-curve restrictions.
4. Aggregate well-aligned chains to share transverse motion; update short/long edges and nearly flat triangles through collapse, split and flip.
5. Remove poorly aligned diagonals only when merging their two triangles yields a valid convex quad. Retain remaining triangles. Follow with quality-based merging of remaining pairs and projected smoothing of regular quad vertices.

Explicit teaching simplifications: local least-squares normal-derivative curvature estimation replaces the article's curvature estimator; tangent-plane projection replaces the exponential-map parametrization; chain-average transverse motion replaces virtual-edge propagation. The output stays conforming, with triangles around singularities. The article's T-junction creation/extension and arbitrary polygon splitting are deliberately omitted; this variant does not reproduce its reported near-all-quad percentages. It retains the actual incremental alignment forces and connectivity updates, rather than only pairing triangles.

Editable contracts: target length, alignment displacement in local frame, and acceptance score for valid quad candidates. Invalid custom returns stop the run. Diagnostics: reference crosses, confidence, candidate diagonals and measured edge/cross-field error.

## Uniform dual contouring

Reference: Ju, Losasso, Schaefer and Warren (SIGGRAPH 2002), section 2, https://www.cs.wustl.edu/~taoju/research/dualContour.pdf.

Processing stages:

1. Require a closed, consistently oriented nondegenerate manifold. Build a padded cubic domain in optional rotated grid coordinates; budget depth before allocation.
2. Classify uniform lattice corners using parity of deduplicated triangle intersections along scanlines. Cache shared signs. Build a sparse octree of active cells, all at the selected depth.
3. Intersect sign-changing lattice edges with the reference triangles to obtain geometric Hermite normals and positions. Do not smooth normals across sharp edges. Record ambiguous multiple crossings and fail with a refinement diagnostic when a single-crossing representation is inadequate.
4. Place one vertex per active leaf, using centroid or box-constrained, regularized QEF. Solve in cell-centered/scaled double-precision coordinates. Handle rank deficiency with a symmetric eigensolver and minimum-norm offsets about the mass point. Enumerate box active sets if the unconstrained minimizer exits the cell.
5. Connect the four cell vertices around each sign-changing lattice edge into an oriented quad. Validate closure, manifold incidence, polygon triangulation and degeneracy before accepting the final output.

Geometric safeguard: the built-in QEF box is inset by 1e-5 of cell width. If a coarse quad still fails dominant-plane triangulation, damp only implicated vertices halfway toward their in-cell mass points, for at most ten passes, then validate again. The number of affected vertices and their actual residuals are recorded. This is an explicit implementation extension, not a claim that the original paper guarantees valid arbitrary inputs.

The sparse octree organizes uniformly sized active leaves; it does not perform adaptive extraction, topology-preserving octree simplification, OpenVDB remeshing or multi-vertex-per-cell disambiguation. Closed-input diagnostics do not prove absence of self-intersections. Fine layers below the grid scale can be missed. Geometric feature preservation comes from Hermite plane constraints, rather than treating input boundary curves as output connectivity.

Editable contract: cell vertex placement receives grid-coordinate Hermite samples, cell bounds, mass point and the built-in QEF solution. All coordinates use original model units in the rotated grid frame. The core rejects nonfinite or out-of-cell positions. Stages before connectivity display the reference surface plus inspectable grid/Hermite/vertex overlays, and are labeled as reference-only; they are not exported as generated results.
