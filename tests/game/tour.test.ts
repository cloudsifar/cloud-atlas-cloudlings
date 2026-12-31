// Professor Oktas's tour of the screen (ADR 0072), and Level 1 as the training level it opens.
// Simon, 29 December 2026: "We are then presented with a darkened view of the level and menus,
// and Professor Oktas in the middle sat in his cloud … He will tell the player really obvious
// things in level 1, like click x here to close the window". And his welcome to each new Region
// (ADR 0076). No AWS behaviour here.

import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { placeFromPalette, removeResource, setRoute } from '../../src/game/edits'
import {
  forgetTours,
  loadSavedData,
  rememberGreeting,
  rememberTour,
  resetProgress,
} from '../../src/game/storage'
import { createStore, type Store } from '../../src/game/store'
import {
  onTour,
  tourAnswered,
  tourAt,
  tourFor,
  tourOpens,
  tourView,
  type TourPlace,
} from '../../src/game/tour'
import { DECK, LEVELS, validateLevel, FACT_CARDS, type Level } from '../../src/levels'
import { stepCount } from '../../src/ui/panels'

const first = LEVELS[0]!
const tour = first.tour!
const NEW = { seenTour: false, greeted: [] }
const SHOWN = { seenTour: true, greeted: [] }
const stepOf = (store: Store) =>
  first.narration[store.getState().narrationIndex]?.id ?? 'past the last step'

/** The tour from the level coming into view to its end, as the player answers him. */
function answered(times: number): TourPlace {
  let place = tourOpens(tourFor(first, NEW))
  for (let time = 0; time < times; time++) place = tourAnswered(first, place)
  return place
}

describe('the tour', () => {
  it('is Level 1’s, once: not for a player who has had it', () => {
    expect(LEVELS.filter((level) => level.tour).map((level) => level.id)).toEqual([1])
    expect(tourFor(first, NEW)).toEqual({ at: 'waiting', flownIn: false })
    expect(tourFor(first, SHOWN)).toEqual({ at: 'over' })
    expect(tourFor(LEVELS[1]!, NEW)).toEqual({ at: 'over' })
  })

  it('shows nothing of him until the level is in view, and keeps him out of the banner', () => {
    const waiting = tourFor(first, NEW)
    expect(tourView(first, waiting, 0)).toBeNull()
    expect(onTour(waiting)).toBe(true)
    expect(tourOpens({ at: 'over' })).toEqual({ at: 'over' })
  })

  it('goes through the screen in the middle of it, one answer at a time', () => {
    const shown = tour.opening.map((_, index) => tourView(first, answered(index), 0)!)
    expect(shown.map((view) => view.stop)).toEqual(tour.opening)
    expect(new Set(shown.map((view) => view.place))).toEqual(new Set(['middle']))
    expect(shown.map((view) => view.answer)).toEqual([
      ...tour.opening.slice(1).map(() => 'Next'),
      "Let's begin",
    ])
    // Every part of the screen is lit once, the first words said in the dark.
    expect(shown.flatMap((view) => view.stop.light)).toEqual([
      'vpc',
      'cloudlings',
      'tray',
      'objectives',
      'stars',
      'buttons',
      'banner',
    ])
  })

  it('doesn’t introduce him again to a player who has just flown in with him (ADR 0077)', () => {
    let place = tourOpens(tourFor(first, NEW, true))
    const shown = tour.opening.map(() => {
      const view = tourView(first, place, 0)!
      place = tourAnswered(first, place)
      return view.stop
    })
    expect(shown).toEqual([tour.arrival, ...tour.opening.slice(1)])
    expect(place).toEqual({ at: 'beside' })
    expect(tour.opening[0]!.says).toContain("I'm Professor Oktas")
    expect(tour.arrival!.says).not.toContain("I'm Professor Oktas")
    // The same Region, and the same promise of what comes next.
    for (const { says } of [tour.opening[0]!, tour.arrival!]) {
      expect(says).toContain('North Virginia')
      expect(says).toMatch(/First, let me show you round the screen\.$/)
    }
  })

  it('then keeps him above the player’s first steps, which move him on by themselves', () => {
    const beside = answered(tour.opening.length)
    expect(beside).toEqual({ at: 'beside' })
    tour.steps.forEach((stop, index) => {
      expect(tourAt(first, beside, index)).toEqual(beside)
      const view = tourView(first, beside, index)!
      expect(view).toEqual({ stop, place: 'high', answer: null })
      // The banner says what to do, so it is always lit.
      expect(stop.light).toContain('banner')
    })
  })

  it('ends with his goodbye, at the load balancer: answered, or passed by', () => {
    const beside = answered(tour.opening.length)
    const goodbye = first.narration.findIndex((step) => step.id === 'place-alb')
    expect(goodbye).toBe(tour.steps.length)
    expect(tourView(first, beside, goodbye)).toEqual({
      stop: tour.farewell,
      place: 'high',
      answer: 'Thanks, Professor',
    })
    expect(tour.farewell.says).toMatch(/hint.*tap me in the banner/)
    expect(tourAnswered(first, beside)).toEqual({ at: 'over' })
    expect(tourAt(first, beside, goodbye + 1)).toEqual({ at: 'over' })
    expect(onTour({ at: 'over' })).toBe(false)
  })

  it('is remembered, until the player asks for it again or starts afresh', () => {
    forgetTours()
    rememberTour()
    expect(loadSavedData().seenTour).toBe(true)
    forgetTours()
    expect(loadSavedData().seenTour).toBe(false)
    rememberTour()
    resetProgress()
    expect(loadSavedData().seenTour).toBe(false)
  })

  it('fits his bubble: 230 characters in the middle, 150 in the high band', () => {
    // Measured in the browser: five lines of 15 pixels, and four of 13.
    for (const { says } of [tour.arrival!, ...tour.opening])
      expect(says.length, says).toBeLessThanOrEqual(230)
    for (const { says } of [...tour.steps, tour.farewell])
      expect(says.length, says).toBeLessThanOrEqual(150)
  })

  it('calls things what the screen calls them', () => {
    const screen = readdirSync('src/ui')
      .map((file) => readFileSync(`src/ui/${file}`, 'utf8'))
      .join('\n')
    const words = [...tour.opening, ...tour.steps].map((stop) => stop.says).join(' ')
    for (const name of [
      'Hint',
      'Fly kites',
      'Undo',
      'Reset level',
      'What is this?',
      'Cloudspotter card',
    ]) {
      expect(words, name).toContain(name)
      expect(screen, name).toContain(`'${name}'`)
    }
  })
})

