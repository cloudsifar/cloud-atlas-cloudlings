// Crowd playback: how the engine's crowd record is placed on the clock and the ground.
//
// Nothing here is AWS behaviour (that is tested in tests/engine/auto-scaling.test.ts);
// these tests pin the pace and legibility Simon asked for (ADR 0012): groups 5 s apart,
// one kite per Cloudling, a fleet that visibly grows and shrinks, a dial that moves,
// and a CloudWatch log that says what happened.

import { describe, expect, it } from 'vitest'
import {
  ALARM_AT,
  alarmAt,
  answeredSpells,
  crowdClock,
  crowdCuesBetween,
  crowdLog,
  crowdRealDuration,
  crowdRealTime,
  crowdRunDuration,
  crowdShower,
  crowdSpots,
  dialCpuAt,
  fateOf,
  fleetSizes,
  fleetViewAt,
  isSteady,
  memberViewAt,
  memberVisits,
  membersTimedOut,
  RISE_TICKS,
  SHOWER_CYCLE,
  TICK_DURATION,
  WALK_TICKS,
} from '../../src/game/crowdPlayback'
import { SHOWER_DELAY, SHOWER_LENGTH } from '../../src/game/playback'
import { LEVELS, MAX_CROWD, runLevel } from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.id === 5)!
const solved = runLevel(level, level.referenceSolution).crowd!
const unsolved = runLevel(level, level.initialScene).crowd!
const at = (minute: number, fraction = 0) => (minute + fraction) * TICK_DURATION

describe('the pace of Crowd Day', () => {
  it('brings each new group on five seconds after the one before', () => {
    const arrivals = level.events
      .filter((event) => event.kind === 'crowd-arrives')
      .map((event) => event.atTick * TICK_DURATION)
    const gaps = arrivals.slice(1).map((time, index) => time - arrivals[index]!)
    expect(gaps.length).toBeGreaterThan(1)
    expect(gaps.every((gap) => gap === 5000)).toBe(true)
  })

  it('lasts about half a minute, slow enough to watch', () => {
    expect(crowdRunDuration(solved)).toBeGreaterThan(30000)
  })

  it('has a place on the ground for the biggest crowd a level may have', () => {
    expect(crowdSpots(level.population).length).toBeGreaterThanOrEqual(MAX_CROWD)
  })
})

