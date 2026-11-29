function placeVertex(context) {
  // Coordinates are in the rotated grid frame, in model units.
  // qefPoint is the built-in, box-constrained least-squares solution.
  // samples contains the cell's {point, normal} Hermite pairs.
  return context.strategy === 'centroid' ?
    context.centroid.slice() : context.qefPoint.slice();
}
