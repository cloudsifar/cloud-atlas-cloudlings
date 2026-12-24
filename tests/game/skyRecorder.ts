// A sky view run without a browser: on a stand-in canvas that writes down every call made
// on it, one frame at a time, so a test can say what was drawn, where, and in what order.

import { ART, loadArt, type ArtId } from '../../src/game/art'
import { STAGE, type Point } from '../../src/game/layout'
import { createSkyView, type SkyCallbacks } from '../../src/game/skyView'
import type { Store } from '../../src/game/store'

type Listener = (event: unknown) => void

/** A canvas whose context writes down every call and every property set, and draws nothing. */
export function recordingCanvas() {
  const calls: string[] = []
  const listeners = new Map<string, Listener>()
  const written = (value: unknown): unknown =>
    typeof value === 'number'
      ? Math.round(value * 1e6) / 1e6
      : typeof value === 'object'
        ? // A picture by its file, so a test can tell which was drawn; anything else by a dot.
          value !== null && 'src' in value
          ? value.src
          : '·'
        : value
  const context: unknown = new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === 'canvas') return canvas
        return (...args: unknown[]) => {
          calls.push(`${String(name)}(${args.map(written).join(',')})`)
          if (name === 'measureText') return { width: String(args[0]).length * 6 }
          return { addColorStop: () => undefined, data: new Uint8ClampedArray(4) }
        }
      },
      set: (_, name, value) => {
        calls.push(`${String(name)}=${String(written(value))}`)
        return true
      },
    },
  )
  const canvas = {
    width: STAGE.width,
    height: STAGE.height,
    style: {},
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: STAGE.width, height: STAGE.height }),
    setPointerCapture: () => undefined,
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    removeEventListener: () => undefined,
  }
  return { canvas: canvas as unknown as HTMLCanvasElement, calls, listeners }
}

/** The time of the last frame drawn, which is also what the page's clock says. */
let clock = 0

/** The calls made on each canvas the game has made for itself, off the screen, in turn. */
export const madeCanvases: string[][] = []

/** Runs `body` with just enough of a browser for the sky view. */
export function withBrowser(body: (frames: Set<FrameRequestCallback>) => void): void {
  const frames = new Set<FrameRequestCallback>()
  const stand: Record<string, unknown> = {
    window: {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      matchMedia: () => ({ matches: false }),
      localStorage: { getItem: () => null, setItem: () => undefined },
    },
    document: {
      baseURI: 'http://localhost/',
      documentElement: {
        style: { setProperty: () => undefined },
        classList: { add: () => undefined },
      },
      createElement: () => {
        const made = recordingCanvas()
        madeCanvases.push(made.calls)
        return made.canvas
      },
    },
    requestAnimationFrame: (callback: FrameRequestCallback) => frames.add(callback).size,
    cancelAnimationFrame: () => undefined,
    performance: { now: () => clock },
  }
  const saved = Object.keys(stand).map(
    (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  )
  for (const [name, value] of Object.entries(stand))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  try {
    body(frames)
  } finally {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else Reflect.deleteProperty(globalThis, name)
    }
  }
}

/**
 * As `withBrowser`, with every picture in the manifest loaded: a stand-in for each, known by
 * its file. They stay loaded for the rest of the test file, as they do on a page.
 */
export function withPictures(body: (frames: Set<FrameRequestCallback>) => void): void {
  withBrowser((frames) => {
    class StandInPicture {
      onload: () => void = () => undefined
      naturalWidth = 200
      naturalHeight = 200
      private address = ''
      get src(): string {
        return this.address
      }
      set src(address: string) {
        this.address = address
        this.onload()
      }
    }
    const globals = globalThis as Record<string, unknown>
    globals.Image = StandInPicture
    try {
      loadArt()
    } finally {
      delete globals.Image
    }
    body(frames)
  })
}

const callbacks = new Proxy({}, { get: () => () => undefined }) as SkyCallbacks

/** A sky view over a store, drawn one frame at a time. */
export function openSky(store: Store, frames: Set<FrameRequestCallback>) {
  const { canvas, calls, listeners } = recordingCanvas()
  const view = createSkyView(canvas, store, callbacks)
  const own = () => {
    const [callback] = [...frames].slice(-1)
    frames.clear()
    return callback!
  }
  let next = own()
  return {
    view,
    /** The calls made in the frame at `time`. */
    draw(time: number): string[] {
      clock = time
      calls.length = 0
      next(time)
      next = own()
      return [...calls]
    },
    /** A click on the sky, at the time of the last frame drawn. */
    click(at: Point): void {
      const event = { clientX: at.x, clientY: at.y, pointerId: 1, target: canvas }
      listeners.get('pointerdown')!(event)
      listeners.get('pointerup')!(event)
    },
  }
}

export type Sky = ReturnType<typeof openSky>

/** Flies the kites and lets them all land, then draws the sky they leave. */
export function flyAndLand(store: Store, sky: Sky, from: number): string[] {
  store.startRun()
  sky.view.play()
  sky.draw(from + 100)
  store.finishRun()
  return sky.draw(from + 200)
}

/**
 * A picture drawn: its id in the manifest, how far through the frame's calls, and the last
 * point moved to before it, which for a Cloudling is its feet and for a kite its middle;
 * and whether it was turned left to right there (ADR 0065).
 */
export type Drawn = { id: ArtId; at: Point; order: number; mirrored: boolean }

const idsOf = new Map<string, ArtId>()
for (const id of Object.keys(ART) as ArtId[]) {
  const file = ART[id].file
  if (file && !idsOf.has(file)) idsOf.set(file, id)
}

/** The pictures drawn in a frame whose ids start with `prefix`, in order. */
export function picturesIn(calls: readonly string[], prefix: string): Drawn[] {
  const drawn: Drawn[] = []
  let at: Point = { x: 0, y: 0 }
  let mirrored = false
  const saved: { at: Point; mirrored: boolean }[] = []
  calls.forEach((call, order) => {
    const [, name, args] = /^(\w+)\((.*)\)$/.exec(call) ?? []
    if (name === 'save') saved.push({ at, mirrored })
    if (name === 'restore') ({ at, mirrored } = saved.pop() ?? { at, mirrored })
    if (name === 'translate') {
      const [x, y] = args!.split(',').map(Number)
      at = { x: x!, y: y! }
      mirrored = false
    }
    if (name === 'scale') mirrored = args === '-1,1'
    if (name !== 'drawImage') return
    const id = idsOf.get(args!.split(',')[0]!.replace(/^art\//, ''))
    if (id?.startsWith(prefix)) drawn.push({ id, at, order, mirrored })
  })
  return drawn
}
