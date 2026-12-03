import {
  Color,
  FogExp2,
  type Material,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { dust, shell } from './atmosphere.ts'
import { cables } from './cables.ts'
import {
  apply,
  blend,
  consolePose,
  easeInOut,
  type Frame,
  fovFor,
  type Pose,
  pagePose,
  roomPose,
  type Shot,
} from './camera.ts'
import { core, SCREEN } from './core.ts'
import { leds } from './leds.ts'
import { palette } from './palette.ts'
import { isIdentity, projectBox } from './projection.ts'
import { rows } from './racks.ts'
import { seeded } from './random.ts'
import { smoke } from './smoke.ts'

export interface ServerRoomOptions {
  readonly shot: Shot
  readonly reducedMotion: boolean
}

export interface ServerRoom {
  readonly update: (options: ServerRoomOptions) => void
  readonly dispose: () => void
}

/** How long a walk between the aisle and the screen takes, a push through the glass, and the first pull back. */
const MOVE_SECONDS = 1.4
const PUSH_SECONDS = 0.8
const REVEAL_SECONDS = 2.6
const REVEAL_DELAY = 0.2
const CLICK_SLOP = 6

/** Throws when the browser can't give us WebGL; the caller leaves the terminal on its own. */
export const createServerRoom = (
  canvas: HTMLCanvasElement,
  initial: ServerRoomOptions,
  events: { readonly picked: () => void; readonly left: () => void; readonly lost: () => void },
): ServerRoom => {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setClearColor(palette.fog)

  const scene = new Scene()
  scene.background = new Color(palette.fog)
  scene.fog = new FogExp2(palette.fog, 0.07)

  const random = seeded(0xd5_9e)
  const racks = rows(random)
  const machine = core(random)
  const room = shell(random)
  const motes = dust(random)
  const fire = smoke(random)
  const lights = leds([...racks.leds, ...machine.leds, ...fire.leds])
  scene.add(
    room.group,
    ...racks.objects,
    machine.group,
    motes.points,
    fire.points,
    fire.glow,
    lights.mesh,
    ...cables([...machine.cables, ...room.cables]),
  )

  const camera = new PerspectiveCamera(40, 1, 0.05, 60)
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  // Bloom only catches what glows: LEDs, the ceiling tubes, the trim and the screen's spill.
  composer.addPass(new UnrealBloomPass(new Vector2(256, 256), 0.35, 0.3, 0.8))
  composer.addPass(new OutputPass())

  // The screen is HTML the room owns (the terminal fills it). Its layout box is where it sits
  // at the console; every frame it is projected onto the glass from wherever the camera is.
  const screen = canvas.parentElement?.querySelector<HTMLElement>('[data-room-screen]') ?? null
  let box = { left: 0, top: 0, width: 1, height: 1 }

  let options = initial
  let aspect = 1
  let frame: Frame = { width: 0.6, centerX: 0.5, centerY: 0.5 }
  let glassHeight: number = SCREEN.height
  const poseFor = (shot: Shot): Pose =>
    shot === 'room' ? roomPose(aspect) : shot === 'page' ? pagePose(aspect, glassHeight) : consolePose(aspect, frame)

  /** Reads the terminal's untransformed box; offsets ignore transforms, unlike client rects. */
  const measure = () => {
    if (screen === null || canvas.clientWidth === 0) return
    box = {
      left: screen.offsetLeft,
      top: screen.offsetTop,
      width: screen.offsetWidth,
      height: screen.offsetHeight,
    }
    frame = {
      width: box.width / canvas.clientWidth,
      centerX: (box.left + box.width / 2) / canvas.clientWidth,
      centerY: (box.top + box.height / 2) / canvas.clientHeight,
    }
    machine.setAspect(box.height / box.width)
    glassHeight = (SCREEN.width * box.height) / box.width
  }

  // The first frame matches what the server rendered: the terminal at the console pose, or an
  // open page, which is the glass up close. On the home page the camera then pulls back to
  // reveal the room around it.
  const opensOn: Shot = initial.shot === 'page' ? 'page' : 'console'
  let from: Pose | undefined
  let movedAt = 0
  let moveSeconds = REVEAL_SECONDS

  const resize = () => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width === 0 || height === 0) return
    const ratio = Math.min(window.devicePixelRatio, 1.5)
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    composer.setPixelRatio(ratio)
    composer.setSize(width, height)
    aspect = width / height
    camera.aspect = aspect
    camera.fov = fovFor(aspect)
    camera.updateProjectionMatrix()
    measure()
    schedule()
  }

  // Pointer: the view leans with it in the aisle; a click on the core walks up to the screen,
  // and a click on the room walks back.
  const pointer = new Vector2()
  const lean = new Vector2()
  const raycaster = new Raycaster()
  let hovering = false
  let pressed: { readonly x: number; readonly y: number } | undefined
  const toNdc = (event: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect()
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    )
  }
  const hitsCore = () => {
    raycaster.setFromCamera(pointer, camera)
    return raycaster.intersectObjects(machine.targets, false).length > 0
  }
  const setHover = (on: boolean) => {
    if (on === hovering) return
    hovering = on
    canvas.style.cursor = on ? 'pointer' : ''
    machine.hover(on)
  }
  const onMove = (event: PointerEvent) => {
    toNdc(event)
    if (event.pointerType === 'touch') return
    setHover(options.shot === 'room' && hitsCore())
  }
  const onDown = (event: PointerEvent) => {
    pressed = { x: event.clientX, y: event.clientY }
  }
  const onUp = (event: PointerEvent) => {
    const start = pressed
    pressed = undefined
    if (start === undefined || Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLOP) return
    // In the aisle the whole room is the way in. At the screen a click beside it steps back,
    // but not a tap: on touch the way out is the terminal's own button, never a stray thumb.
    if (options.shot === 'room') events.picked()
    else if (options.shot === 'console' && event.pointerType !== 'touch') events.left()
  }
  const onLost = (event: Event) => {
    event.preventDefault()
    events.lost()
  }
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('webglcontextlost', onLost)

  // Typing at the terminal presses keys on the core's keyboard and brightens its screen.
  const onKey = (event: KeyboardEvent) => {
    if (!(event.target instanceof Element) || event.target.closest('[data-room-screen]') === null) return
    if (event.metaKey || event.ctrlKey || event.repeat) return
    const now = performance.now()
    machine.keys.press(event.key, now)
    machine.typed(now)
    schedule()
  }
  document.addEventListener('keydown', onKey)

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  if (screen !== null) resizeObserver.observe(screen)

  // Only draw while the room is on screen and the tab is visible.
  let visible = true
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true
    schedule()
  })
  intersection.observe(canvas)
  const onVisibility = () => schedule()
  document.addEventListener('visibilitychange', onVisibility)

  const corners: Array<Vector3> = []
  const projected = new Vector3()
  let lastTransform = ''
  /** Lays the screen onto the glass as the camera sees it now. */
  const project = () => {
    if (screen === null) return
    camera.updateMatrixWorld()
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const quad = machine.corners(corners).map((corner): readonly [number, number] => {
      projected.copy(corner).project(camera)
      return [(projected.x * 0.5 + 0.5) * width - box.left, (-projected.y * 0.5 + 0.5) * height - box.top]
    })
    // At the console the projection is the identity: leave the text untransformed and crisp.
    const transform = isIdentity(box.width, box.height, quad) ? 'none' : projectBox(box.width, box.height, quad)
    if (transform !== lastTransform) {
      screen.style.transform = transform
      lastTransform = transform
    }
  }

  const started = performance.now()
  let last = started
  let frameId = 0

  const render = (now: number) => {
    frameId = 0
    const delta = Math.min((now - last) / 1000, 0.1)
    last = now
    const time = (now - started) / 1000
    const still = options.reducedMotion

    room.update(time, still)
    lights.update(time, still ? 1 : Math.min(time / 3, 1), still)
    machine.update(now, still ? 1 : Math.min(time / 2.4, 1))
    if (!still) motes.update(delta, time)
    fire.update(still ? 2 : time, still)

    const goal = poseFor(options.shot)
    const start = from ?? poseFor(opensOn)
    const delay = from === undefined ? REVEAL_DELAY : 0
    const progress = still ? 1 : Math.min(Math.max((now - movedAt) / 1000 - delay, 0) / moveSeconds, 1)
    const settle = easeInOut(progress)
    const pose = blend(start, goal, settle)
    if (options.shot === 'room' && !still) {
      // A slow sway, as if standing there; the pointer leans the view a little.
      lean.lerp(pointer, 1 - Math.exp(-delta * 2.5))
      pose.position.x += (Math.sin(time * 0.21) * 0.12 + lean.x * 0.3) * settle
      pose.position.y += (Math.sin(time * 0.33) * 0.03 + lean.y * 0.12) * settle
    }
    apply(camera, pose)
    project()
    composer.render(delta)
    // Held still, the room draws only while the camera moves, or when something asks again.
    // Behind an open page nothing shows, so it rests once the push is done.
    const hidden = options.shot === 'page' && progress >= 1
    if ((!still && !hidden) || progress < 1) schedule()
  }

  function schedule() {
    if (frameId !== 0 || !visible || document.hidden) return
    frameId = requestAnimationFrame(render)
  }

  resize()
  movedAt = performance.now()

  return {
    update: (next) => {
      if (next.shot !== options.shot) {
        // Start the walk from wherever the camera is now, so a quick reversal stays smooth.
        from = { position: camera.position.clone(), target: currentTarget() }
        movedAt = performance.now()
        moveSeconds = next.shot === 'page' || options.shot === 'page' ? PUSH_SECONDS : MOVE_SECONDS
        if (next.shot === 'console') setHover(false)
      }
      options = next
      schedule()
    },
    dispose: () => {
      if (frameId !== 0) cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      intersection.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('keydown', onKey)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.style.cursor = ''
      if (screen !== null) screen.style.transform = ''
      disposeTree(scene)
      composer.dispose()
      renderer.dispose()
    },
  }

  function currentTarget() {
    return camera
      .getWorldDirection(new Vector3())
      .multiplyScalar(camera.position.distanceTo(poseFor(options.shot).target))
      .add(camera.position)
  }
}

const disposeTree = (root: Object3D) => {
  const materials = new Set<Material>()
  root.traverse((object) => {
    if (object instanceof Mesh || 'geometry' in object) {
      const mesh = object as Mesh
      mesh.geometry?.dispose()
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (material !== undefined) materials.add(material)
      }
    }
  })
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof Texture) value.dispose()
    material.dispose()
  }
}
