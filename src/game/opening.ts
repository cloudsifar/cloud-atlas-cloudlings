// The opening, played whenever the player presses Start (ADR 0077). Simon, 31 December 2026: "We
// fade in to Oktas in his office, a richly detailed rendering … He then talks about our first
// destination in Virginia … we fade to black in the office and fade in to an airport runway".
// Each click moves him, with new words underneath him; the last one puts him in the plane, which
// flies the player to Level 1. What is said and shown is here; src/ui/opening.ts draws it.
//
// He says he can "help to prepare you" and no more: playing the game isn't enough to pass the exam.

import type { RegionCode } from '../levels'
import { STAGE, type Point, type Rect } from './layout'
import type { ArtId } from './art'

/** Where the camera looks: the point of the painting in the middle of the screen, and how close. */
export type Camera = Point & { zoom: number }

export type OpeningShot = 'office' | 'desk' | 'guide' | 'rack' | 'airfield'

export type OpeningStop = {
  shot: OpeningShot
  /** Him, as he is while he says it. None if he is so in the painting itself, or isn't in it. */
  pose: ArtId | null
  camera: Camera
  /** Where it was looking as this place came into view, if it moves from there. */
  from?: Camera
  says: string
  /** He turns round in his chair first, and speaks once he is facing us. */
  turns?: true
  /** He lets his thoughts wander: his words come a few at a time, and the clock runs on. */
  daydream?: true
  /** The clock strikes, and his guide flies out of his hands. */
  strikes?: true
  /** His four screens light up, city by city. */
  cities?: true
}

/** The picture each shot is taken in. */
export const OPENING_PLACES: Record<OpeningShot, ArtId> = {
  office: 'ui.opening.office',
  desk: 'ui.opening.desk',
  guide: 'ui.opening.guide-open',
  rack: 'ui.opening.rack',
  airfield: 'ui.opening.airfield',
}

/** What it says as he gets to it, and once he looks: ten to nine, and ten o'clock. */
export const CLOCK_BEFORE = { hours: 8, minutes: 50 }
export const CLOCK_AFTER = { hours: 10, minutes: 0 }

/** How far round a clock's two hands have turned since midnight, in degrees. */
export function clockHands({ hours, minutes }: { hours: number; minutes: number }): {
  hour: number
  minute: number
} {
  const passed = hours * 60 + minutes
  return { hour: passed / 2, minute: passed * 6 }
}

/**
 * Where his pictures go in each place. He is lifted out of a painting of the whole scene, so these
 * are the parts of the paintings where he moves.
 */
export const POSE_BOXES: Record<Exclude<OpeningShot, 'guide'>, Rect> = {
  office: { x: 460, y: 220, width: 360, height: 420 },
  desk: { x: 270, y: 20, width: 730, height: 600 },
  rack: { x: 570, y: 180, width: 460, height: 540 },
  airfield: { x: 960, y: 300, width: 220, height: 420 },
}
/** In the doorway of the jet, at the top of its steps. */
export const DOORWAY: Rect = { x: 290, y: 330, width: 180, height: 250 }
/** The jet, its door open or shut, and its shadow on the wet tarmac. */
export const JET_BOX: Rect = { x: 40, y: 160, width: 1220, height: 440 }
export const JET_GROUND: Rect = { x: 40, y: 480, width: 1220, height: 170 }

/** The far edge of his desk: his words never cover more of him than it does. */
export const DESK_Y = { office: 446, desk: 508 }

/** The whole room, as it comes up out of the dark. */
export const WIDE: Camera = { x: 640, y: 360, zoom: 1 }
/** A little nearer, while he still has his back to us. */
const NEARER: Camera = { x: 640, y: 330, zoom: 1.14 }
/** Him, with all four of his screens. */
const SCREENS: Camera = { x: 640, y: 312, zoom: 1.55 }
/**
 * The part of the room that the close-up at his desk is a painting of: him, and the lower two of his
 * screens. The camera goes in until it sees just this, and the close-up takes its place.
 */
export const DESK_FRAME: Camera = { x: 640, y: 379.6, zoom: 1600 / 720 }

/** Halfway round in his chair, for a moment, between his back and his face. */
export const TURNING: ArtId = 'ui.opening.oktas-turning'
/** Facing us, in the office: how he greets us, and what the camera first goes in on. */
export const FACING: ArtId = 'ui.opening.oktas-welcome'

/** Asking us aboard. */
export const ABOARD: ArtId = 'ui.opening.oktas-aboard'

/** The four corners of a screen's glass, clockwise from the top left. */
export type Glass = readonly [Point, Point, Point, Point]

