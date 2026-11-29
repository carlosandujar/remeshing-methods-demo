function facetPriority(context) {
  // Rank triangles that already fail a refinement criterion. All lengths use model units.
  const size = context.radius / context.maxRadius;
  const shape = context.targetAngle / Math.max(context.minAngle, 0.01);
  const approximation = context.error / context.maxError;
  return Math.max(size, shape, approximation);
}
