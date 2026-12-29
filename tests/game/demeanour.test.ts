// A Cloudling's demeanour is its last flight's, until the next one (ADR 0062). Simon, 23
// December 2026: "Their demeanour should not change until I fly a kite. For example, all 4
// are disappointed, I change one thing - all 4 are still disappointed. I fly kites and 1
// cloudling is now happy while the other 3 are disappointed ... So they go from pose 3 to
// pose 1 while kites are in flight, then either pose 2 or pose 3 depending on the result."

import { describe, expect, it } from 'vitest'
import { removeResource } from '../../src/game/edits'
import { moodAfter, standingResults } from '../../src/game/aftermath'
import { cloudlingArtId, faceArtId } from '../../src/game/art'
import { cloudlingPosition } from '../../src/game/layout'
import { SNAP_DURATION } from '../../src/game/render'
import { loadSavedData, updateSettings } from '../../src/game/storage'
import { createStore, type Store } from '../../src/game/store'
import { LEVELS, populationAt, type Kite, type Level } from '../../src/levels'
import { flyAndLand, openSky, picturesIn, withPictures } from './skyRecorder'

const levelCalled = (slug: string): Level => LEVELS.find((each) => each.slug === slug)!
const sharedGround = levelCalled('shared-ground')
const wrongKite = levelCalled('the-wrong-kite')

/** Every Cloudling on the ground: its picture, and where across the ground it stands. */
const poses = (calls: string[]) =>
  picturesIn(calls, 'cloudling.')
    .filter(({ id }) => !id.startsWith('cloudling.costume.'))
    .map(({ id, at }) => `${id} at ${Math.round(at.x)}`)
/**
 * The same, as their last flight left them: an attacker who was turned away stamps again now
 * and then (Simon, 29 December 2026), a foot up for a moment and a shudder as it lands, and is
 * in the same mood all the while.
 */
const demeanours = (calls: string[]) =>
  poses(calls).map((pose) =>
    pose.replace(
      /\.(?:stamp|stand) at (\d+)$/,
      (_, x) => `.stand at ${290 + Math.round((Number(x) - 290) / 112) * 112}`,
    ),
  )
/** Every kite in the sky, on the ground or in a hand, and where. */
const kites = (calls: string[]) =>
  picturesIn(calls, 'kite.').map(({ id, at }) => `${id} at ${Math.round(at.x)},${Math.round(at.y)}`)

const inPose = (kite: Kite, mood: string) =>
  `${cloudlingArtId(kite.kind, mood, kite.look)} at ${cloudlingPosition(kite.groundPosition).x}`
const peopleOf = (store: Store) => {
  const state = store.getState()
  return populationAt(state.level, state.narrationIndex)
}
const outcomeOf = (store: Store, kite: Kite) =>
  store.getState().lastRun!.kiteRuns.find((each) => each.kite.id === kite.id)!.result.outcome
/** How a mood is left once the flight is over: a stamped foot is down again (ADR 0062). */
const leftAs = (mood: string) => (mood === 'stamp' ? 'stand' : mood)
/** The pose each named Cloudling should be in once the last flight has landed. */
const posesDue = (store: Store) =>
  peopleOf(store).map((kite) => inPose(kite, leftAs(moodAfter(kite.kind, outcomeOf(store, kite)))))

