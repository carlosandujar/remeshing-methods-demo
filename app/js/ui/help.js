export const parameterHelp={
  targetRatio:'Desired edge length as a fraction of the original bounding-box extent. Smaller values produce a denser mesh.',
  iterations:'Number of complete remeshing or alignment cycles. More cycles can improve regularity but may converge to a local minimum.',
  smoothing:'Fraction of each tangential smoothing displacement. Zero disables relocation; larger values move vertices more strongly.',
  areaWeighted:'Add an area-weighted tangential relaxation pass to reduce differences in vertex Voronoi areas.',
  protectFeatures:'Keep sharp edges on their original feature curves and preserve corners.',
  featureAngle:'Minimum angle between adjacent face normals used to classify a sharp edge; also controls sharp turns along boundary curves.',
  splitRatio:'Split edges longer than this multiple of the target length.',
  collapseRatio:'Try to collapse edges shorter than this multiple of the target length, subject to geometry and feature constraints.',
  detailSteps:'Include individual local operations in the evolution of small meshes, rather than only complete phases.',
  alignmentStrength:'Damping factor for collinearity, snapping and spacing forces in the local direction frame.',
  minQuadQuality:'Minimum quality for joining two triangles into a quad. A higher value favors better shapes but leaves more triangles.',
  fieldSmoothing:'Number of smoothing passes of the fourfold direction field. Useful near noisy or weakly anisotropic regions.',
  aggregationAngle:'Angular tolerance for grouping well-aligned edges into chains that share transverse motion.',
  postIterations:'Number of projected relaxation passes on regular quad regions after extraction.',
  depth:'Uniform octree leaf depth. Each increment doubles resolution along all three axes, increasing detail and computation.',
  placement:'Compare the minimizer of Hermite plane distances (QEF) with the centroid of intersection samples.',
  regularization:'Strength of the QEF penalty that attracts the solution toward the sample centroid. Larger values can round sharp features.',
  gridRotation:'Rotate the sampling grid around the model Z axis to examine orientation-dependent reconstruction effects.'
};
export const overlayHelp={
  surfaceSamples:'Show the samples used to build the three-dimensional Delaunay triangulation. Samples behind the surface are occluded.',
  restricted:'Show the restricted triangle complex while it is still being assembled on the translucent reference surface.',
  chosenFacet:'Highlight the triangle selected for refinement and its surface Delaunay ball center in fuchsia.',
  voronoiDual:'Show the selected facet’s dual Voronoi segment or ray in fuchsia. Orange marks its planar circumcenter and the offset to the surface ball center.',
  delaunayBall:'Show the empty sphere through the chosen triangle’s vertices, centered at a dual–surface intersection.',
  newFacets:'Highlight restricted facets created by the most recent insertion in orange.',
  directions:'Show the two orthogonal tangent directions. Gray crosses indicate low curvature anisotropy and an uncertain principal frame.',
  candidates:'Highlight poorly aligned triangle edges that are candidates for removal during quad extraction.',
  cells:'Show active octree leaves: cells whose corner signs include both inside and outside.',
  signs:'Show lattice corner signs: blue inside the solid and orange outside.',
  samples:'Show intersections of sign-changing grid edges with the reference surface.',
  normals:'Show geometric surface normals at the Hermite intersection samples.',
  dualPoints:'Show the vertex placed in each active cell. Vertices behind the surface are occluded.'
};
export const measurementHelp={
  'Triangle quality · mean / min':'4√3 × area / sum of squared edge lengths. An equilateral triangle scores 1; a degenerate triangle scores 0.',
  'Triangle min angle · mean / min (°)':'Smallest corner angle in each triangle, summarized over the mesh. Very small angles indicate thin elements.',
  'Edge length · mean':'Arithmetic mean over the actual polygon edges; auxiliary render diagonals are excluded.',
  'Relative target length error · mean':'Mean absolute relative deviation from the uniform target length. For dual contouring, the reference length is the grid cell side.',
  'Face area variation · CV':'Population standard deviation of face area divided by its mean. Zero means all faces have the same area.',
  'Vertex area variation · CV':'Variation of the area assigned to each vertex: polygon area is shared equally among its vertices.',
  'Irregular interior vertices':'Interior vertices differing from valence 6 for pure triangle meshes or 4 for pure quad meshes. Mixed meshes have no single target.',
  'Quad angle error · mean (°)':'For each quad, the largest absolute deviation of a 3D corner angle from 90 degrees, then averaged over quads.',
  'Quad side ratio · mean':'Longest divided by shortest side in each quad. A value of 1 means equal side lengths.',
  'Quad relative warpage · mean':'Largest corner distance to the quad centroid plane divided by its longest side. Zero indicates planarity.',
  'Distance to other surface · sampled max':'Largest distance found among surface samples in each direction. This is an estimate, not an exact Hausdorff bound.',
  'Normal error · mean (°)':'Angle between sampled face normals and normals on the closest triangle of the other surface.',
  'Cross-field edge error · mean (°)':'Angle to the closest cross-field axis, averaged over polygon edges. The range is 0–45 degrees.',
  'Low-confidence reference vertices':'Reference vertices where curvature anisotropy is below 0.15. Flat and umbilic regions have no unique principal directions.',
  'Protected-curve drift · max':'Largest measured distance of constrained vertices to their corresponding original feature or boundary curve.'
};
export function stageName(stage,algorithm){
  if(algorithm==='restricted-delaunay')return {initial:'Original',sample:'Initial surface samples',choose:'Choose facet',refine:'Insert surface sample','delaunay-result':'Restricted surface'}[stage]||stage;
  return {initial:'Original',triangulate:'Triangulation',field:'Direction field',prepare:'Isotropic preparation',align:'Alignment',connectivity:'Connectivity updates',extract:algorithm==='dual-contouring'?'Surface extraction':'Quad extraction',postprocess:'Quad relaxation',classify:'Inside / outside',hermite:'Hermite samples',vertices:'Cell vertices',split:'Split long edges',collapse:'Collapse short edges',flip:'Edge flips',smooth:'Tangential smoothing',equalize:'Area equalization'}[stage]||stage;
}
export function guideFor(config){
  if(config.id==='restricted-delaunay')return `<p>Restricted Delaunay refinement builds triangles from surface samples. A triangle belongs to the restricted complex when its dual Voronoi edge intersects the reference surface.</p><h3>Stages</h3><p>Sample the surface → build a three-dimensional Delaunay triangulation → intersect dual Voronoi edges with the surface → choose a failing facet → insert its surface ball center → repeat.</p><h3>Experiments</h3><p>Enable Empty ball and Voronoi dual, then step between Choose facet and Insert surface sample. The ball center lies on the surface; the triangle circumcenter generally does not. Compare the influence of the minimum angle, uniform target size and approximation tolerance. Change the sampling seed under Advanced.</p><h3>Refinement criteria</h3><p>The surface ball radius must be at most target edge length / √3. The approximation criterion measures the offset from the facet circumcenter to the surface ball center. Neither criterion is an exact Hausdorff bound. Minimum angle is a target, not a guarantee at a finite insertion budget.</p><h3>Edit a function</h3><p>facetPriority ranks facets that fail a criterion. Return a finite nonnegative number. Topology repairs take precedence. Apply &amp; run uses all edits; Restore recovers the example. Ctrl+Enter applies edits.</p><h3>Geometric limitations</h3><p>The input must be a closed oriented manifold without protected curves or corners. Sharp features are not protected. Coarse sampling can produce an incomplete restricted complex; those states show the reference surface and cannot be exported. A completed run distinguishes Criteria satisfied from Insertion budget reached. Thin sheets, self-intersections and numerical degeneracies can prevent reconstruction; this demonstration does not provide the smooth-surface guarantees of the paper.</p><p><a href="${config.reference}" target="_blank" rel="noopener">Reference paper ↗</a></p>`;
  const iso=config.id==='isotropic',quad=config.id==='quad-dominant';
  const overview=iso?'Isotropic remeshing improves triangle shape and edge-length regularity while approximating the original surface.':quad?'Quad-dominant remeshing aligns edges with a smoothed principal-direction field, then joins suitable triangle pairs into quads. Triangles remain near irregular regions.':'Dual contouring samples a closed surface on a uniform grid, places a vertex in each active cell and connects adjacent cells into quads.';
  const stages=iso?'Split long edges → collapse short edges → improve vertex valence with flips → tangential smoothing → optional area equalization.':quad?'Estimate tangent directions → prepare a triangular mesh → alternate alignment and local connectivity changes → remove diagonals → relax regular quad regions.':'Classify corners as inside/outside → find Hermite intersection points and normals → place cell vertices → extract the dual surface.';
  const experiment=iso?'Compare smoothing strengths and toggle area equalization. Watch how lengths, valences, minimum angles and vertex areas evolve.':quad?'Compare the direction field with the mesh edges. Gray crosses mark weakly defined principal directions; the confidence and alignment maps help locate these regions. Increase the minimum quad quality to study the tradeoff between shape quality and quad proportion.':'Compare QEF placement with the sample centroid on the sharp box. Vary octree depth and grid orientation to study detail loss and geometric error. Inspect cell signs, Hermite pairs, QEF rank and plane residuals.';
  return `<p>${overview}</p><h3>Stages</h3><p>${stages}</p><h3>Experiments</h3><p>${experiment}</p><h3>Compare results</h3><p>Use the evolution slider to inspect intermediate steps. Quality 1 indicates an equilateral triangle; quad quality combines corner angles, side ratio and planarity. Histograms use matching scales. Surface distances are sampled in both directions.</p><h3>Edit a function</h3><p>Choose a function to examine its inputs and output. Apply &amp; run uses all current edits; Run uses the last applied functions. Restore recovers the selected example. Ctrl+Enter applies edits.</p><h3>Geometric limitations</h3><p>${iso?'Uniform target sizes can remove fine detail. Smaller target lengths improve sampling but increase the number of elements.':quad?'Flat and umbilic regions do not define a unique principal frame. Local alignment can settle in different minima; this conforming variant produces both triangles and quads.':'The input must be closed. Thin layers and features below the cell size can be missed. A cell with several surface crossings may require greater depth or another grid orientation.'}</p><p><a href="${config.reference}" target="_blank" rel="noopener">Reference paper ↗</a></p>`;
}