describe('one Cloudling in the crowd', () => {
  const spot = { x: 500, y: 612 }
  // Member 4 is the first newcomer: it arrives with the first group and leaves with the last.
  const visits = memberVisits(solved, 4)

  it('arrives with its group and leaves with it', () => {
    expect(visits).toEqual([{ arrive: 2, leave: 22 }])
  })

  it('walks on with its kite in hand, then sends it up to the load balancer before it counts', () => {
    const walking = memberViewAt(solved, 4, spot, at(2 - WALK_TICKS / 2))
    expect(walking?.walking).toBe(true)
    expect(walking?.aloft).toBe(0)
    expect(walking?.feet.x).not.toBe(spot.x)
    // Standing at its place, its kite on the way up.
    const sending = memberViewAt(solved, 4, spot, at(2 - RISE_TICKS / 2))
    expect(sending?.feet).toEqual(spot)
    expect(sending!.aloft > 0 && sending!.aloft < 1).toBe(true)
    // Its kite reaches the load balancer as the minute it counts begins, and stays attached.
    const standing = memberViewAt(solved, 4, spot, at(3))
    expect(standing?.aloft).toBe(1)
    expect(standing?.sag).toBe(0)
    expect(standing?.fate).toBe('delivered')
  })

  it('is not on the field before it sets off, nor after it has reeled in and walked away', () => {
    expect(memberViewAt(solved, 4, spot, at(0))).toBeNull()
    const reeling = memberViewAt(solved, 4, spot, at(22 + RISE_TICKS / 2))
    expect(reeling!.aloft > 0 && reeling!.aloft < 1).toBe(true)
    expect(reeling?.feet).toEqual(spot)
    expect(memberViewAt(solved, 4, spot, at(22 + WALK_TICKS + RISE_TICKS + 0.1))).toBeNull()
  })

  it('a regular is there from the start, and its kite floats up during the first minute', () => {
    expect(memberViewAt(solved, 0, spot, 0)?.aloft).toBe(0)
    expect(memberViewAt(solved, 0, spot, at(0, RISE_TICKS / 2))?.aloft).toBeGreaterThan(0)
    expect(memberViewAt(solved, 0, spot, at(1))?.aloft).toBe(1)
  })

  it('a kite knocked loose falls, lies on the ground while there is no room, and rises when there is', () => {
    // A 60% target: at minute 6, 19 Cloudlings find room for 15, until more instances
    // serve from minute 8. Find a kite that has no room at minute 6.
    const scene = structuredClone(level.referenceSolution)
    for (const resource of scene.resources)
      if (resource.kind === 'auto-scaling-group') resource.scaling = { targetCpuPercent: 60 }
    const record = runLevel(level, scene).crowd!
    expect(record.ticks[6]?.dropped).toBeGreaterThan(0)
    expect(record.ticks[8]?.dropped).toBe(0)
    const member = Array.from({ length: 19 }, (_, index) => index).find(
      (index) => memberViewAt(record, index, spot, at(6, 0.6))?.fate === 'timed-out',
    )!
    // It reached the load balancer, then fell…
    expect(memberViewAt(record, member, spot, at(6, 0.01))!.sag).toBeLessThan(0.1)
    expect(memberViewAt(record, member, spot, at(6, 0.6))?.sag).toBe(1)
    // …lay on the ground while there was no room…
    expect(memberViewAt(record, member, spot, at(7, 0.6))?.sag).toBe(1)
    // …and rose to attach again once new instances were serving.
    const rising = memberViewAt(record, member, spot, at(8, 0.2))!.sag
    expect(rising > 0 && rising < 1).toBe(true)
    expect(memberViewAt(record, member, spot, at(8, 0.6))?.sag).toBe(0)
  })

  it('a kite with no room sags; with room it flies', () => {
    // Two small instances, nineteen Cloudlings from minute 6: nine have no room.
    const sagging = Array.from({ length: 19 }, (_, member) =>
      memberViewAt(unsolved, member, spot, at(7)),
    ).filter((view) => view && view.sag === 1)
    expect(sagging).toHaveLength(9)
    expect(memberViewAt(solved, 4, spot, at(7))?.sag).toBe(0)
  })
})