describe('Level 10, as Simon played it', () => {
  it('changes no one until the kites fly, then shows each how its own flight went', () =>
    withPictures((frames) => {
      const store = createStore(sharedGround)
      const sky = openSky(store, frames)
      const standing = peopleOf(store).map((kite) => inPose(kite, 'idle'))
      expect(poses(sky.draw(1000))).toEqual(standing)

      const landed = flyAndLand(store, sky, 1000)
      expect(poses(landed)).toEqual(posesDue(store))
      const disappointed = poses(landed).filter((pose) => pose.includes('.droop'))
      expect(disappointed.length).toBeGreaterThan(0)

      // The whole answer built, one change after another, and not a kite flown.
      const { initialScene, referenceSolution } = sharedGround
      let time = 5000
      for (const part of Object.keys(referenceSolution) as (keyof typeof referenceSolution)[]) {
        store.applyEdit((scene) => ({ ...scene, [part]: structuredClone(referenceSolution[part]) }))
        expect(poses(sky.draw((time += 1000)))).toEqual(poses(landed))
      }
      expect(store.getState().scene).not.toEqual(initialScene)
      expect(poses(sky.draw(60_000))).toEqual(poses(landed))

      // Pose 1 while the kites are up, then each by its own result.
      store.startRun()
      sky.view.play()
      expect(poses(sky.draw(60_100))).toEqual(standing)
      expect(poses(sky.draw(61_500))).toEqual(standing)
      store.finishRun()
      const again = poses(sky.draw(90_000))
      expect(again).toEqual(posesDue(store))
      expect(again).not.toEqual(poses(landed))
    }))

  it('leaves the kites where they came down, too', () =>
    withPictures((frames) => {
      const store = createStore(sharedGround)
      const sky = openSky(store, frames)
      sky.draw(1000)
      flyAndLand(store, sky, 1000)
      const landed = sky.draw(4000)
      store.applyEdit((scene) => ({
        ...scene,
        securityGroups: structuredClone(sharedGround.referenceSolution.securityGroups),
      }))
      expect(store.getState().lastRunIsCurrent).toBe(false)
      expect(kites(sky.draw(4000))).toEqual(kites(landed))
    }))

  it('gives each speech bubble the face of the pose', () =>
    withPictures((frames) => {
      const store = createStore(sharedGround)
      const sky = openSky(store, frames)
      let time = 1000
      const facesAgree = (moodOf: (kite: Kite) => string) => {
        for (const kite of peopleOf(store)) {
          sky.draw((time += 1000))
          const feet = cloudlingPosition(kite.groundPosition)
          sky.click({ x: feet.x, y: feet.y - 30 })
          const calls = sky.draw((time += 500))
          expect(poses(calls)).toContain(inPose(kite, moodOf(kite)))
          expect(picturesIn(calls, 'face.').map(({ id }) => id)).toEqual([
            faceArtId(kite.kind, moodOf(kite), kite.look),
          ])
          sky.click({ x: feet.x, y: feet.y - 30 }) // and closed again
        }
      }
      const byResult = (kite: Kite) => moodAfter(kite.kind, outcomeOf(store, kite))
      facesAgree(() => 'idle')
      store.startRun()
      sky.view.play()
      const [first] = peopleOf(store)
      const feet = cloudlingPosition(first!.groundPosition)
      sky.draw((time += 100))
      sky.click({ x: feet.x, y: feet.y - 30 })
      expect(picturesIn(sky.draw((time += 100)), 'face.').map(({ id }) => id)).toEqual([
        faceArtId(first!.kind, 'idle', first!.look),
      ])
      sky.click({ x: feet.x, y: feet.y - 30 })
      store.finishRun()
      facesAgree(byResult)
      store.applyEdit(() => structuredClone(sharedGround.referenceSolution))
      facesAgree(byResult)
    }))
})

describe('every level', () => {
  for (const level of LEVELS)
    it(`gives nothing away on Level ${level.id} while the kites are up`, () =>
      withPictures((frames) => {
        const store = createStore(level)
        const sky = openSky(store, frames)
        sky.draw(1000)
        // At the opening, and at the end of the story, with everything built.
        for (const from of [1000, 90_000]) {
          store.startRun()
          sky.view.play()
          // As the kites leave the hand: at once, or when any strings have snapped.
          const setOff = poses(sky.draw(from + 100))
          const flying = setOff.some((pose) => pose.includes('.stamp'))
            ? poses(sky.draw(from + SNAP_DURATION + 100))
            : setOff
          expect(flying.length).toBeGreaterThan(0)
          expect(flying.filter((pose) => !pose.includes('.idle'))).toEqual([])
          store.finishRun()
          store.applyEdit(() => structuredClone(level.referenceSolution))
          level.narration.forEach(() => store.acknowledgeNarration())
          sky.draw(90_000)
        }
      }))

  for (const level of LEVELS)
    it(`keeps Level ${level.id}'s Cloudlings as their flight left them, whatever is built`, () =>
      withPictures((frames) => {
        const store = createStore(level)
        const sky = openSky(store, frames)
        sky.draw(1000)
        const { referenceSolution, lockedIds } = level
        const flyThenBuild = (from: number) => {
          const landed = demeanours(flyAndLand(store, sky, from))
          expect(landed.some((pose) => !pose.includes('.idle'))).toBe(true)
          const was = structuredClone(store.getState().scene)
          for (const [index, next] of [
            structuredClone(referenceSolution),
            was,
            // Every cloud the player may take out, taken out.
            was.resources
              .filter((each) => !lockedIds.includes(each.id))
              .reduce((rest, each) => removeResource(rest, each.id), was),
            structuredClone(referenceSolution),
          ].entries()) {
            store.applyEdit(() => next)
            expect(demeanours(sky.draw(from + 1000 * (index + 1)))).toEqual(landed)
          }
        }
        flyThenBuild(1000)
        // And at the end of its story, with everything built (Level 12: the opening night).
        level.narration.forEach(() => store.acknowledgeNarration())
        flyThenBuild(10_000)
      }))
})

