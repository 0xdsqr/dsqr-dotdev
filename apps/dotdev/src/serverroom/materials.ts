import {
  BackSide,
  BoxGeometry,
  Color,
  DataTexture,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  Quaternion,
  RedFormat,
  Vector3,
} from 'three'
import { palette } from './palette'

/**
 * Cel shading: three flat bands of light instead of a smooth falloff. With the ink outlines
 * below, this gives the room its drawn, animated look rather than a photographic one.
 */
export const gradient = (() => {
  const texture = new DataTexture(new Uint8Array([70, 150, 255]), 3, 1, RedFormat)
  texture.minFilter = NearestFilter
  texture.magFilter = NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
})()

export const toon = (
  color: string,
  options: { readonly emissive?: string; readonly emissiveIntensity?: number } = {},
) =>
  new MeshToonMaterial({
    color,
    gradientMap: gradient,
    emissive: options.emissive ?? '#000000',
    emissiveIntensity: options.emissiveIntensity ?? 1,
  })

/** Unlit and bright: light strips, glowing trim, the screen. */
export const glow = (color: string, opacity = 1) =>
  new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false })

/** The ink line around shapes: the back faces of a slightly larger copy, drawn flat and dark. */
export const outline = new MeshBasicMaterial({ color: palette.ink, side: BackSide })

/** World-space outline width. Lines thin out with distance, like a pen drawing. */
export const OUTLINE = 0.012

export const unitBox = new BoxGeometry(1, 1, 1)

export interface Box {
  readonly position: readonly [number, number, number]
  readonly size: readonly [number, number, number]
  readonly rotationY?: number
  readonly color?: string
}

const dummy = new Object3D()
const scratch = new Matrix4()
const axisY = new Vector3(0, 1, 0)

/**
 * Many boxes of one material as a single instanced draw, with an inked outline instance
 * for each. Per-box `color` tints the material (instance colors multiply it).
 */
export const boxes = (
  items: ReadonlyArray<Box>,
  material: MeshToonMaterial | MeshBasicMaterial,
  options: { readonly outlined?: boolean } = {},
) => {
  const mesh = new InstancedMesh(unitBox, material, items.length)
  const outlined = options.outlined !== false
  const hull = outlined ? new InstancedMesh(unitBox, outline, items.length) : undefined
  const tint = new Color()
  items.forEach((item, index) => {
    dummy.position.set(...item.position)
    dummy.quaternion.setFromAxisAngle(axisY, item.rotationY ?? 0)
    dummy.scale.set(...item.size)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
    if (item.color !== undefined) mesh.setColorAt(index, tint.set(item.color))
    if (hull !== undefined) {
      dummy.scale.set(item.size[0] + OUTLINE * 2, item.size[1] + OUTLINE * 2, item.size[2] + OUTLINE * 2)
      dummy.updateMatrix()
      hull.setMatrixAt(index, scratch.copy(dummy.matrix))
    }
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
  hull?.computeBoundingSphere()
  return hull === undefined ? [mesh] : [mesh, hull]
}

export const quaternionY = (angle: number) => new Quaternion().setFromAxisAngle(axisY, angle)