describe('the rain on a crowd', () => {
  // Simon, 23 December 2026: "give 4 5 6 and 12 the new showers" (ADR 0062): a shower a
  // second after the answer, as for every Cloudling outside a crowd (ADR 0054).
  const runs = LEVELS.filter((each) => each.crowd).flatMap((each) =>
    [each.initialScene, each.referenceSolution].flatMap((scene) => {
      const record = runLevel(each, scene, each.narration.length - 1).crowd
      const built = scene === each.referenceSolution
      return record ? [{ name: `Level ${each.id}`, built, record }] : []
    }),
  )
  const membersOf = (record: (typeof runs)[number]['record']) =>
    Array.from({ length: Math.max(...record.ticks.map((tick) => tick.demand)) }, (_, m) => m)

  it('covers the four levels with a crowd', () => {
    expect([...new Set(runs.map(({ name }) => name))]).toEqual([
      'Level 4',
      'Level 5',
      'Level 6',
      'Level 12',
    ])
  })

  it('reads the clock both ways, however fast a minute plays', () => {
    for (const { record } of runs)
      for (let time = 0; time <= crowdRealDuration(record); time += 170)
        expect(crowdRealTime(record, crowdClock(record, time))).toBeCloseTo(time, 3)
  })

  it('falls a second after an answer, for as long as a shower lasts, then now and then', () => {
    let showers = 0
    let again = 0
    for (const { record } of runs)
      for (const member of membersOf(record))
        for (const { from, to } of answeredSpells(record, member)) {
          expect(to).toBeGreaterThan(from)
          const raining = (after: number) => crowdShower(record, member, from + after).strength > 0
          const lasts = (after: number) => from + after < to
          if (lasts(SHOWER_DELAY - 1)) expect(raining(SHOWER_DELAY - 1)).toBe(false)
          if (!lasts(SHOWER_DELAY + SHOWER_LENGTH)) continue
          showers++
          expect(raining(SHOWER_DELAY + SHOWER_LENGTH / 2)).toBe(true)
          const dry = SHOWER_DELAY + SHOWER_LENGTH + 1
          if (lasts(dry)) expect(raining(dry)).toBe(false)
          const next = SHOWER_DELAY + SHOWER_CYCLE + SHOWER_LENGTH / 2
          // Another only when there is time for all of it before the run lands (ADR 0075).
          const inTime = from + SHOWER_DELAY + SHOWER_CYCLE + SHOWER_LENGTH
          if (lasts(next + SHOWER_LENGTH) && from + next < crowdRealDuration(record)) {
            expect(raining(next)).toBe(inTime <= crowdRealDuration(record))
            if (inTime <= crowdRealDuration(record)) again++
          }
        }
    expect(showers).toBeGreaterThan(50)
    expect(again).toBeGreaterThan(20)
  })

  it('falls once on a week that never changes, and the run lands as it ends (Level 4)', () => {
    // Simon, 31 December 2026: "Rain from internet gateway, then deluge, celebration, done."
    const steady = runs.filter(({ record }) => isSteady(record))
    expect([...new Set(steady.map(({ name }) => name))]).toEqual(['Level 4'])
    for (const { record } of steady) {
      const lands = crowdRealDuration(record)
      expect(lands).toBeLessThan(4500)
      for (const member of membersOf(record)) {
        if (fateOf(member, record.ticks[0]!) !== 'delivered') continue
        let started = 0
        let raining = false
        let last = 0
        for (let time = 0; time < lands; time += 20) {
          const falls = crowdShower(record, member, time).strength > 0
          if (falls && !raining) started++
          if (falls) last = time
          raining = falls
        }
        expect(started).toBe(1)
        expect(lands - last).toBeLessThan(100)
      }
    }
  })

  it('never falls on a Cloudling whose kite has no answer', () => {
    let waiting = 0
    for (const { record } of runs) {
      const spots = crowdSpots([], MAX_CROWD)
      for (const member of membersOf(record))
        for (let time = 0; time < crowdRealDuration(record); time += 330) {
          const view = memberViewAt(record, member, spots[member]!, crowdClock(record, time))
          const { strength, answered } = crowdShower(record, member, time)
          expect(strength).toBeGreaterThanOrEqual(0)
          expect(strength).toBeLessThanOrEqual(1)
          if (strength > 0) expect(answered).toBe(true)
          if (view && view.fate !== 'delivered') {
            waiting++
            expect(strength).toBe(0)
          }
        }
    }
    expect(waiting).toBeGreaterThan(100)
  })

  it('reaches everyone who is answered for long enough, in every one of the four', () => {
    for (const { name, built, record } of runs) {
      const rained = membersOf(record).filter((member) =>
        answeredSpells(record, member).some(({ from, to }) => to - from > SHOWER_DELAY + 1),
      )
      if (built) expect(`${name}: ${rained.length > 2}`).toBe(`${name}: true`)
      for (const member of rained) {
        const { from } = answeredSpells(record, member).find(
          (spell) => spell.to - spell.from > SHOWER_DELAY + 1,
        )!
        expect(crowdShower(record, member, from + SHOWER_DELAY + 0.5).strength).toBeGreaterThan(0)
      }
    }
  })
})

