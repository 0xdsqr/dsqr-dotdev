import type { Object3D } from 'three'
import { type Cable, cables, hang, type Point } from './cables.ts'
import type { Led } from './leds.ts'
import { type Box, boxes, glow, toon } from './materials.ts'
import { ledColors, palette, trayCableColors } from './palette.ts'
import type { Random } from './random.ts'

const W = 0.6
const H = 2.1
const D = 1.05
const U = 0.0445

/** Racks stand on both sides of the aisle, fronts facing in, running away into the haze. */
export const AISLE_HALF_WIDTH = 2.1
const ROW_START = 2.9
const ROW_END = -11.5
const PITCH = 0.62

type Local = readonly [number, number, number]

interface Placement {
  readonly origin: readonly [number, number]
  readonly rotation: number
}

const place = ({ origin, rotation }: Placement, local: Local): readonly [number, number, number] => {
  const sin = Math.sin(rotation)
  const cos = Math.cos(rotation)
  return [origin[0] + local[0] * cos + local[2] * sin, local[1], origin[1] - local[0] * sin + local[2] * cos]
}

export interface Parts {
  readonly bodies: Array<Box>
  readonly trim: Array<Box>
  readonly servers: Array<Box>
  readonly drives: Array<Box>
  readonly strips: Array<Box>
  readonly leds: Array<Led>
  readonly cables: Array<Cable>
}

export const emptyParts = (): Parts => ({
  bodies: [],
  trim: [],
  servers: [],
  drives: [],
  strips: [],
  leds: [],
  cables: [],
})

/** Racks this close to the core get cable drops from the tray; further down they'd be noise. */
const PATCHED_FROM = -5.5

/** One rack: a cabinet, its front rails, and a randomly filled stack of servers with status lights. */
export const rack = (
  parts: Parts,
  at: Placement,
  random: Random,
  options: { readonly width?: number; readonly height?: number; readonly patched?: boolean } = {},
) => {
  const width = options.width ?? W
  const height = options.height ?? H
  const box = (local: Local, size: Local, color?: string): Box => ({
    position: place(at, local),
    size,
    rotationY: at.rotation,
    ...(color === undefined ? {} : { color }),
  })
  const front = D / 2

  parts.bodies.push(box([0, height / 2, 0], [width, height, D]))
  parts.trim.push(
    box([0, height + 0.02, 0], [width + 0.012, 0.04, D + 0.012]),
    box([-(width / 2 - 0.02), height / 2, front + 0.012], [0.04, height - 0.06, 0.024]),
    box([width / 2 - 0.02, height / 2, front + 0.012], [0.04, height - 0.06, 0.024]),
  )
  // A faint violet strip along the plinth: the cold aisle's glow.
  parts.strips.push(box([0, 0.03, front + 0.03], [width - 0.08, 0.012, 0.012]))

  const ports: Array<number> = []
  let y = 0.14
  const top = height - 0.12
  while (y < top) {
    const units = random.pick([1, 1, 1, 2, 2, 2, 4])
    const slab = units * U
    if (y + slab > top) break
    if (random.next() < 0.12) {
      y += U * random.pick([1, 2])
      continue
    }
    const center = y + slab / 2
    ports.push(center)
    parts.servers.push(
      box([0, center, front + 0.006], [width - 0.09, slab - 0.005, 0.022], random.pick(palette.server)),
    )
    const lights = 1 + Math.floor(random.next() * 3)
    for (let index = 0; index < lights; index++) {
      parts.leds.push({
        position: place(at, [
          -(width / 2) + 0.075 + index * 0.024,
          center + (units > 1 ? slab / 2 - U / 2 : 0),
          front + 0.019,
        ]),
        color: random.pick(ledColors),
        rate: random.next() < 0.35 ? 0 : random.range(0.3, 3.2),
        duty: random.range(0.25, 0.85),
        phase: random.next(),
        wake: random.range(0.15, 0.95),
      })
    }
    if (units >= 2) {
      const bays = units === 4 ? 12 : 8
      const bay = (width - 0.22) / bays
      for (let index = 0; index < bays; index++) {
        const x = -(width / 2) + 0.17 + bay * (index + 0.5)
        parts.drives.push(box([x, center, front + 0.02], [bay - 0.006, slab - 0.016, 0.006]))
        if (random.next() < 0.5) {
          parts.leds.push({
            position: place(at, [x, center - slab / 2 + 0.012, front + 0.024]),
            color: palette.teal,
            rate: random.range(2, 7),
            duty: random.range(0.1, 0.5),
            phase: random.next(),
            wake: random.range(0.2, 1),
          })
        }
      }
    }
    y += slab
  }

  // Drops from the overhead tray into the rack's roof.
  if (options.patched === true && random.next() < 0.55) {
    const strands = 1 + Math.floor(random.next() * 3)
    for (let strand = 0; strand < strands; strand++) {
      const x = random.range(-width / 2 + 0.1, width / 2 - 0.1)
      const z = random.range(-0.25, 0.15)
      const local = hang([x * 0.5, 2.6, z - 0.05], [x, height + 0.04, z], {
        sag: -0.03,
        bulge: [0, 0, 0.08],
        steps: 6,
      })
      parts.cables.push({
        points: local.map((point): Point => place(at, point)),
        radius: 0.011,
        color: random.pick(trayCableColors),
      })
    }
  }
}

/** Both rows of the aisle as a handful of instanced draws. */
export const rows = (
  random: Random,
): { readonly objects: ReadonlyArray<Object3D>; readonly leds: ReadonlyArray<Led> } => {
  const parts = emptyParts()
  for (let z = ROW_START; z > ROW_END; z -= PITCH) {
    const patched = z > PATCHED_FROM
    rack(parts, { origin: [-AISLE_HALF_WIDTH, z], rotation: Math.PI / 2 }, random, { patched })
    rack(parts, { origin: [AISLE_HALF_WIDTH, z], rotation: -Math.PI / 2 }, random, { patched })
  }
  return { objects: build(parts), leds: parts.leds }
}

export const build = (parts: Parts): ReadonlyArray<Object3D> => [
  ...boxes(parts.bodies, toon(palette.rack)),
  ...boxes(parts.trim, toon(palette.rackEdge)),
  ...boxes(parts.servers, toon('#ffffff')),
  ...boxes(parts.drives, toon(palette.bezel), { outlined: false }),
  ...boxes(parts.strips, glow(palette.violet, 0.55), { outlined: false }),
  ...cables(parts.cables),
]