// Simon, 31 December 2026: "Level starts dimmed with Oktas hovering in the high cloud region. If
// there is something new like the weather station in level 4 he highlights it and talks about it."
describe('his welcome to a new Region', () => {
  const greeted = LEVELS.filter((level) => level.greeting)
  const saidIn = (level: Level) => level.greeting!.map((stop) => stop.says).join(' ')

  it('is said in the first level of each Region after N. Virginia, and only there', () => {
    expect(greeted.map((level) => level.id)).toEqual([4, 7, 10])
    for (const level of greeted)
      expect(LEVELS.find((each) => each.region === level.region)).toBe(level)
  })

  it('goes through it in the high band, one answer at a time, and then he goes', () => {
    for (const level of greeted) {
      let place = tourFor(level, SHOWN)
      expect(place).toEqual({ at: 'waiting', flownIn: false })
      place = tourOpens(place)
      level.greeting!.forEach((stop, index) => {
        const last = index === level.greeting!.length - 1
        expect(tourView(level, place, 0)).toEqual({
          stop,
          place: 'greeting',
          answer: last ? "Let's begin" : 'Next',
        })
        place = tourAnswered(level, place)
      })
      expect(place).toEqual({ at: 'over' })
      expect(tourView(level, place, 0)).toBeNull()
    }
  })

  it('is given once in each Region, until the player asks to be shown round again', () => {
    forgetTours()
    const [frankfurt, saoPaulo] = greeted as [Level, Level]
    rememberGreeting(frankfurt.region)
    rememberGreeting(frankfurt.region)
    expect(loadSavedData().greeted).toEqual([frankfurt.region])
    expect(tourFor(frankfurt, loadSavedData())).toEqual({ at: 'over' })
    expect(tourFor(saoPaulo, loadSavedData()).at).toBe('waiting')
    forgetTours()
    expect(tourFor(frankfurt, loadSavedData()).at).toBe('waiting')
    rememberGreeting(frankfurt.region)
    resetProgress()
    expect(loadSavedData().greeted).toEqual([])
  })

  it('names the Region, sends the player after more cards, and hands over to the banner', () => {
    for (const level of greeted) {
      expect(level.greeting![0]!.says).toContain(level.region)
      expect(saidIn(level)).toMatch(/Cloudspotter/)
      expect(saidIn(level)).toMatch(/banner/)
      expect(level.greeting!.at(-1)!.light).toEqual(['cloudlings', 'banner'])
    }
    const [frankfurt, , tokyo] = greeted as [Level, Level, Level]
    expect(frankfurt.greeting!.find((stop) => stop.light.includes('station'))!.says).toMatch(
      /weather station.*CloudWatch/,
    )
    // "Level 10 can make clear that this region is more challenging".
    expect(saidIn(tokyo)).toMatch(/hardest Region/)
  })

  it('is right that every level of the Region has cards of its own to find', () => {
    for (const { region } of greeted)
      for (const { id } of LEVELS.filter((level) => level.region === region))
        expect(DECK.filter((card) => card.level === id).length, `Level ${id}`).toBeGreaterThan(0)
    // São Paulo's guard dog is GuardDuty's.
    const region = LEVELS.find((level) => level.id === 7)!.region
    const dog = DECK.find((card) => card.id === 'guardduty')!
    expect(LEVELS.find((level) => level.id === dog.level)!.region).toBe(region)
  })

  it('fits his wide bubble: three lines, clear of the VPC under it', () => {
    // Measured in the browser: the longest, 222 letters, takes three lines and ends 6 pixels
    // above the names of the Availability Zones.
    for (const level of greeted)
      for (const { says } of level.greeting!) expect(says.length, says).toBeLessThanOrEqual(222)
  })
})