/** His screens, in the office painting, and the city each one shows. */
export const CITY_SCREENS: { region: RegionCode; art: ArtId; glass: Glass }[] = [
  {
    region: 'us-east-1',
    art: 'ui.opening.city-virginia',
    glass: [
      { x: 384.6, y: 112.3 },
      { x: 526.9, y: 125.4 },
      { x: 523.6, y: 209.1 },
      { x: 382.7, y: 203.2 },
    ],
  },
  {
    region: 'eu-central-1',
    art: 'ui.opening.city-frankfurt',
    glass: [
      { x: 753.3, y: 124.9 },
      { x: 895.0, y: 112.3 },
      { x: 897.7, y: 202.7 },
      { x: 756.5, y: 208.9 },
    ],
  },
  {
    region: 'sa-east-1',
    art: 'ui.opening.city-sao-paulo',
    glass: [
      { x: 384.3, y: 230.3 },
      { x: 525.2, y: 234.3 },
      { x: 525.8, y: 317.8 },
      { x: 384.0, y: 319.9 },
    ],
  },
  {
    region: 'ap-northeast-1',
    art: 'ui.opening.city-tokyo',
    glass: [
      { x: 754.9, y: 234.8 },
      { x: 895.6, y: 230.8 },
      { x: 895.9, y: 318.8 },
      { x: 754.9, y: 317.8 },
    ],
  },
]

/** The two on the left are behind him by the rack too, each running out of the picture. */
export const RACK_SCREENS: typeof CITY_SCREENS = [
  {
    ...CITY_SCREENS[0]!,
    glass: [
      { x: 1114.4, y: 98.8 },
      { x: 1346.9, y: 104.9 },
      { x: 1346.9, y: 254.1 },
      { x: 1112.5, y: 253.1 },
    ],
  },
  {
    ...CITY_SCREENS[2]!,
    glass: [
      { x: 1115.0, y: 300.6 },
      { x: 1346.9, y: 302.4 },
      { x: 1346.9, y: 450.9 },
      { x: 1115.6, y: 454.4 },
    ],
  },
]

/**
 * The clock on top of his server rack, painted without hands: they are drawn on it, so that they can
 * run on while he daydreams. It is seen at an angle, so this is the square round its face, as the
 * painting has it.
 */
export const CLOCK_FACE: Glass = [
  { x: 501.6, y: 82.8 },
  { x: 550.9, y: 90.3 },
  { x: 550.9, y: 147.2 },
  { x: 501.6, y: 139.7 },
]

/** A point of the office painting, where the camera sees it when it has gone in to his desk. */
export function atTheDesk(point: Point): Point {
  const { x, y, zoom } = cameraView(DESK_FRAME)
  return { x: point.x * zoom + x, y: point.y * zoom + y }
}

/** The lower two are in the close-up as well. */
export const DESK_SCREENS: typeof CITY_SCREENS = CITY_SCREENS.slice(2).map((screen) => {
  const [a, b, c, d] = screen.glass
  return { ...screen, glass: [atTheDesk(a), atTheDesk(b), atTheDesk(c), atTheDesk(d)] }
})

/**
 * The CSS transform that lays a picture, its top left corner at (0, 0), on a screen seen at an angle:
 * the picture's corners go to the glass's, and straight lines stay straight.
 */
export function ontoGlass(glass: Glass, width: number, height: number): number[] {
  const [p0, p1, p2, p3] = glass
  const sum = { x: p0.x - p1.x + p2.x - p3.x, y: p0.y - p1.y + p2.y - p3.y }
  const one = { x: p1.x - p2.x, y: p1.y - p2.y }
  const two = { x: p3.x - p2.x, y: p3.y - p2.y }
  const whole = one.x * two.y - two.x * one.y
  const g = (sum.x * two.y - two.x * sum.y) / whole
  const k = (one.x * sum.y - sum.x * one.y) / whole
  const across = { x: p1.x - p0.x + g * p1.x, y: p1.y - p0.y + g * p1.y }
  const down = { x: p3.x - p0.x + k * p3.x, y: p3.y - p0.y + k * p3.y }
  // prettier-ignore
  return [
    across.x / width, across.y / width, 0, g / width,
    down.x / height, down.y / height, 0, k / height,
    0, 0, 1, 0,
    p0.x, p0.y, 0, 1,
  ]
}

