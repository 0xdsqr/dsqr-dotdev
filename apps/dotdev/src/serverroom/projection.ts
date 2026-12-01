/**
 * The CSS transform that lays an element's box onto a quadrilateral: a projective map
 * (homography) from the box's corners to the four points, as a `matrix3d`. Browsers
 * hit-test transformed elements exactly, so links and inputs keep working wherever the
 * box lands. Corners go top left, top right, bottom right, bottom left, in pixels
 * relative to the box's own top-left corner.
 */
export const projectBox = (
  width: number,
  height: number,
  corners: ReadonlyArray<readonly [number, number]>,
): string => {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners as [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ]
  // Heckbert's unit square → quad, then scaled to the box.
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const sx = x0 - x1 + x2 - x3
  const sy = y0 - y1 + y2 - y3
  const det = dx1 * dy2 - dx2 * dy1
  const g = det === 0 ? 0 : (sx * dy2 - dx2 * sy) / det
  const h = det === 0 ? 0 : (dx1 * sy - sx * dy1) / det
  const a = x1 - x0 + g * x1
  const b = x3 - x0 + h * x3
  const d = y1 - y0 + g * y1
  const e = y3 - y0 + h * y3
  const values = [a / width, d / width, 0, g / width, b / height, e / height, 0, h / height, 0, 0, 1, 0, x0, y0, 0, 1]
  return `matrix3d(${values.map((value) => (Math.abs(value) < 1e-9 ? 0 : Number(value.toPrecision(9)))).join(',')})`
}

/** Whether the corners sit within a fraction of a pixel of the untransformed box. */
export const isIdentity = (
  width: number,
  height: number,
  corners: ReadonlyArray<readonly [number, number]>,
  tolerance = 0.35,
) => {
  const box = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ] as const
  return corners.every(
    ([x, y], index) => Math.abs(x - box[index]![0]) <= tolerance && Math.abs(y - box[index]![1]) <= tolerance,
  )
}
