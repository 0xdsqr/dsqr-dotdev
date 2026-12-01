import {
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  PointLight,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three'
import type { Led } from './leds.ts'
import { palette } from './palette.ts'
import type { Random } from './random.ts'

/** The unlucky rack: right-hand row, ten slots down, front facing the aisle. */
export const SMOKER = { x: 1.56, top: 2.1, z: 2.9 - 0.62 * 9 } as const

const COUNT = 110
const LIFE = 6.5

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  attribute float aAge;
  uniform float uScale;
  varying float vAge;
  void main() {
    vAge = aAge;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    // Puffs swell as they rise, and shrink with distance like everything else.
    gl_PointSize = uScale * (0.14 + aAge * 0.7) / -mvPosition.z;
    #include <fog_vertex>
  }
`

const fragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 uColor;
  varying float vAge;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = pow(smoothstep(0.5, 0.0, d), 1.6);
    // In fast, out slow: a puff appears, then thins away.
    float alpha = soft * smoothstep(0.0, 0.15, vAge) * pow(1.0 - vAge, 1.4) * 0.16;
    gl_FragColor = vec4(uColor, alpha);
    #include <fog_fragment>
  }
`

/**
 * A server quietly on fire: soft puffs from its roof and front, drifting up and into the
 * aisle, a warm flicker on its face, and status lights blinking amber. Nobody is coming.
 */
export const smoke = (random: Random) => {
  const positions = new Float32Array(COUNT * 3)
  const ages = new Float32Array(COUNT)
  const seeds = Array.from({ length: COUNT }, () => ({
    start: random.next() * LIFE,
    drift: random.range(-0.5, 0.5),
    // Most smoke leaves the roof; some seeps out of the front vents.
    vent: random.next() < 0.3,
  }))
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(positions, 3)
  const age = new BufferAttribute(ages, 1)
  geometry.setAttribute('position', position)
  geometry.setAttribute('aAge', age)
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      { uColor: { value: new Color('#8f86ad') }, uScale: { value: 900 } },
    ]),
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false

  const glow = new PointLight(palette.orange, 0, 1.6, 2)
  glow.position.set(SMOKER.x - 0.25, 1.5, SMOKER.z)

  // Status lights down the front, all blinking amber, all at once.
  const leds: Array<Led> = Array.from({ length: 6 }, (_, index) => ({
    position: [SMOKER.x - 0.022, 0.5 + index * 0.26, SMOKER.z + 0.22],
    color: palette.orange,
    rate: 4.5,
    duty: 0.5,
    phase: 0,
    wake: 0.4,
  }))

  return {
    points,
    glow,
    leds,
    /** Moves every puff along its life; `still` freezes them where they are. */
    update: (time: number, still: boolean) => {
      for (let index = 0; index < COUNT; index++) {
        const seed = seeds[index]!
        const t = ((time + seed.start) % LIFE) / LIFE
        ages[index] = t
        const rise = t * 1.25
        const curl = Math.sin(time * 0.7 + seed.start * 3) * 0.06 * t
        const x = SMOKER.x - 0.05 - t * 0.35 + curl
        const y = seed.vent ? 1.45 + rise * 0.9 : SMOKER.top + 0.02 + rise
        const z = SMOKER.z + seed.drift * 0.25 + t * seed.drift * 0.3
        positions.set([x, y, z], index * 3)
      }
      position.needsUpdate = true
      age.needsUpdate = true
      glow.intensity = still ? 0.6 : 0.5 + Math.sin(time * 13) * 0.18 + Math.sin(time * 5.3) * 0.12
    },
  }
}
