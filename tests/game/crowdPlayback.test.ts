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
  RAIN_TAIL,
  rainEasing,
  rainWeight,
  TICK_DURATION,
  WALK_TICKS,
} from '../../src/game/crowdPlayback'
import { SHOWER_DELAY, SHOWER_FADE, SHOWER_LENGTH } from '../../src/game/playback'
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
    // …by the end of the minute: a group's kites go up, and fall, a little after one another.
    expect(memberViewAt(record, member, spot, at(6, 0.95))?.sag).toBe(1)
    // …lay on the ground while there was no room…
    expect(memberViewAt(record, member, spot, at(7, 0.6))?.sag).toBe(1)
    // …and rose to attach again once new instances were serving.
    const rising = memberViewAt(record, member, spot, at(8, 0.2))!.sag
    expect(rising > 0 && rising < 1).toBe(true)
    expect(memberViewAt(record, member, spot, at(8, 0.6))?.sag).toBe(0)
  })

  it('a kite that has connected stays up: first come, first served', () => {
    // Simon, 2 January 2027: "During the sequence successful kites come down then go up again".
    const fates = (record: typeof solved, member: number) =>
      record.ticks.map((_, index) => fateOf(record, member, index))
    for (let member = 0; member < 40; member++) {
      const mine = fates(unsolved, member).filter((fate) => fate !== null)
      // Ten have room, and keep it until they go home; the thirty who come after never do.
      expect(new Set(mine)).toEqual(new Set([member < 10 ? 'delivered' : 'timed-out']))
      const sags = unsolved.ticks.map(
        (_, index) => memberViewAt(unsolved, member, spot, at(index, 0.95))?.sag ?? 0,
      )
      if (member < 10) expect(Math.max(...sags)).toBe(0)
    }
    // In any crowd, a minute that answers as many as the last, or more, drops nobody; and the
    // engine's counts are kept to the kite.
    for (const each of LEVELS.filter((candidate) => candidate.crowd))
      for (const scene of [each.initialScene, each.referenceSolution]) {
        const record = runLevel(each, scene, each.narration.length - 1).crowd!
        record.ticks.forEach((tick, index) => {
          const now = Array.from({ length: tick.demand }, (_, m) => fateOf(record, m, index))
          const count = (fate: string) => now.filter((mine) => mine === fate).length
          expect(count('timed-out')).toBe(tick.dropped)
          expect(count('blocked')).toBe(tick.blocked)
          const before = index > 0 ? record.ticks[index - 1]! : null
          const held = now.filter((_, m) => before && fateOf(record, m, index - 1) === 'delivered')
          if (count('delivered') < held.length) return
          for (const [m, fate] of now.entries())
            if (before && fateOf(record, m, index - 1) === 'delivered')
              expect(fate).toBe('delivered')
        })
      }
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

  it('falls from a second after an answer, without a break, until the kite comes down', () => {
    // Simon, 2 January 2027: "there are bursts of rain, then a deluge then a dribble then a
    // deluge. […] successful kites should remain up. They have a connection so the data is
    // flowing." It used to fall for 2.4 seconds in every 7.2.
    let long = 0
    for (const { record } of runs)
      for (const member of membersOf(record))
        for (const { from, to, leaves } of answeredSpells(record, member)) {
          expect(to).toBeGreaterThan(from)
          const rain = (time: number) => crowdShower(record, member, time).strength
          if (to - from > SHOWER_DELAY) expect(rain(from + SHOWER_DELAY - 1)).toBe(0)
          // The day's last rain eases off before the run lands.
          let eases = crowdRealDuration(record)
          while (rainEasing(record, eases) < 1) eases -= 20
          const steady = Math.min(to - SHOWER_FADE, eases)
          for (let time = from + SHOWER_DELAY + SHOWER_FADE; time < steady; time += 90)
            expect(rain(time)).toBeCloseTo(1, 6)
          if (steady - from > SHOWER_DELAY + 3 * SHOWER_LENGTH) long++
          // It thins out over one who goes home connected, and has stopped for one cut off.
          if (!Number.isFinite(to) || to - from <= SHOWER_DELAY + SHOWER_FADE) continue
          if (leaves && to < eases) expect(rain(to + 1)).toBeGreaterThan(0.9)
          if (leaves) expect(rain(to + RAIN_TAIL)).toBe(0)
          else expect(rain(to)).toBe(0)
        }
    expect(long).toBeGreaterThan(40)
  })

  it('swells to a deluge as they connect and thins to a shower as they leave (Level 5)', () => {
    // "When its just the 4 we start with there is a steady shower which eventually stops
    // before we reach step 2."
    const raining = (record: typeof solved, time: number) =>
      membersOf(record).reduce((sum, m) => sum + crowdShower(record, m, time).strength, 0)
    for (const [record, most] of [
      [unsolved, 10],
      [solved, 40],
    ] as const) {
      const at5 = (minute: number) => raining(record, crowdRealTime(record, at(minute)))
      // Four, then nine; as many as there is room for while the forty are there; nine; four.
      expect([1.9, 5, 13.9, 20, 25].map(at5)).toEqual([4, 9, most, 9, 4])
      expect(rainWeight(record, most)).toBe(1)
      expect(rainWeight(record, 4)).toBe(4 / most)
      // It never stops in between: up once to its height, and down once.
      const lands = crowdRealDuration(record)
      let height = 0
      let falling = false
      for (let time = at(1.9); time < lands; time += 50) {
        const now = raining(record, time)
        if (time < at(26)) expect(now).toBeGreaterThan(3.99)
        if (now < height - 0.01) falling = true
        if (falling) expect(now).toBeLessThanOrEqual(height + 0.01)
        height = now
      }
      // And the sky is dry before the run lands.
      expect(raining(record, lands - 300)).toBe(0)
      expect(raining(record, lands - 700)).toBeGreaterThan(0)
    }
  })

  it('falls once on a week that never changes, and the run lands as it ends (Level 4)', () => {
    // Simon, 31 December 2026: "Rain from internet gateway, then deluge, celebration, done."
    const steady = runs.filter(({ record }) => isSteady(record))
    expect([...new Set(steady.map(({ name }) => name))]).toEqual(['Level 4'])
    for (const { record } of steady) {
      const lands = crowdRealDuration(record)
      expect(lands).toBeLessThan(4500)
      for (const member of membersOf(record)) {
        if (fateOf(record, member, 0) !== 'delivered') continue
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
          // One going home (it has no fate any more) still has the last of its own rain.
          const going =
            view?.fate === null &&
            answeredSpells(record, member).some(
              ({ from, to, leaves }) => leaves && time >= from && time < to + RAIN_TAIL,
            )
          if (view && view.fate !== 'delivered' && !going) {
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
    // Everyone who came after the ten there was room for.
    expect(timedOut).toBe(30)
  })
})

describe('sound', () => {
  it('is quiet in a steady minute: cues only mark changes', () => {
    // Minute 5 changes nothing: same crowd, same fleet, no alarm.
    expect(crowdCuesBetween(solved, at(5), at(6) - 1)).toEqual([])
  })

  it('cheers for those who get through, not for a group that finds no room', () => {
    const sounds = (record: typeof solved, minute: number) =>
      crowdCuesBetween(record, at(minute) - 1, at(minute, 0.5)).map((cue) => cue.sound)
    expect(sounds(solved, 10)).toContain('crowd-cheer')
    expect(sounds(unsolved, 10)).not.toContain('crowd-cheer')
    expect(sounds(unsolved, 10)).toContain('crowd-groan')
  })

  it('rings the bell when the alarm goes into ALARM', () => {
    const cues = crowdCuesBetween(solved, at(2), at(3))
    expect(cues.some((cue) => cue.sound === 'alarm-bell')).toBe(true)
  })
})
