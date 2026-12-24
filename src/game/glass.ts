// The bucket behind glass (ADR 0068), Simon's idea of 24 December 2026: "it's as though S3 is
// behind thick impenetrable glass, and theres another glass tube acting as a conduit to the
// vpc".
//
// - The bell jar is Block Public Access. It stands over the bucket for as long as that is on,
//   comes down when it is switched on and lifts when it is switched off. An anonymous kite is
//   turned away at the glass.
// - It keeps out strangers, not everyone: a request signed for a role, or for a CloudFront
//   distribution, passes through it, wherever it comes from, and leaves a ripple.
// - The pipe is the S3 gateway endpoint: a road to S3, not a permission. It is drawn from the
//   route tables, whether or not the jar is there.
//
// Where they stand is in layout.ts (jarAround, tubeOf).

import { ART, artPicture, drawArtAt, drawArtBetween } from './art'
import type { Point, Rect, Tube } from './layout'

/** How long the jar takes to come down, or to lift, in milliseconds. */
export const JAR_MOVES = 650
/** How long a ripple takes to die away in the glass. */
export const RIPPLE_MS = 520

/** How far down the jar is, and how much of it shows, `since` milliseconds after a switch. */
export function jarAt(on: boolean, since: number): { lifted: number; alpha: number } | null {
  const t = Math.min(1, Math.max(0, since / JAR_MOVES))
  if (!on && t >= 1) return null
  // Down: it slows as it lands. Up: it starts slowly.
  const lifted = on ? (1 - t) ** 3 : t ** 3
  return { lifted, alpha: on ? Math.min(1, t * 1.8) : 1 - t }
}

// The painting's parts, in its own pixels at its manifest size (178 by 386): the knob down to
// 28, the dome to 112, the straight sides to 371, the brass rim below; the glass starts 4 in.
const KNOB = { left: 74, width: 30, bottom: 29 }
const DOME_TOP = 28
const SIDES_TOP = 112
const RIM_TOP = 371
const GLASS_LEFT = 4
/** The rim on the stage: a little thinner than painted, clear of the bucket's name. */
const RIM = 10

/**
 * The bell jar round `jar` (the outside of its glass, dome to rim). `glow` (0 to 1) is how
 * brightly it has just turned someone away. The painting is never stretched whole: only its
 * straight sides are, which look the same all the way down.
 */
export function drawBellJar(
  context: CanvasRenderingContext2D,
  jar: Rect,
  options: { alpha?: number; glow?: number; knob?: boolean } = {},
): void {
  const { alpha = 1, glow = 0, knob = true } = options
  const picture = artPicture('construct.bell-jar')
  context.save()
  context.globalAlpha *= alpha
  if (glow > 0) {
    // The glass lights up from within.
    jarPath(context, jar)
    context.fillStyle = `rgba(255, 255, 250, ${0.42 * glow})`
    context.fill()
  }
  if (!picture) drawPlainJar(context, jar)
  else {
    const entry = ART['construct.bell-jar']
    const scale = picture.naturalHeight / entry.height
    const part = (
      from: { x: number; y: number; width: number; height: number },
      to: { x: number; y: number; width: number; height: number },
    ) =>
      context.drawImage(
        picture,
        from.x * scale,
        from.y * scale,
        from.width * scale,
        from.height * scale,
        to.x,
        to.y,
        to.width,
        to.height,
      )
    const { width } = entry
    const x = jar.x - GLASS_LEFT
    const dome = SIDES_TOP - DOME_TOP
    const rimTop = jar.y + jar.height - RIM
    if (knob) {
      const small = 0.5
      part(
        { x: KNOB.left, y: 0, width: KNOB.width, height: KNOB.bottom },
        {
          x: jar.x + jar.width / 2 - (KNOB.width * small) / 2,
          y: jar.y + 1.5 - KNOB.bottom * small,
          width: KNOB.width * small,
          height: KNOB.bottom * small,
        },
      )
    }
    for (let pass = 0; pass < (glow > 0.5 ? 2 : 1); pass++) {
      part({ x: 0, y: DOME_TOP, width, height: dome }, { x, y: jar.y, width, height: dome })
      part(
        { x: 0, y: SIDES_TOP, width, height: RIM_TOP - SIDES_TOP },
        { x, y: jar.y + dome, width, height: rimTop - jar.y - dome },
      )
    }
    part(
      { x: 0, y: RIM_TOP, width, height: entry.height - RIM_TOP },
      { x, y: rimTop, width, height: RIM },
    )
    // A fine line round it, or the glass is lost against a pale sky.
    jarPath(context, { ...jar, height: jar.height - RIM })
    context.strokeStyle = 'rgba(74, 104, 140, 0.5)'
    context.lineWidth = 1.2
    context.stroke()
  }
  context.restore()
}