describe('Level 1, the training level', () => {
  const igw = first.palette.find((entry) => entry.resource.id === 'igw')!
  const solved = first.referenceSolution.routeTables.find((table) => table.id === 'rt-public')!
  const signpost = (store: Store) =>
    store.applyEdit((scene) =>
      setRoute(
        scene,
        'rt-public',
        solved.routes.find((route) => route.destination === 'internet')!,
      ),
    )
  /** The gate placed, with the note that opens beside it, as the screen does it. */
  function placed(): Store {
    const store = createStore(first)
    store.acknowledgeNarration()
    store.acknowledgeNarration()
    store.noteWindows({ card: null, note: true })
    store.applyEdit((scene) => placeFromPalette(scene, igw, undefined))
    return store
  }

  it('waits for each window to be closed before it goes on', () => {
    const store = placed()
    expect(stepOf(store)).toBe('close-note')
    store.noteWindows({ card: null, note: false })
    expect(stepOf(store)).toBe('open-subnet')
    store.noteCardOpened('public-a')
    store.noteWindows({ card: 'public-a', note: false })
    expect(stepOf(store)).toBe('add-route')
    signpost(store)
    expect(stepOf(store)).toBe('close-subnet')
    store.noteWindows({ card: null, note: false })
    // The load balancer: the eighth step, as Simon guessed.
    expect(stepOf(store)).toBe('place-alb')
    expect(store.getState().narrationIndex).toBe(7)
  })

  it('asks for nothing that is done already', () => {
    // The card opened before the note was closed: it needn't be opened again.
    const early = placed()
    early.noteCardOpened('public-a')
    early.noteWindows({ card: 'public-a', note: true })
    expect(stepOf(early)).toBe('close-note')
    early.noteWindows({ card: 'public-a', note: false })
    expect(stepOf(early)).toBe('add-route')
    // The route added from Public subnet B's card, which has the same route table.
    const other = placed()
    other.noteWindows({ card: 'public-b', note: false })
    expect(stepOf(other)).toBe('open-subnet')
    signpost(other)
    expect(stepOf(other)).toBe('close-subnet')
    // Everything built at once, with nothing left open.
    const store = createStore(first)
    store.acknowledgeNarration()
    store.acknowledgeNarration()
    store.applyEdit(() => structuredClone(first.referenceSolution))
    expect(stepOf(store)).toBe('fly')
  })

  it('goes back to the gate if it is taken away, past the windows since', () => {
    const store = placed()
    store.noteWindows({ card: null, note: false })
    signpost(store)
    expect(stepOf(store)).toBe('place-alb')
    store.applyEdit((scene) => removeResource(scene, 'igw'))
    expect(stepOf(store)).toBe('place-igw')
  })

  it('doesn’t count its steps; Level 2 is the first that does', () => {
    first.narration.forEach((_, index) => expect(stepCount(first, index)).toBeNull())
    const second = LEVELS[1]!
    expect(stepCount(second, 0)).toBe(`Step 1 of ${second.narration.length}`)
    expect(stepCount(second, 99)).toBe(
      `Step ${second.narration.length} of ${second.narration.length}`,
    )
  })
})