// Simon, 25 December 2026: "Remaining on one foot makes him look odd, like a statue,
// especially when the other cloudlings are jumping up and down in celebration."
describe('an attacker who is stopped', () => {
  /** The pictures each of Level 7's attackers is shown with from the kites going up, and when. */
  function shownThrough(frames: Set<FrameRequestCallback>) {
    const store = createStore({ ...wrongKite, initialScene: wrongKite.referenceSolution })
    const sky = openSky(store, frames)
    sky.draw(1000)
    store.startRun()
    sky.view.play()
    const attackers = wrongKite.population.filter((kite) => kite.kind === 'hostile')
    const shown = attackers.map(() => [] as { pose: string; from: number }[])
    const look = (time: number) => {
      const drawn = poses(sky.draw(time))
      // A quiet sky is drawn less often (framePacing.ts): nothing drawn, nothing changed.
      if (drawn.length === 0) return
      attackers.forEach((kite, index) => {
        const pose = /\.(\w+) at/.exec(drawn[kite.groundPosition]!)![1]!
        if (pose !== shown[index]!.at(-1)?.pose) shown[index]!.push({ pose, from: time })
      })
    }
    // Every 40 milliseconds for longer than the flight takes, whoever is stopped first.
    for (let time = 1040; time < 60_000; time += 40) look(time)
    store.finishRun()
    for (const time of [60_100, 75_000, 90_000]) look(time)
    return shown
  }

  it('stamps three times, puts his foot down, and stamps once more every 2.6 seconds', () =>
    withPictures((frames) => {
      for (const shown of shownThrough(frames)) {
        const [first, ...after] = shown
        expect(first!.pose).toBe('idle')
        // A foot up, a foot down, and always down in the end.
        after.forEach(({ pose }, index) => expect(pose).toBe(index % 2 ? 'stand' : 'stamp'))
        const stamps = after
          .filter(({ pose, from }) => pose === 'stamp' && from < 60_000)
          .map(({ from }) => from)
        const gaps = stamps.slice(1).map((from, index) => from - stamps[index]!)
        // Three in a row as his kite falls…
        for (const gap of gaps.slice(0, 2)) expect(gap).toBeLessThanOrEqual(480)
        // …then as often as the Cloudlings who got their answers hop: seen every 40 or 50
        // milliseconds, so to within two of those.
        expect(gaps.length).toBeGreaterThan(10)
        for (const gap of gaps.slice(3)) expect(Math.abs(gap - 2600)).toBeLessThanOrEqual(100)
      }
    }))

  it('stands on both feet at once, and stays so, where motion is reduced', () =>
    withPictures((frames) => {
      const before = loadSavedData().settings.reducedMotion
      updateSettings({ reducedMotion: true })
      try {
        for (const shown of shownThrough(frames)) {
          expect(shown.map(({ pose }) => pose)).toEqual(['idle', 'stand'])
        }
      } finally {
        updateSettings({ reducedMotion: before })
      }
    }))
})

