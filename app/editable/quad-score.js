function quadScore(context) {
  // Only geometrically valid, convex candidates reach this function.
  if (context.quality < context.minQuality) return 0;
  return context.quality + (context.diagonalError - context.sideError) / 90;
}