export const OPENING: readonly OpeningStop[] = [
  {
    shot: 'office',
    // The painting has him so, with his back to us.
    pose: null,
    camera: NEARER,
    says: "Come in, come in! One moment. I'm just watching some weather.",
  },
  {
    // Simon, 31 December 2026: "The text saying 'there you are' shouldn't appear until he has
    // completed the rotation."
    shot: 'office',
    pose: FACING,
    camera: NEARER,
    turns: true,
    says: "There you are! I'm Professor Oktas. So you want to become a Cloud Practitioner, eh?",
  },
  {
    // "We come in closer with 'splendid...' and stay there until the hands weighing bit".
    shot: 'desk',
    pose: 'ui.opening.oktas-leaning',
    camera: WIDE,
    says: "Splendid. I can help to prepare you. We'll build things together, up in the clouds, and then we'll fly kites at them to see what happens.",
  },
  {
    shot: 'desk',
    pose: 'ui.opening.oktas-point',
    camera: WIDE,
    says: 'But remember this. "It works" doesn\'t mean it\'s finished. It may cost more than it should. It may have left a door open to attackers...',
  },
  {
    shot: 'desk',
    pose: 'ui.opening.oktas-weighing',
    camera: WIDE,
    says: "So we'll weigh one thing against another, change our minds, and build it better. That's most of the job.",
  },
  {
    shot: 'office',
    // "then zoom out a little [for] the talk about taking us round the world, so we can see the
    // monitors."
    pose: 'ui.opening.oktas-showing',
    camera: SCREENS,
    says: "It will take us round the world: North Virginia, Frankfurt, São Paulo and Tokyo. I'm coming too, so help is never far away.",
    cities: true,
  },
  {
    shot: 'desk',
    pose: 'ui.opening.oktas-guide',
    camera: WIDE,
    says: 'Now, I have a project of my own, and I could do with some help.',
  },
  {
    shot: 'guide',
    pose: null,
    // All of both pages, but for what his words cover.
    from: { x: 640, y: 330, zoom: 1.14 },
    camera: WIDE,
    says: 'My Cloudspotter guide. Every page is waiting for its cards. They turn up when people look things up, so collect what you find along the way.',
  },
  {
    // Simon, 31 December 2026: he "wanders to another part of the room holding the guide against
    // his chest, maybe standing next to a giant server rack, leaning his elbow against it".
    shot: 'rack',
    // The painting has him so.
    pose: null,
    from: { x: 610, y: 316, zoom: 1.14 },
    camera: WIDE,
    says: "You're going to learn all sorts of wonderful things...",
  },
  {
    // "and starts listing AWS services, slightly dreamy eyed." All of them are in the levels.
    shot: 'rack',
    pose: 'ui.opening.oktas-dreaming',
    camera: { x: 640, y: 321, zoom: 1.12 },
    says: "S3, which holds almost anything. Lambda, which only wakes when it's needed. And CloudFront, and DynamoDB, and Route 53, and EFS, which is rather lovely, and then there's...",
    daydream: true,
  },
  {
    // "He interrupts himself while listing services as he has just noticed the time."
    shot: 'rack',
    pose: 'ui.opening.oktas-alarmed',
    camera: { x: 660, y: 300, zoom: 1.2 },
    says: 'Goodness, is that the time? Our plane is waiting!',
    strikes: true,
  },
  {
    shot: 'airfield',
    pose: 'ui.opening.oktas-drizzle',
    camera: WIDE,
    says: 'Eight oktas! Completely overcast. My favourite.',
  },
  {
    // IAM, Route 53 and CloudFront are run from us-east-1:
    // https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/global-services.html
    shot: 'airfield',
    pose: 'ui.opening.oktas-explaining',
    camera: WIDE,
    says: 'First stop, North Virginia: us-east-1 to AWS. Some services belong to the whole world, not to one Region, and many are run from there. IAM is one. It decides who may do what.',
  },
  {
    shot: 'airfield',
    // In the doorway, at the top of the steps. He takes his seat as the door shuts.
    pose: ABOARD,
    camera: { x: 455, y: 400, zoom: 1.95 },
    says: "So that's where your learning begins. In you get, and mind your head!",
  },
]

/** Every picture of him to lay over a painting, and the place it belongs to. */
export const OPENING_POSES: readonly { id: ArtId; shot: keyof typeof POSE_BOXES; box: Rect }[] = [
  { id: TURNING, shot: 'office', box: POSE_BOXES.office },
  ...OPENING.flatMap(({ pose, shot }) =>
    pose && shot !== 'guide'
      ? [{ id: pose, shot, box: pose === ABOARD ? DOORWAY : POSE_BOXES[shot] }]
      : [],
  ),
]

/**
 * Where a painting the size of the stage is put, and how large, for the camera to see it so: never
 * so far to a side that its edge would show.
 */
export function cameraView({ x, y, zoom }: Camera): { x: number; y: number; zoom: number } {
  const within = (value: number, size: number) => Math.min(0, Math.max(size - size * zoom, value))
  return {
    x: within(STAGE.width / 2 - x * zoom, STAGE.width),
    y: within(STAGE.height / 2 - y * zoom, STAGE.height),
    zoom,
  }
}

/** What he says while his thoughts wander, in the pieces it comes in: a breath at every comma. */
export function musings(says: string): string[] {
  return says.split(/(?<=[,.]) (?=And\b|and\b|[A-Z])/)
}
