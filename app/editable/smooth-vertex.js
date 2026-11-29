function smoothVertex(context) {
  // Remove the normal component of the displacement.
  const delta = context.centroid.map((v, i) => v - context.center[i]);
  const normalPart = delta.reduce((sum, v, i) =>
    sum + v * context.normal[i], 0);
  return context.center.map((v, i) => v + context.strength *
    (delta[i] - normalPart * context.normal[i]));
}
