import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { type Cable, hang } from './cables.ts'
import type { Led } from './leds.ts'
import { boxes, glow, toon } from './materials.ts'
import { palette } from './palette.ts'
import type { Random } from './random.ts'

/**
 * The monitor's glass in world units, at its landscape shape. The terminal is framed to
 * cover exactly this; on a portrait screen the monitor pivots taller (see `setAspect`).
 */
export const SCREEN = { x: 0, y: 1.48, z: 0.66, width: 0.74, height: 0.46 } as const

const WIDTH = 0.92
const BODY_Z = -0.4
const FRONT = BODY_Z + 0.55

const halo = () => {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128)
  gradient.addColorStop(0, 'rgba(167, 139, 250, 0.5)')
  gradient.addColorStop(0.4, 'rgba(139, 92, 246, 0.16)')
  gradient.addColorStop(1, 'rgba(139, 92, 246, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** Where each character sits on the core's keyboard, so typing presses the right key. */
const LAYOUT = ['1234567890-=', 'qwertyuiop[]', "asdfghjkl;'\\", 'zxcvbnm,./  ']
const COLUMNS = 14
const ROWS = 4
const KEY = 0.047

const keyboard = () => {
  const items = []
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      items.push({
        position: [-((COLUMNS - 1) / 2) * KEY + column * KEY, 1.082, FRONT + 0.22 + row * KEY] as const,
        size: [0.038, 0.014, 0.038] as const,
        color: palette.keycap,
      })
    }
  }
  // Flat and tinted per key: at rest the keycap's own dark color, pressed a violet glow the
  // bloom picks up. Lit shading would swallow the glow in the tray's shadow.
  const mesh = boxes(items, glow('#ffffff'), { outlined: false })[0]!
  const capColor = new Color(palette.keycap)
  const litColor = new Color(palette.lavender).multiplyScalar(1.6)
  const tint = new Color()
  const rest = items.map((_, index) => {
    const matrix = new Matrix4()
    mesh.getMatrixAt(index, matrix)
    return matrix
  })
  const pressedAt = new Float64Array(items.length).fill(Number.NEGATIVE_INFINITY)
  const down = new Matrix4()
  const position = new Vector3()
  const live = new Set<number>()

  const indexFor = (key: string, random: () => number) => {
    if (key === ' ') return 3 * COLUMNS + 4 + Math.floor(random() * 5)
    if (key === 'Enter') return 2 * COLUMNS + 13
    if (key === 'Backspace') return COLUMNS - 1
    const lower = key.toLowerCase()
    for (let row = 0; row < LAYOUT.length; row++) {
      const column = LAYOUT[row]!.indexOf(lower)
      if (column >= 0 && lower !== ' ') return row * COLUMNS + column + 1
    }
    return Math.floor(random() * items.length)
  }

  return {
    mesh,
    press: (key: string, now: number) => {
      const index = indexFor(key, Math.random)
      pressedAt[index] = now
      live.add(index)
    },
    /** Pressed keys sink, light up, and spring back and fade over 700ms. */
    update: (now: number) => {
      if (live.size === 0) return
      for (const index of live) {
        const age = (now - pressedAt[index]!) / 700
        if (age >= 1) {
          mesh.setMatrixAt(index, rest[index]!)
          mesh.setColorAt(index, capColor)
          live.delete(index)
          continue
        }
        const travel = Math.max(0, 1 - age * 5) ** 2
        down.copy(rest[index]!).setPosition(position.setFromMatrixPosition(rest[index]!).setY(1.082 - 0.011 * travel))
        mesh.setMatrixAt(index, down)
        mesh.setColorAt(index, tint.copy(capColor).lerp(litColor, (1 - age) ** 2))
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true
    },
  }
}

/**
 * The core: the one server in the middle of the aisle, with a monitor on an arm and a
 * keyboard on a tray. It is the site's front door, so it is wider than its neighbours,
 * trimmed in violet, lit by its own screen, and fed from the ceiling by a bundle of cable.
 */