describe('an attacker who got in', () => {
  /** Level 7's three attackers in, then the way they came closed. */
  function closedBehindThem(frames: Set<FrameRequestCallback>) {
    const store = createStore(wrongKite)
    const sky = openSky(store, frames)
    sky.draw(1000)
    flyAndLand(store, sky, 1000)
    const landed = sky.draw(4000)
    store.applyEdit(() => structuredClone(wrongKite.referenceSolution))
    return { store, sky, landed }
  }
  const attackers = wrongKite.population.filter((kite) => kite.kind === 'hostile')

  it('stays in, laughing, after the way in is closed: only a flight can show that', () =>
    withPictures((frames) => {
      const { sky, landed } = closedBehindThem(frames)
      expect(poses(landed).filter((pose) => pose.includes('.snicker'))).toHaveLength(3)
      const after = sky.draw(4000)
      expect(poses(after)).toEqual(poses(landed))
      expect(kites(after)).toEqual(kites(landed))
      const compromised = (calls: string[]) =>
        calls.filter((call) => /^fillText\(.*compromised/.test(call)).length
      expect(compromised(after)).toBe(compromised(landed))
      expect(compromised(after)).toBeGreaterThan(0)
    }))

  it('has his string snapped as the next flight begins, before a kite goes up', () =>
    withPictures((frames) => {
      const { store, sky } = closedBehindThem(frames)
      sky.draw(10_000)
      const inHand = kites(openSky(createStore(wrongKite), frames).draw(10_100))
      store.startRun()
      sky.view.play()
      const snapping = sky.draw(10_100)
      for (const kite of attackers) expect(poses(snapping)[kite.groundPosition]).toContain('.stamp')
      const green = (all: string[]) => all.filter((each) => each.startsWith('kite.friendly'))
      expect(green(kites(snapping))).toEqual(green(inHand))
      // Then the flight, everyone in pose 1; and he is turned away.
      const flying = sky.draw(10_000 + SNAP_DURATION + 200)
      expect(poses(flying)).toEqual(wrongKite.population.map((kite) => inPose(kite, 'idle')))
      store.finishRun()
      const landed = poses(sky.draw(60_000))
      expect(landed).toEqual(posesDue(store))
      expect(landed.filter((pose) => pose.includes('.stand'))).toHaveLength(3)
    }))

  it('is not sent home first when the next flight lets him in again', () =>
    withPictures((frames) => {
      const store = createStore(wrongKite)
      const sky = openSky(store, frames)
      sky.draw(1000)
      flyAndLand(store, sky, 1000)
      sky.draw(10_000)
      store.startRun()
      sky.view.play()
      expect(poses(sky.draw(10_400))).toEqual(
        wrongKite.population.map((kite) => inPose(kite, 'idle')),
      )
    }))
})

describe('what the last flight still says of a Cloudling', () => {
  it('is nothing before it has flown', () => {
    for (const level of LEVELS) expect(standingResults(createStore(level).getState())).toEqual({})
  })

  it('is its result, on the business it flew on', () => {
    const store = createStore(sharedGround)
    store.startRun()
    store.finishRun()
    store.applyEdit(() => structuredClone(sharedGround.referenceSolution))
    const standing = standingResults(store.getState())
    for (const kite of peopleOf(store))
      expect(standing[kite.id]).toEqual({ outcome: outcomeOf(store, kite), sameBusiness: true })
  })

  it('is its mood alone once it has moved on to other business, and nothing if it changes sides', () => {
    let movedOn = 0
    let changedSides = 0
    for (const level of LEVELS)
      level.narration.forEach((_, index) => {
        const now = populationAt(level, index)
        const before = populationAt(level, Math.max(0, index - 1))
        const state = createStore(level)
        state.startRun()
        state.finishRun()
        const flown = state.getState()
        const standing = standingResults({
          ...flown,
          narrationIndex: index,
          flown: { ...flown.flown!, narrationIndex: Math.max(0, index - 1) },
        })
        for (const kite of now) {
          const then = before.find((each) => each.id === kite.id)
          if (!then || !flown.lastRun!.kiteRuns.some((each) => each.kite.id === kite.id)) continue
          if (then.kind !== kite.kind) {
            changedSides++
            expect(standing[kite.id]).toBeUndefined()
          } else if (JSON.stringify(then) !== JSON.stringify(kite)) {
            movedOn++
            expect(standing[kite.id]!.sameBusiness).toBe(false)
          } else expect(standing[kite.id]!.sameBusiness).toBe(true)
        }
      })
    expect(movedOn).toBeGreaterThan(0) // Level 9's operator, Level 10's artists
    expect(changedSides).toBeGreaterThan(0) // Level 12's Akane
  })
})
