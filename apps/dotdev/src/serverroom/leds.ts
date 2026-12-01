import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three'
import { unitBox } from './materials'

export interface Led {
  readonly position: readonly [number, number, number]
  readonly color: string
  /** Blinks per second; 0 stays lit. */
  readonly rate: number
  /** The share of each blink that the LED is on. */
  readonly duty: number
  readonly phase: number
  /** When the LED first lights during the power-on sweep, from 0 to 1. */
  readonly wake: number
}

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  attribute vec3 aColor;
  attribute vec4 aBlink; // rate, duty, phase, wake
  uniform float uTime;
  uniform float uPower;
  uniform float uSteady;
  varying vec3 vColor;
  varying float vLit;
  void main() {
    float awake = step(aBlink.w, uPower);
    float cycle = fract(uTime * aBlink.x + aBlink.z);
    float blink = aBlink.x == 0.0 ? 1.0 : step(cycle, aBlink.y);
    vLit = awake * mix(blink, 1.0, uSteady);
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const fragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  varying vec3 vColor;
  varying float vLit;
  void main() {
    vec3 off = vColor * 0.12;
    gl_FragColor = vec4(mix(off, vColor * 1.6, vLit), 1.0);
    #include <fog_fragment>
  }
`

/** Status lights on every server: one draw call, blinking on the GPU. */
export const leds = (items: ReadonlyArray<Led>) => {
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    fog: true,
    toneMapped: false,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      { uTime: { value: 0 }, uPower: { value: 0 }, uSteady: { value: 0 } },
    ]),
  })
  const mesh = new InstancedMesh(unitBox, material, items.length)
  const colors = new Float32Array(items.length * 3)
  const blinks = new Float32Array(items.length * 4)
  const dummy = new Object3D()
  const color = new Color()
  items.forEach((led, index) => {
    dummy.position.set(...led.position)
    dummy.scale.set(0.014, 0.01, 0.006)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
    color.set(led.color).toArray(colors, index * 3)
    blinks.set([led.rate, led.duty, led.phase, led.wake], index * 4)
  })
  mesh.geometry = unitBox.clone()
  mesh.geometry.setAttribute('aColor', new InstancedBufferAttribute(colors, 3))
  mesh.geometry.setAttribute('aBlink', new InstancedBufferAttribute(blinks, 4))
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
  return {
    mesh,
    /** `power` sweeps 0 → 1 as the room switches on; `steady` stops blinking for reduced motion. */
    update: (time: number, power: number, steady: boolean) => {
      material.uniforms['uTime']!.value = time
      material.uniforms['uPower']!.value = power
      material.uniforms['uSteady']!.value = steady ? 1 : 0
    },
  }
}
