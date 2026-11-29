function flipScore(context) {
  // Reduce squared valence error; boundary vertices aim for valence 4.
  const energy = degrees => degrees.reduce((sum, d, i) =>
    sum + (d - context.ideal[i]) ** 2, 0);
  return energy(context.before) - energy(context.after);
}
