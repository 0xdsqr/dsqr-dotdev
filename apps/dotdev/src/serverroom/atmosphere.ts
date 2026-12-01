import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Color,
} from 'three'
import { type Cable, hang } from './cables.ts'
import { type Box, boxes, toon, unitBox } from './materials.ts'
import { cableColors, palette, trayCableColors } from './palette.ts'
import { AISLE_HALF_WIDTH } from './racks.ts'
import type { Random } from './random.ts'

const FLOOR_DEPTH = 32
const FLOOR_WIDTH = 9
const FLOOR_Z = -4
const TILE = 0.6

/** Raised floor tiles: a grid of seams, with perforated cold-aisle tiles down the middle. */
const floorTexture = () => {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')!
  context.fillStyle = palette.floor
  context.fillRect(0, 0, size, size)
  context.strokeStyle = palette.floorLine
  context.lineWidth = 6
  context.strokeRect(0, 0, size, size)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.repeat.set(FLOOR_WIDTH / TILE, FLOOR_DEPTH / TILE)
  texture.anisotropy = 8
  return texture
}

/** The cold aisle's perforated tiles: a grid of holes with cool air (and violet light) below. */
const ventTexture = () => {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')!
  context.fillStyle = palette.floor
  context.fillRect(0, 0, size, size)
  context.fillStyle = palette.vent
  for (let y = 22; y < size - 12; y += 18) {
    for (let x = 22; x < size - 12; x += 18) {
      context.beginPath()
      context.arc(x, y, 4.2, 0, Math.PI * 2)
      context.fill()
    }
  }
  context.strokeStyle = palette.floorLine
  context.lineWidth = 6
  context.strokeRect(0, 0, size, size)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.repeat.set(2, FLOOR_DEPTH / TILE)
  texture.anisotropy = 8
  return texture
}

