export function positiveParcelNumber(value: number | '' | undefined) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

export function parcelPreviewGeometry(length: number, width: number, height: number) {
  const values = [length, width, height].map(value => Number.isFinite(value) && value > 0 ? value : 1);
  const max = Math.max(...values);
  // Clamp extreme ratios for a legible illustration, without altering saved dimensions.
  const [l, w, h] = values.map(value => Math.max(value / max, 0.15));
  const scale = Math.min(150 / (0.866 * (l + w)), 100 / (0.36 * (l + w) + h));
  // Length follows the right visible face; width follows the left visible face.
  const dx = 0.866 * w * scale, wx = 0.866 * l * scale;
  const dy = 0.36 * w * scale, wy = 0.36 * l * scale, z = h * scale;
  const x = 120 - (dx - wx) / 2;
  const y = 18 + (100 - (dy + wy + z)) / 2;
  const back = [x, y], right = [x + dx, y + dy], front = [x + dx - wx, y + dy + wy], left = [x - wx, y + wy];
  const lower = (point: number[]) => [point[0], point[1] + z];
  const path = (points: number[][]) => `M${points.map(point => point.map(value => Number(value.toFixed(2))).join(',')).join(' L')} Z`;
  return {
    top: path([back, right, front, left]),
    left: path([left, front, lower(front), lower(left)]),
    right: path([front, right, lower(right), lower(front)]),
    seam: `M${x + dx / 2},${y + dy / 2} l${-wx},${wy}`,
    lengthLabel: [(front[0] + right[0]) / 2 + 5, (front[1] + right[1]) / 2 + z + 17],
    widthLabel: [(left[0] + front[0]) / 2 - 5, (left[1] + front[1]) / 2 + z + 17],
    heightLabel: [right[0] + 13, right[1] + z / 2],
    heightLine: `M${right[0] + 6},${right[1]} v${z}`,
  };
}
