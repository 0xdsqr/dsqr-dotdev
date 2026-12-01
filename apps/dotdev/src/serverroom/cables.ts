import {
  BackSide,
  BufferAttribute,
  type BufferGeometry,
  CatmullRomCurve3,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  TubeGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { gradient, OUTLINE } from './materials.ts'
import { palette } from './palette.ts'

export type Point = readonly [number, number, number]

export interface Cable {
  readonly points: ReadonlyArray<Point>
  readonly radius: number
  readonly color: string
}

/**
 * A cable hung between two points: it sags by `sag` at the middle, and `bulge` pushes the
 * middle out along a direction (a patch cable loops forward, off the rack's face).
 */
export const hang = (
  from: Point,
  to: Point,
  options: { readonly sag: number; readonly bulge?: Point; readonly steps?: number },
): ReadonlyArray<Point> => {
  const steps = options.steps ?? 8
  const bulge = options.bulge ?? [0, 0, 0]
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps
    const lift = 4 * t * (1 - t)
    return [
      from[0] + (to[0] - from[0]) * t + bulge[0] * lift,
      from[1] + (to[1] - from[1]) * t - options.sag * lift + bulge[1] * lift,
      from[2] + (to[2] - from[2]) * t + bulge[2] * lift,
    ] as const
  })
}

const tube = (cable: Cable, radius: number, tint: Color | undefined) => {
  const curve = new CatmullRomCurve3(cable.points.map((point) => new Vector3(...point)))
  const segments = Math.max(8, Math.round(curve.getLength() * 18))
  const geometry = new TubeGeometry(curve, segments, radius, 6, false)
  geometry.deleteAttribute('uv')
  if (tint !== undefined) {
    const count = geometry.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let index = 0; index < count; index++) tint.toArray(colors, index * 3)
    geometry.setAttribute('color', new BufferAttribute(colors, 3))
  }
  return geometry
}

/**
 * Every cable in the room as two draws: the cables, cel-shaded in their own colors, and
 * their ink outlines, as the back faces of slightly fatter tubes.
 */
export const cables = (items: ReadonlyArray<Cable>) => {
  if (items.length === 0) return []
  const color = new Color()
  const bodies: Array<BufferGeometry> = []
  const hulls: Array<BufferGeometry> = []
  for (const item of items) {
    bodies.push(tube(item, item.radius, color.set(item.color)))
    hulls.push(tube(item, item.radius + OUTLINE * 0.7, undefined))
  }
  const body = new Mesh(
    mergeGeometries(bodies),
    new MeshToonMaterial({ color: '#ffffff', vertexColors: true, gradientMap: gradient }),
  )
  const hull = new Mesh(mergeGeometries(hulls), new MeshBasicMaterial({ color: palette.ink, side: BackSide }))
  for (const geometry of [...bodies, ...hulls]) geometry.dispose()
  return [body, hull]
}
