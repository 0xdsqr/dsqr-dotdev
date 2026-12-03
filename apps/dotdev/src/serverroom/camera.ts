import { MathUtils, type PerspectiveCamera, Vector3 } from 'three'
import { SCREEN } from './core.ts'

export type Shot = 'room' | 'console' | 'page'

export interface Pose {
  readonly position: Vector3
  readonly target: Vector3
}

const ROOM_TARGET = new Vector3(0, 1.36, -0.3)
/** How much of the core must stay in view on a narrow screen, in metres either side of center. */
const ROOM_HALF_WIDTH = 1.15

/** Wider on portrait screens, so phones still see down the aisle. */
export const fovFor = (aspect: number) => (aspect < 1 ? 50 : 40)

/** Standing in the aisle a few steps back, eyes level with the core's screen. */
export const roomPose = (aspect: number): Pose => {
  const halfFov = MathUtils.degToRad(fovFor(aspect) / 2)
  const distance = Math.max(4.6, ROOM_HALF_WIDTH / (Math.tan(halfFov) * aspect))
  return { position: new Vector3(0, 1.62, ROOM_TARGET.z + distance), target: ROOM_TARGET.clone() }
}

/** The fraction of the canvas the terminal's layout box covers, and where its center sits. */
export interface Frame {
  readonly width: number
  readonly centerX: number
  readonly centerY: number
}

/**
 * Square on to the monitor, at the distance where the glass is exactly as wide as the
 * terminal's layout box, shifted so the glass's center lands on the box's center. Here the
 * terminal's projection onto the glass is the identity, so its text is drawn untransformed.
 */
export const consolePose = (aspect: number, frame: Frame): Pose => {
  const halfFov = MathUtils.degToRad(fovFor(aspect) / 2)
  const visibleWidth = (distance: number) => 2 * distance * Math.tan(halfFov) * aspect
  const distance = SCREEN.width / (frame.width * visibleWidth(1))
  const width = visibleWidth(distance)
  const height = width / aspect
  const shiftX = (frame.centerX - 0.5) * width
  const shiftY = (0.5 - frame.centerY) * height
  const target = new Vector3(SCREEN.x - shiftX, SCREEN.y - shiftY, SCREEN.z)
  return { position: target.clone().setZ(SCREEN.z + distance), target }
}

/**
 * Through the glass: so close to the monitor that its glass covers the whole window, a
 * little past the edges either way. `glassHeight` is the glass's height after it pivoted to
 * the terminal's shape. This is where a page opens, out of the glass's own color.
 */
export const pagePose = (aspect: number, glassHeight: number): Pose => {
  const halfFov = MathUtils.degToRad(fovFor(aspect) / 2)
  const height = 2 * Math.tan(halfFov)
  const distance = Math.min(SCREEN.width / (height * aspect), glassHeight / height) * 0.9
  const target = new Vector3(SCREEN.x, SCREEN.y, SCREEN.z)
  return { position: target.clone().setZ(SCREEN.z + distance), target }
}

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export const apply = (camera: PerspectiveCamera, pose: Pose) => {
  camera.position.copy(pose.position)
  camera.lookAt(pose.target)
}

export const blend = (from: Pose, to: Pose, t: number): Pose => ({
  position: from.position.clone().lerp(to.position, t),
  target: from.target.clone().lerp(to.target, t),
})