export const core = (random: Random) => {
  const group = new Group()
  const leds: Array<Led> = []

  group.add(
    ...boxes(
      [
        { position: [0, 1.2, BODY_Z], size: [WIDTH, 2.4, 1.1] },
        // The arm out to the monitor, and the keyboard tray.
        { position: [0, 1.34, (FRONT + SCREEN.z) / 2 - 0.04], size: [0.08, 0.05, SCREEN.z - FRONT - 0.04] },
        { position: [0, 1.06, FRONT + 0.3], size: [COLUMNS * KEY + 0.08, 0.026, 0.3] },
      ],
      toon(palette.core),
    ),
    ...boxes(
      [
        { position: [0, 2.42, BODY_Z], size: [WIDTH + 0.04, 0.05, 1.14] },
        { position: [0, 0.03, BODY_Z], size: [WIDTH + 0.04, 0.06, 1.14] },
        { position: [-(WIDTH / 2 - 0.04), 1.2, FRONT + 0.012], size: [0.04, 2.3, 0.025] },
        { position: [WIDTH / 2 - 0.04, 1.2, FRONT + 0.012], size: [0.04, 2.3, 0.025] },
      ],
      toon(palette.coreTrim),
    ),
    // Violet light along the core's front edges and crown.
    ...boxes(
      [
        { position: [-(WIDTH / 2 - 0.075), 1.2, FRONT + 0.02], size: [0.014, 2.24, 0.01] },
        { position: [WIDTH / 2 - 0.075, 1.2, FRONT + 0.02], size: [0.014, 2.24, 0.01] },
        { position: [0, 2.39, FRONT + 0.02], size: [WIDTH - 0.12, 0.014, 0.01] },
      ],
      glow(palette.violet),
      { outlined: false },
    ),
  )

  // Blade servers standing upright, in a chassis above the monitor and one below the tray.
  const blades = []
  const count = 14
  const pitch = (WIDTH - 0.24) / count
  for (const base of [0.22, 1.72]) {
    for (let index = 0; index < count; index++) {
      const x = -(WIDTH - 0.24) / 2 + pitch * (index + 0.5)
      blades.push({
        position: [x, base + 0.26, FRONT + 0.006] as const,
        size: [pitch - 0.009, 0.48, 0.024] as const,
        color: random.pick(palette.server),
      })
      leds.push({
        position: [x, base + 0.46, FRONT + 0.02],
        color: random.pick([palette.violet, palette.lavender, palette.teal]),
        rate: random.range(0.6, 2.4),
        duty: random.range(0.3, 0.8),
        phase: random.next(),
        wake: random.range(0.05, 0.5),
      })
    }
  }
  group.add(...boxes(blades, toon('#ffffff')))

  const keys = keyboard()
  group.add(keys.mesh)

  // The monitor pivots about its center, so it can stand taller on a portrait screen.
  const monitor = new Group()
  monitor.position.set(SCREEN.x, SCREEN.y, SCREEN.z)
  monitor.add(
    ...boxes(
      [
        { position: [0, 0, -0.022], size: [SCREEN.width + 0.04, SCREEN.height + 0.04, 0.04] },
        { position: [0, 0, -0.06], size: [SCREEN.width * 0.8, SCREEN.height * 0.8, 0.05] },
      ],
      // Flat, not lit: the screen's own light sits right in front of it and would wash it out.
      new MeshBasicMaterial({ color: palette.bezelFrame }),
    ),
  )
  const glass = new Mesh(
    new PlaneGeometry(SCREEN.width, SCREEN.height),
    new MeshBasicMaterial({ color: palette.screen }),
  )
  monitor.add(glass)
  group.add(monitor)

  const spill = new Mesh(
    new PlaneGeometry(2.6, 1.9),
    new MeshBasicMaterial({
      map: halo(),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  spill.position.set(SCREEN.x, SCREEN.y - 0.05, FRONT + 0.03)
  group.add(spill)

  const light = new PointLight(palette.lavender, 3.2, 4.5, 1.6)
  light.position.set(SCREEN.x, SCREEN.y, SCREEN.z + 0.6)
  group.add(light)
  const baseLight = light.intensity

  // The core's uplink: a bundle dropping from the cross tray into its crown.
  const uplink: Array<Cable> = []
  for (let strand = 0; strand < 5; strand++) {
    const x = -0.2 + strand * 0.1
    const z = BODY_Z - 0.15 + (strand % 2) * 0.12
    uplink.push({
      points: hang([x * 1.4, 3.0, z - 0.1], [x, 2.45, z], { sag: -0.02, bulge: [0, 0, 0.12], steps: 6 }),
      radius: 0.022,
      color: strand === 2 ? palette.teal : strand % 2 === 0 ? palette.lavender : palette.violet,
    })
  }

  let flash = 0
  let hovered = false
  const corner = new Vector3()
  const glassCorners = [
    [-SCREEN.width / 2, SCREEN.height / 2],
    [SCREEN.width / 2, SCREEN.height / 2],
    [SCREEN.width / 2, -SCREEN.height / 2],
    [-SCREEN.width / 2, -SCREEN.height / 2],
  ] as const
  return {
    group,
    leds,
    cables: uplink,
    keys,
    /** Pivots the monitor to the terminal's shape: height over width. */
    setAspect: (aspect: number) => {
      monitor.scale.y = aspect / (SCREEN.height / SCREEN.width)
    },
    /** What a click must hit to walk up to the screen: the core and everything on it. */
    targets: group.children.filter((child) => child !== spill && child !== light),
    /** The glass's corners in world space (top left, top right, bottom right, bottom left). */
    corners: (out: Array<Vector3>) => {
      monitor.updateWorldMatrix(true, false)
      glassCorners.forEach(([x, y], index) => {
        out[index] = (out[index] ?? new Vector3()).copy(corner.set(x, y, 0.001).applyMatrix4(monitor.matrixWorld))
      })
      return out
    },
    /** The screen and its light come up a little while the pointer is over the core. */
    hover: (on: boolean) => {
      hovered = on
    },
    /** The screen brightens a touch with each keystroke, then settles. */
    typed: (now: number) => {
      flash = now
    },
    update: (now: number, power: number) => {
      const recent = Math.max(0, 1 - (now - flash) / 180)
      light.intensity = baseLight * (0.2 + 0.8 * power) * (hovered ? 1.35 : 1) + recent * 0.9
      keys.update(now)
    },
  }
}
