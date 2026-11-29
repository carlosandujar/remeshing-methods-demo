# Remeshing experiments

Designed by C. Andujar. These exercises use the English labels in the application. Change one variable at a time and record both element quality and geometric error.

## Isotropic triangle remeshing

Start with **Irregular patch**, target length 0.09 and three iterations. Examine split, collapse, flip, smoothing and area-equalization steps separately.

- Color by **Edge length** and compare the distributions before/after splitting and collapsing.
- Inspect individual vertex valences. Explain why regular interior triangulations favor degree 6 and why boundaries need separate treatment.
- Compare minimum triangle angle, mean/minimum triangle quality and vertex area variation.
- Toggle **Area equalization** while retaining other parameters. Contrast element-shape improvement with uniformity of the area assigned to vertices.
- Increase target length, then inspect surface-distance maps. A more regular mesh can approximate fine details less faithfully.

Use **Human head** for this final tradeoff. Target 0.06 gives a more detailed sample than the coarse common preset. Protected curves constrain feature vertices; they do not impose a global bound on approximation error or guarantee absence of self-intersections.

## Incremental quad-dominant remeshing

Start with **Irregular patch**, target length 0.12 and eight alignment iterations. Show **Directions**, then **Diagonals**, and examine the preparation, alignment, connectivity and extraction stages.

- Compare the triangular working mesh with the final conforming triangle/quad mesh.
- Study quad proportion together with angle error, side ratio and warpage. Increasing **Minimum quad quality** generally leaves more triangles.
- On **Cylinder**, identify axial and circumferential principal directions and compare field/mesh alignment along the sides and near the rims.
- On **Irregular sphere**, inspect field confidence. Near-umbilic regions do not have uniquely defined principal directions.
- Edit the alignment forces, for example removing snapping or distribution relaxation, and inspect how convergence and layout change.

This version uses uniform initialization and conforming output with residual triangles. The specifications document its approximations to Lai–Kobbelt–Hu; the paper's reported nearly all-quad layouts are not an expected benchmark for this variant.

## Uniform dual contouring

Start with **Sharp box**, depth 4 and **Constrained QEF**. Visit the inside/outside, Hermite, cell-vertex and extraction steps.

- Inspect the eight corner signs of a cell and its intersection samples/normals.
- Find planar, edge and corner cells. Compare QEF ranks 1, 2 and 3 and inspect plane residuals.
- Compare QEF with **Sample centroid** near corners. Both choices keep a vertex in each active cell, but their geometric objectives differ.
- Increase **QEF regularization** to see the attraction toward the sample centroid.
- Rotate the grid and compare geometric error at fixed depth.
- Use **Torus** to study resolution effects. Doubling resolution in every axis increases the number of lattice cells by a factor of eight.

Open meshes have no well-defined solid interior for this demo. Thin layers may fall between grid samples; increasing depth can help, but it is not a general topology guarantee. Cells with unresolved multiple crossings produce a resolution diagnostic.

## Reading the comparison

- Triangle quality is `4√3 A / (a²+b²+c²)`; an equilateral triangle has quality 1.
- Quad quality combines angular error, side ratio and warpage. Compare these measurements within the same face family rather than treating the triangle and quad scores as interchangeable.
- Areas and lengths use original model units. The shared color scales can saturate; histogram endpoint bins include values outside the displayed interval.
- Surface distance is sampled in both directions. A sampled maximum is not an exact Hausdorff bound.
- Click a face, edge or vertex for local values. Hover or focus parameter controls and measurement names for definitions.
- Cell vertices and other diagnostic points are hidden by the surface when they are behind it. Rotate the model to inspect the opposite side.

For reproducible comparisons, record the model, method, parameters and edited functions. **Mesh details** shows the parameters and functions associated with the displayed completed run. **Export OBJ** exports the currently displayed generated mesh.

## Restricted Delaunay: surface balls and sample insertion

1. Choose Irregular sphere and Restricted Delaunay. For a short complete step history, set the insertion budget to 6. Run.
2. Move to Choose facet, enable Voronoi dual and Empty ball, and rotate both views to expose the highlighted triangle. Explain why the dual intersection is equidistant from the triangle vertices.
3. Open Inspect facet. Compare the planar circumcenter with the surface ball center and read their offset. Explain why projecting a planar circumcenter is a different insertion rule.
4. Advance once. The new sample is the preceding ball center. Enable New facets and observe the connectivity change. The displayed old ball now contains the inserted point at its center.
5. Increase the budget, then vary target size, angle and approximation independently. Distinguish Criteria satisfied from Insertion budget reached. Compare quality and sampled fidelity.
6. Change facetPriority to favor angle violations, rerun with the same seed and compare insertion order. Confirm that the initial samples are repeatable and that a zero score does not remove failing facets.
7. Try the open patch and explain the closed-input requirement of this demo. Discuss why protected boundaries and sharp features need a different treatment.
