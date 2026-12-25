export function accuracyPercent(correct: number, incorrect: number) {
  const graded = correct + incorrect
  return graded ? Math.round(correct * 10_000 / graded) / 100 : 0
}
