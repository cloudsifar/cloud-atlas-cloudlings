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

export type OpeningShot = 'office' | 'guide' | 'rack' | 'airfield'

export type OpeningStop = {
  shot: OpeningShot
  /** Him, as he is while he says it. None in the close-up of his guide. */
  pose: ArtId | null
  camera: Camera
  /** Where it was looking as this place came into view, if it moves from there. */
  from?: Camera
  says: string
  /** He lets his thoughts wander: his words come a few at a time, and the clock runs on. */
  daydream?: true
  /** The clock strikes. */
  strikes?: true
  /** His four screens light up, city by city. */
  cities?: true
}

/** The picture each shot is taken in. */
export const OPENING_PLACES: Record<OpeningShot, ArtId> = {
  office: 'ui.opening.office',
  guide: 'ui.opening.guide-open',
  rack: 'ui.opening.rack',
  airfield: 'ui.opening.airfield',
}

/**
 * The clock on his mantelpiece, painted without hands: they are drawn on it, so that they can run
 * on while he daydreams. Where the middle of its face is, and how far it is to the edge.
 */
export const CLOCK = { x: 960, y: 252, radius: 44 }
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

/** The far edge of his desk, where every picture of him in his chair ends. */
export const DESK_Y = 540

/** The whole room, as it comes up out of the dark. */
export const WIDE: Camera = { x: 640, y: 360, zoom: 1 }
/** A little nearer, while he still has his back to us. */
const NEARER: Camera = { x: 640, y: 372, zoom: 1.14 }
/** Him, with his screens on either side. */
const SCREENS: Camera = { x: 640, y: 369, zoom: 1.2 }
/** Him, across the desk. */
const CLOSE: Camera = { x: 640, y: 412, zoom: 1.6 }

/** Halfway round in his chair, for a moment, between his back and his face. */
export const TURNING: ArtId = 'ui.opening.oktas-turning'

/** His screens, in the office painting, and the city each one shows. */
export const CITY_SCREENS: { region: RegionCode; art: ArtId; screen: Rect }[] = [
  {
    region: 'us-east-1',
    art: 'ui.opening.city-virginia',
    screen: { x: 130, y: 120, width: 170, height: 96 },
  },
  {
    region: 'eu-central-1',
    art: 'ui.opening.city-frankfurt',
    screen: { x: 315, y: 120, width: 170, height: 96 },
  },
  {
    region: 'sa-east-1',
    art: 'ui.opening.city-sao-paulo',
    screen: { x: 795, y: 120, width: 170, height: 96 },
  },
  {
    region: 'ap-northeast-1',
    art: 'ui.opening.city-tokyo',
    screen: { x: 980, y: 120, width: 170, height: 96 },
  },
]

export const OPENING: readonly OpeningStop[] = [
  {
    shot: 'office',
    pose: 'ui.opening.oktas-back',
    camera: NEARER,
    says: "Come in, come in! One moment. I'm just watching some weather.",
  },
  {
    shot: 'office',
    pose: 'ui.opening.oktas-welcome',
    camera: CLOSE,
    says: "There you are! I'm Professor Oktas. So you want to become a Cloud Practitioner, eh?",
  },
  {
    shot: 'office',
    pose: 'ui.opening.oktas-leaning',
    camera: CLOSE,
    says: "Splendid. I can help to prepare you. We'll build things together, up in the clouds, and then we'll fly kites at them to see what happens.",
  },
  {
    shot: 'office',
    pose: 'ui.opening.oktas-point',
    camera: CLOSE,
    says: 'But remember this. "It works" doesn\'t mean it\'s finished. It may cost more than it should. It may have left a door open to attackers...',
  },
  {
    shot: 'office',
    pose: 'ui.opening.oktas-weighing',
    camera: CLOSE,
    says: "So we'll weigh one thing against another, change our minds, and build it better. That's most of the job.",
  },
  {
    shot: 'office',
    pose: 'ui.opening.oktas-screens',
    camera: SCREENS,
    says: "It will take us round the world: North Virginia, Frankfurt, São Paulo and Tokyo. I'm coming too, so help is never far away.",
    cities: true,
  },
  {
    shot: 'office',
    pose: 'ui.opening.oktas-guide',
    camera: CLOSE,
    says: 'Now, I have a project of my own, and I could do with some help.',
  },
  {
    shot: 'guide',
    pose: null,
    camera: { x: 640, y: 372, zoom: 1.08 },
    says: 'My Cloudspotter guide. Every page is waiting for its cards. They turn up when people look things up, so collect what you find along the way.',
  },
  {
    // Simon, 31 December 2026: he "wanders to another part of the room holding the guide against
    // his chest, maybe standing next to a giant server rack, leaning his elbow against it".
    shot: 'rack',
    pose: 'ui.opening.oktas-musing',
    from: { x: 760, y: 330, zoom: 1.32 },
    camera: { x: 610, y: 330, zoom: 1.26 },
    says: "You're going to learn all sorts of wonderful things...",
  },
  {
    // "and starts listing AWS services, slightly dreamy eyed." All of them are in the levels.
    shot: 'rack',
    pose: 'ui.opening.oktas-dreaming',
    camera: { x: 660, y: 330, zoom: 1.12 },
    says: "S3, which holds almost anything. Lambda, which only wakes when it's needed. And CloudFront, and DynamoDB, and Route 53, and EFS, which is rather lovely, and then there's...",
    daydream: true,
  },
  {
    // "He interrupts himself while listing services as he has just noticed the time."
    shot: 'rack',
    pose: 'ui.opening.oktas-alarmed',
    camera: { x: 700, y: 300, zoom: 1.4 },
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
    pose: 'ui.opening.oktas-aboard',
    camera: WIDE,
    says: "So that's where your learning begins. In you get, and mind the propeller!",
  },
]

/** Every picture of him the opening has, the one between his back and his face among them. */
export const OPENING_POSES: readonly ArtId[] = [
  ...new Set(OPENING.flatMap((stop) => (stop.pose ? [stop.pose] : []))),
  TURNING,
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