describe('the fleet', () => {
  it('grows 2 → 4 → 8 → 16 and shrinks back for the reference solution', () => {
    expect(fleetSizes(solved)).toEqual([2, 4, 8, 16, 8, 4, 2])
  })

  it('shows instances launching from the moment the alarm rings, and serving two minutes later', () => {
    expect(fleetViewAt(solved, 'asg', at(2, ALARM_AT - 0.05))?.launching).toBe(0)
    const launched = fleetViewAt(solved, 'asg', at(2, ALARM_AT + 0.05))
    expect(launched?.launching).toBe(2)
    expect(launched?.serving).toBe(2)
    const halfway = fleetViewAt(solved, 'asg', at(3, 0.5))?.launchProgress ?? 0
    expect(halfway > 0 && halfway < 1).toBe(true)
    expect(fleetViewAt(solved, 'asg', at(4))).toMatchObject({ serving: 4, launching: 0 })
  })

  it('fades out the instances it removes, then shows the smaller fleet', () => {
    const removing = fleetViewAt(solved, 'asg', at(15, 0.9))
    expect(removing?.leaving).toBe(8)
    expect(removing!.leaveFade).toBeGreaterThan(0.5)
    expect(fleetViewAt(solved, 'asg', at(16))?.serving).toBe(8)
  })

  it('knows whether a load balancer sends it kites', () => {
    expect(fleetViewAt(solved, 'asg', at(1))?.attached).toBe(true)
  })
})

describe('the CloudWatch dial and alarm', () => {
  it('moves the needle from one minute’s CPU to the next rather than jumping', () => {
    // Minute 3: 90% (nine kites, room for ten). Minute 4: 45% (room for twenty).
    expect(dialCpuAt(solved, at(4))).toBe(90)
    const moving = dialCpuAt(solved, at(4, 0.15))
    expect(moving < 90 && moving > 45).toBe(true)
    expect(dialCpuAt(solved, at(4, 0.6))).toBe(45)
  })

  it('shows a minute’s alarm from the moment it is decided', () => {
    expect(alarmAt(solved, at(2, ALARM_AT - 0.05))).toBe('ok')
    expect(alarmAt(solved, at(2, ALARM_AT + 0.05))).toBe('high-cpu')
  })
})

describe('the CloudWatch log', () => {
  const lines = crowdLog(solved, 50).map((entry) => `${entry.minute}: ${entry.text}`)

  it('says when each group arrives, what the alarm did, and when new instances serve', () => {
    expect(lines).toContain('2: 5 more arrive: 9 Cloudlings, room for 10, CPU 90%')
    expect(lines).toContain('2: ALARM: CPU above 50%. Launching 2 instances')
    expect(lines).toContain('4: 2 new instances serving: room for 20, CPU 45%')
    expect(lines).toContain('15: ALARM: CPU below 50%. Removing 8 instances')
  })

  it('says how many kites timed out, and when, when there is not enough room', () => {
    const unsolvedLines = crowdLog(unsolved, null).map((entry) => `${entry.minute}: ${entry.text}`)
    expect(unsolvedLines).toContain('6: 9 kites timed out: no room (HTTP 504)')
  })

  it('counts the Cloudlings whose kites timed out, not kite-minutes', () => {
    expect(membersTimedOut(solved)).toBe(0)
    const timedOut = membersTimedOut(unsolved)
    expect(timedOut > 0 && timedOut <= MAX_CROWD).toBe(true)
  })
})

describe('sound', () => {
  it('is quiet in a steady minute: cues only mark changes', () => {
    // Minute 5 changes nothing: same crowd, same fleet, no alarm.
    expect(crowdCuesBetween(solved, at(5), at(6) - 1)).toEqual([])
  })

  it('rings the bell when the alarm goes into ALARM', () => {
    const cues = crowdCuesBetween(solved, at(2), at(3))
    expect(cues.some((cue) => cue.sound === 'alarm-bell')).toBe(true)
  })
})
