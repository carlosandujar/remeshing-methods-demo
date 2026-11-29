function alignVertex(context) {
  // Four curl-compensated neighbors: +X, +Y, -X, -Y (null if missing).
  const p = context.candidates;
  function update(axis) {
    const across = axis === 0 ? [p[1], p[3]] : [p[0], p[2]];
    const along = axis === 0 ? [p[0], p[2]] : [p[1], p[3]];
    const [a, b] = across;
    if (!a && !b) return 0;
    if (!a || !b) return (a || b)[axis] * context.damping;
    const other = 1 - axis;
    const total = Math.abs(a[other]) + Math.abs(b[other]);
    const collinear = total ?
      (Math.abs(b[other]) * a[axis] + Math.abs(a[other]) * b[axis]) / total : 0;
    const snap = Math.abs(a[axis]) < Math.abs(b[axis]) ? a[axis] : b[axis];
    const relaxation = along[0] && along[1] ? (along[0][axis] + along[1][axis]) / 2 : 0;
    const beta = along[0] && along[1] ? context.beta : 0;
    return context.damping * (context.alpha * collinear +
      (1 - context.alpha - beta) * snap + beta * relaxation);
  }
  // Return a displacement in the local frame, in model units.
  return [update(0), update(1)];
}