describe('a tour in a level file', () => {
  const errorsWith = (change: (level: Level) => void) => {
    const copy = structuredClone(first)
    change(copy)
    return validateLevel(copy, Object.keys(FACT_CARDS))
  }

  it('is refused for a light that isn’t there, a pose he hasn’t got, or nothing to say', () => {
    expect(errorsWith(() => undefined)).toEqual([])
    expect(errorsWith((level) => (level.tour!.opening[1]!.light = ['tray', 'moon']))).toEqual([
      'tour.opening[1].light: there is no "moon" to light',
    ])
    expect(errorsWith((level) => (level.tour!.steps[0]!.light = ['subnet:public-z']))).toEqual([
      'tour.steps[0].light: there is no "subnet:public-z" to light',
    ])
    expect(
      errorsWith((level) => Object.assign(level.tour!.farewell, { pose: 'asleep', says: ' ' })),
    ).toEqual([
      "tour.farewell.says: expected Professor Oktas's words",
      'tour.farewell.pose: expected one of idle, pointing, pointing-left, pleased',
    ])
  })

  it('and a greeting is refused for the same, for nothing said, or beside a tour', () => {
    const skyway = LEVELS.find((level) => level.greeting)!
    const wrong = (change: (level: Level) => void) => {
      const copy = structuredClone(skyway)
      change(copy)
      return validateLevel(copy, Object.keys(FACT_CARDS))
    }
    expect(wrong(() => undefined)).toEqual([])
    expect(wrong((level) => (level.greeting![0]!.light = ['cloud:nat', 'cloud:moon']))).toEqual([
      'greeting[0].light: there is no "cloud:moon" to light',
    ])
    expect(wrong((level) => (level.greeting = []))).toEqual([
      'greeting: expected a list of what Professor Oktas says, one thing at least',
    ])
    expect(errorsWith((level) => (level.greeting = [{ says: 'Hello!', light: [] }]))).toEqual([
      'greeting: a level with a tour has no greeting too: he welcomes the player in it',
    ])
    // Level 1 has no weather station.
    expect(errorsWith((level) => (level.tour!.opening[0]!.light = ['station']))).toEqual([
      'tour.opening[0].light: there is no "station" to light',
    ])
  })

  it('is refused if he misses one of the narrator’s steps, which would leave it dark', () => {
    const errors = errorsWith((level) => level.tour!.steps.splice(2, 1))
    expect(errors[0]).toMatch(/^tour\.steps\[2\]\.step: expected "place-igw"/)
  })

  it('and so is a step that waits for a window or a card there isn’t', () => {
    const waits = (id: string, wrong: Record<string, string>) =>
      errorsWith((level) =>
        Object.assign(level.narration.find((step) => step.id === id)!.advanceWhen, wrong),
      )
    expect(waits('close-note', { window: 'curtain' })).toEqual([
      'narration[3].advanceWhen.window: expected one of note, card',
    ])
    expect(waits('open-subnet', { subjectId: 'public-z' })).toEqual([
      'narration[4].advanceWhen.subjectId: there is nothing called "public-z" to open',
    ])
  })
})