/** The outside of the glass: a round dome on straight sides. */
function jarPath(context: CanvasRenderingContext2D, jar: Rect): void {
  const radius = jar.width / 2
  const spring = jar.y + (SIDES_TOP - DOME_TOP)
  context.beginPath()
  context.moveTo(jar.x, jar.y + jar.height)
  context.lineTo(jar.x, spring)
  context.ellipse(jar.x + radius, spring, radius, spring - jar.y, 0, Math.PI, Math.PI * 2)
  context.lineTo(jar.x + jar.width, jar.y + jar.height)
  context.closePath()
}

/** Until the painting has loaded, or if it can't: the jar in outline. */
function drawPlainJar(context: CanvasRenderingContext2D, jar: Rect): void {
  jarPath(context, jar)
  context.fillStyle = 'rgba(232, 243, 255, 0.22)'
  context.strokeStyle = 'rgba(96, 120, 150, 0.8)'
  context.lineWidth = 2
  context.fill()
  context.stroke()
  context.fillStyle = '#c99a42'
  context.fillRect(jar.x - 4, jar.y + jar.height - RIM, jar.width + 8, RIM)
}

/** The gateway endpoint's pipe, with a collar at each end. */
export function drawTube(context: CanvasRenderingContext2D, tube: Tube): void {
  const { from, to } = tube
  if (!drawArtBetween(context, 'construct.glass-tube', from, to)) {
    context.save()
    context.fillStyle = 'rgba(232, 243, 255, 0.55)'
    context.strokeStyle = 'rgba(96, 120, 150, 0.85)'
    context.lineWidth = 1.4
    context.fillRect(from.x, from.y - 10, to.x - from.x, 20)
    for (const side of [-10, 10]) {
      context.beginPath()
      context.moveTo(from.x, from.y + side)
      context.lineTo(to.x, to.y + side)
      context.stroke()
    }
    context.restore()
  }
  for (const end of [from, to]) fitting(context, 'construct.tube-collar', end, 26)
}

/** The flange where the pipe goes through the side of the jar, on the outside of the glass. */
export function drawFlange(context: CanvasRenderingContext2D, tube: Tube, jar: Rect): void {
  fitting(context, 'construct.tube-flange', { x: jar.x + 1, y: tube.from.y }, 38)
}

function fitting(
  context: CanvasRenderingContext2D,
  id: 'construct.tube-collar' | 'construct.tube-flange',
  at: Point,
  height: number,
): void {
  if (drawArtAt(context, id, at)) return
  context.save()
  context.fillStyle = '#c99a42'
  context.fillRect(at.x - 4, at.y - height / 2, 8, height)
  context.restore()
}

/**
 * Rings spreading in the glass at `at`, `progress` 0 to 1 through their life: soft white for
 * a signed request let through, red for an anonymous one turned away. The jar's side is seen
 * edge-on, so they are tall and narrow.
 */
export function drawRipple(
  context: CanvasRenderingContext2D,
  at: Point,
  progress: number,
  refused = false,
): void {
  if (progress < 0 || progress >= 1) return
  context.save()
  context.lineWidth = refused ? 2 : 1.6
  for (let ring = 0; ring < 3; ring++) {
    const age = progress * 1.35 - ring * 0.18
    if (age <= 0 || age >= 1) continue
    const alpha = (1 - age) * (refused ? 0.85 : 0.95)
    context.strokeStyle = refused ? `rgba(176, 52, 44, ${alpha})` : `rgba(255, 255, 255, ${alpha})`
    context.beginPath()
    context.ellipse(at.x, at.y, 3 + age * 9, 7 + age * 26, 0, 0, Math.PI * 2)
    context.stroke()
  }
  context.restore()
}