const glowTexture = (inner: string, outer: string) => {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128)
  gradient.addColorStop(0, inner)
  gradient.addColorStop(1, outer)
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** Floor, walls, overhead trays and light strips, and the room's lights. */
export const shell = (random: Random) => {
  const group = new Group()

  const floorMaterial = toon('#ffffff')
  floorMaterial.map = floorTexture()
  const floor = new Mesh(new PlaneGeometry(FLOOR_WIDTH, FLOOR_DEPTH), floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.z = FLOOR_Z
  group.add(floor)

  const ventMaterial = toon('#ffffff', { emissive: '#140b2c' })
  ventMaterial.map = ventTexture()
  const vents = new Mesh(new PlaneGeometry(TILE * 2, FLOOR_DEPTH), ventMaterial)
  vents.rotation.x = -Math.PI / 2
  vents.position.set(0, 0.002, FLOOR_Z)
  group.add(vents)

  const wallMaterial = toon(palette.night)
  for (const side of [-1, 1]) {
    const wall = new Mesh(new PlaneGeometry(FLOOR_DEPTH, 4), wallMaterial)
    wall.rotation.y = (side * -Math.PI) / 2
    wall.position.set(side * 3.2, 2, FLOOR_Z)
    group.add(wall)
  }
  const back = new Mesh(new PlaneGeometry(FLOOR_WIDTH, 4), wallMaterial)
  back.position.set(0, 2, FLOOR_Z - FLOOR_DEPTH / 2 + 3.5)
  group.add(back)
  // The far wall glows, so the aisle reads as a long way down.
  const farGlow = new Mesh(
    new PlaneGeometry(7, 4.2),
    new MeshBasicMaterial({
      map: glowTexture('rgba(124, 92, 230, 0.75)', 'rgba(124, 92, 230, 0)'),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  )
  farGlow.position.set(0, 1.6, back.position.z + 0.05)
  group.add(farGlow)

  // Overhead ladder trays above each row, carrying bundles of colored cable.
  const trayParts: Array<Box> = []
  const trayLength = 15
  const trayZ = -4.3
  for (const side of [-1, 1]) {
    const x = side * (AISLE_HALF_WIDTH - 0.15)
    trayParts.push(
      { position: [x - 0.25, 2.62, trayZ], size: [0.03, 0.09, trayLength] },
      { position: [x + 0.25, 2.62, trayZ], size: [0.03, 0.09, trayLength] },
    )
    for (let z = trayZ + trayLength / 2; z > trayZ - trayLength / 2; z -= 0.45) {
      trayParts.push({ position: [x, 2.58, z], size: [0.5, 0.02, 0.03] })
    }
  }
  // A cross tray over the core, joining the two rows: the core's uplink hangs from it.
  const crossZ = -0.55
  trayParts.push(
    { position: [0, 3.0, crossZ - 0.22], size: [AISLE_HALF_WIDTH * 2 - 0.3, 0.08, 0.03] },
    { position: [0, 3.0, crossZ + 0.22], size: [AISLE_HALF_WIDTH * 2 - 0.3, 0.08, 0.03] },
  )
  for (let x = -AISLE_HALF_WIDTH + 0.3; x < AISLE_HALF_WIDTH - 0.2; x += 0.4) {
    trayParts.push({ position: [x, 2.97, crossZ], size: [0.03, 0.02, 0.44] })
  }
  for (const side of [-1, 1]) {
    // Hangers from the ceiling.
    trayParts.push({ position: [side * 1.2, 3.22, crossZ], size: [0.02, 0.46, 0.02] })
  }
  group.add(...boxes(trayParts, toon(palette.tray)))

  // Cables loose in the cross tray, and a few slung across the aisle further down.
  const slung: Array<Cable> = []
  for (let strand = 0; strand < 6; strand++) {
    const z = crossZ - 0.15 + strand * 0.06
    slung.push({
      points: hang([-AISLE_HALF_WIDTH + 0.15, 3.03, z], [AISLE_HALF_WIDTH - 0.15, 3.03, z], { sag: 0.035, steps: 10 }),
      radius: 0.018,
      color: trayCableColors[strand % trayCableColors.length]!,
    })
  }
  for (const [z, strands, sag] of [
    [-3.4, 3, 0.42],
    [-6.8, 2, 0.3],
    [-9.6, 3, 0.5],
  ] as const) {
    for (let strand = 0; strand < strands; strand++) {
      slung.push({
        points: hang(
          [-AISLE_HALF_WIDTH + 0.2, 2.64, z + strand * 0.07],
          [AISLE_HALF_WIDTH - 0.2, 2.64, z + strand * 0.05 + random.range(-0.05, 0.05)],
          { sag: sag + strand * 0.06, steps: 12 },
        ),
        radius: 0.02,
        color: trayCableColors[(strand + Math.round(-z)) % trayCableColors.length]!,
      })
    }
  }

  const cable = new CylinderGeometry(0.02, 0.02, trayLength, 6, 1)
  cable.rotateX(Math.PI / 2)
  const cableMesh = new InstancedMesh(cable, toon('#ffffff'), 2 * 9)
  const dummy = new Object3D()
  const tint = new Color()
  let index = 0
  for (const side of [-1, 1]) {
    const x = side * (AISLE_HALF_WIDTH - 0.15)
    for (let strand = 0; strand < 9; strand++) {
      dummy.position.set(
        x - 0.2 + (strand % 5) * 0.09 + random.range(-0.01, 0.01),
        2.61 + Math.floor(strand / 5) * 0.035,
        trayZ,
      )
      dummy.updateMatrix()
      cableMesh.setMatrixAt(index, dummy.matrix)
      cableMesh.setColorAt(index, tint.set(cableColors[strand % cableColors.length]!))
      index++
    }
  }
  group.add(cableMesh)

  // A dark ceiling, with light strips running above each row and receding with the aisle.
  const ceiling = new Mesh(new PlaneGeometry(FLOOR_WIDTH, FLOOR_DEPTH), wallMaterial)
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, 3.45, FLOOR_Z)
  group.add(ceiling)
  const strips: Array<{ readonly x: number; readonly z: number; readonly on: number }> = []
  for (let z = 1.5, row = 0; z > -12; z -= 2.6, row++) {
    for (const x of [-1.05, 1.05]) {
      // Near to far, each tube strikes a beat after the last, with a flicker as it catches.
      strips.push({ x, z, on: 0.35 + row * 0.16 + random.range(0, 0.08) })
    }
  }
  const stripMesh = new InstancedMesh(
    unitBox,
    new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    strips.length,
  )
  const dummy2 = new Object3D()
  strips.forEach((strip, index) => {
    dummy2.position.set(strip.x, 3.4, strip.z)
    dummy2.scale.set(0.07, 0.02, 1.9)
    dummy2.updateMatrix()
    stripMesh.setMatrixAt(index, dummy2.matrix)
  })
  group.add(stripMesh)
  const stripColor = new Color(palette.lavender)
  const stripTint = new Color()
  /** A failing tube far down the aisle: it stutters every few seconds. */
  const failing = strips.length - 3

  const hemisphere = new HemisphereLight(palette.sky, palette.ground, 1.5)
  const key = new DirectionalLight(palette.lavender, 1.3)
  key.position.set(1.5, 6, 4)
  const aisleLights = [2, -2.5, -7].map((z, index) => {
    const light = new PointLight(index === 1 ? palette.violet : palette.lavender, 7, 7, 1.5)
    light.position.set(0, 2.9, z)
    return light
  })
  const accents = [new PointLight(palette.teal, 1, 5, 1.8), new PointLight(palette.violet, 4, 5, 1.8)]
  accents[0]!.position.set(-1.4, 0.4, -3.5)
  accents[1]!.position.set(1.4, 0.4, 1.5)
  group.add(hemisphere, key, ...aisleLights, ...accents)

  const lights = [
    { light: hemisphere, full: hemisphere.intensity },
    { light: key, full: key.intensity },
    ...[...aisleLights, ...accents].map((light) => ({ light, full: light.intensity })),
  ]

  const brightness = (strip: (typeof strips)[number], index: number, time: number, still: boolean) => {
    if (still) return 1
    const since = time - strip.on
    if (since < 0) return 0.04
    // Striking: a few uneven blinks before it holds.
    if (since < 0.32) return Math.sin(since * 70 + index) > 0.1 ? 0.9 : 0.15
    if (index === failing) {
      const cycle = time % 7.3
      if (cycle > 6.6 && cycle < 7.1) return Math.sin(cycle * 55) > 0 ? 0.85 : 0.2
    }
    return 1
  }

  let settled = false
  return {
    group,
    cables: slung,
    /** Lights the room: tubes strike in turn down the aisle, and the room's light follows them. */
    update: (time: number, still: boolean) => {
      const level = still ? 1 : Math.min(Math.max((time - 0.3) / 1.9, 0), 1)
      for (const { light, full } of lights) light.intensity = full * (0.12 + 0.88 * level)
      if (settled && time % 7.3 < 6.5) return
      strips.forEach((strip, index) => {
        const value = brightness(strip, index, time, still)
        stripMesh.setColorAt(index, stripTint.copy(stripColor).multiplyScalar(value))
      })
      if (stripMesh.instanceColor !== null) stripMesh.instanceColor.needsUpdate = true
      settled = still || time > strips[strips.length - 1]!.on + 0.5
    },
  }
}

/** A soft round mote, so dust near the camera reads as dust and not as square pixels. */
const moteTexture = () => {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 32
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16)
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)')
  gradient.addColorStop(0.45, 'rgba(255, 255, 255, 0.35)')
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 32, 32)
  return new CanvasTexture(canvas)
}

/** Dust in the light: slow, faint, drifting up and swaying; none right in front of the camera. */
export const dust = (random: Random) => {
  const count = 200
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  for (let index = 0; index < count; index++) {
    positions.set([random.range(-1.6, 1.6), random.range(0.1, 3.1), random.range(-9, 2.2)], index * 3)
    seeds[index] = random.range(0, Math.PI * 2)
  }
  const geometry = new BufferGeometry()
  const attribute = new BufferAttribute(positions, 3)
  geometry.setAttribute('position', attribute)
  const points = new Points(
    geometry,
    new PointsMaterial({
      color: palette.lavender,
      map: moteTexture(),
      alphaTest: 0.01,
      size: 0.02,
      transparent: true,
      opacity: 0.55,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  return {
    points,
    update: (delta: number, time: number) => {
      for (let index = 0; index < count; index++) {
        const y = positions[index * 3 + 1]! + delta * 0.035
        positions[index * 3 + 1] = y > 3.1 ? 0.1 : y
        positions[index * 3] = positions[index * 3]! + Math.sin(time * 0.3 + seeds[index]!) * delta * 0.02
      }
      attribute.needsUpdate = true
    },
  }
}
