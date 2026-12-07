// The weather station's log (Simon, Level 12): click the weather station, after a flight,
// for every event of it, however small, in time order. A minute in which nothing changed
// has no line, and a run of minutes whose lines were the same is shown once.

import { describe, expect, it } from 'vitest'
import {
  crowdLog,
  logStretches,
  minuteLabel,
  WEATHER_STATION,
  WEATHER_STATION_AREA,
} from '../../src/game/crowdPlayback'
import { removeSecurityGroupRule, setQueueRedrive } from '../../src/game/edits'
import { cloudlingPosition, layoutScene, skyExtrasOf, type Rect } from '../../src/game/layout'
import { pipelineLog } from '../../src/game/pipelinePlayback'
import { LEVELS, runLevel, type Level } from '../../src/levels'

const byId = (id: number) => LEVELS.find((level) => level.id === id)!
const namesOf = (level: Level) =>
  Object.fromEntries(level.referenceSolution.resources.map((each) => [each.id, each.name]))
const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

describe('the crowd’s log', () => {
  const festival = byId(12)
  const night = runLevel(festival, festival.referenceSolution, festival.narration.length - 1).crowd!
  const entries = crowdLog(night, 70, namesOf(festival))
  const at = (clock: string) =>
    entries.filter((entry) => minuteLabel(night, entry.minute) === clock).map((each) => each.text)

  it('has a line for each change, and none for a minute in which nothing changed', () => {
    const minutes = new Set(entries.map((entry) => entry.minute))
    expect(minutes.size).toBeLessThan(night.ticks.length / 4)
    // 20:30: the crowd steady, the fleet settled, nothing failing.
    expect(at('20:30')).toEqual([])
  })

  it('says "No kite can get through" once, not again each minute the crowd grows', () => {
    // Simon's slip: the fleet's outbound rule to the database deleted. Every kite of the
    // night is refused at the fleet's group, and the crowd keeps arriving.
    const broken = removeSecurityGroupRule(
      festival.referenceSolution,
      'bookings-fleet-sg',
      'outbound',
      0,
    )
    const closed = runLevel(festival, broken, festival.narration.length - 1).crowd!
    const noneThrough = (minute: number) => {
      const tick = closed.ticks[minute]
      return tick !== undefined && tick.blocked > 0 && tick.blocked === tick.demand
    }
    expect(closed.ticks.filter((_, minute) => noneThrough(minute)).length).toBeGreaterThan(60)
    const lines = crowdLog(closed, 70, namesOf(festival))
    const said = lines
      .filter((entry) => entry.text.startsWith('No kite can get through'))
      .map((entry) => entry.minute)
    // Said where it began, and again after the Spot reclaim, when for a while some kites
    // timed out for room instead: never two minutes running.
    expect(said.map((minute) => minuteLabel(closed, minute))).toEqual(['18:00', '19:17'])
    expect(said.every((minute) => minute === 0 || !noneThrough(minute - 1))).toBe(true)
    // Arrivals are still news: the rush is logged minute by minute.
    expect(lines.filter((entry) => entry.text.includes('more arrive')).length).toBeGreaterThan(5)
  })

  it('never says every kite is answered while kites are turned away', () => {
    const broken = removeSecurityGroupRule(
      festival.referenceSolution,
      'bookings-fleet-sg',
      'outbound',
      0,
    )
    const closed = runLevel(festival, broken, festival.narration.length - 1).crowd!
    const lines = crowdLog(closed, 70, namesOf(festival))
    const answered = lines.filter((entry) => entry.text.endsWith('every kite is answered'))
    expect(answered.every((entry) => closed.ticks[entry.minute]!.blocked === 0)).toBe(true)
    // 19:17: the timeouts end, but every kite is still refused at the fleet's group.
    const at1917 = lines
      .filter((entry) => minuteLabel(closed, entry.minute) === '19:17')
      .map((entry) => entry.text)
    expect(at1917).toContain('No more timeouts')
    expect(at1917).toContain('No kite can get through: see the trace')
  })

  it('has the failover follow the empty target group, and no kite failing behind it', () => {
    // 21:20 on the reference night: the hasty fix takes the app down, its targets fail
    // their health checks, and Route 53 answers with the back-soon page.
    const lines = at('21:20')
    const empty = lines.indexOf('No healthy targets behind the load balancer')
    const failover = lines.indexOf(
      'Route 53 fails over: visitors get the back-soon page from CloudFront',
    )
    expect(empty).toBeGreaterThanOrEqual(0)
    expect(failover).toBeGreaterThan(empty)
    expect(lines).not.toContain('No healthy targets: every kite fails')
  })

  it('logs the small things too: the rush beginning, the alarm back to OK, the timeouts ending', () => {
    expect(at('18:30')).toContain('A rush begins: more Cloudlings on the way')
    expect(entries.some((entry) => entry.text.startsWith('OK: CPU back near the target'))).toBe(
      true,
    )
    expect(at('21:02')).toContain('No more timeouts: every kite is answered')
  })

  it('says "1 more arrives", not "1 more arrive"', () => {
    const texts = entries.map((entry) => entry.text)
    expect(texts.some((text) => text.startsWith('1 more arrives: '))).toBe(true)
    expect(texts.some((text) => /^1 (more arrive|go home):/.test(text))).toBe(false)
  })
})

describe('Level 11’s log of the night', () => {
  const rain = byId(11)
  const last = rain.narration.length - 1

  it('logs the function failing and recovering, messages set aside, and the alarm', () => {
    // Moved to the dead-letter queue on the first failed receive: the 2:00 outage sets
    // messages aside, and the alarm on that queue rings.
    const scene = setQueueRedrive(rain.referenceSolution, 'thumbnail-queue', {
      deadLetterQueueId: 'thumbnail-dlq',
      maxReceiveCount: 1,
    })
    const entries = pipelineLog(runLevel(rain, scene, last).pipeline!, scene)
    const texts = entries.map((entry) => entry.text)
    expect(texts.some((text) => text.endsWith('starts failing'))).toBe(true)
    expect(texts.some((text) => text.endsWith('works again'))).toBe(true)
    expect(texts.some((text) => /moved to .* after too many failed receives/.test(text))).toBe(true)
    expect(entries.some((entry) => entry.kind === 'alarm' && entry.text.startsWith('ALARM:'))).toBe(
      true,
    )
  })

  it('shows a run of identical minutes once, with the minutes it covered', () => {
    const record = runLevel(rain, rain.referenceSolution, last).pipeline!
    const stretches = logStretches(pipelineLog(record, rain.referenceSolution))
    const first = stretches[0]!
    expect(minuteLabel(record, first.from)).toBe('22:00')
    expect(first.to - first.from).toBeGreaterThan(60)
    expect(first.entries.map((entry) => entry.text)).toContain(
      '1 frame arrives in animation-frames-bucket',
    )
    // Every event is still there: the night's minutes with lines, and no more.
    expect(stretches.length).toBeLessThan(record.ticks.length / 4)
  })
})

describe('stretches of the log', () => {
  const line = (minute: number, text: string) => ({ minute, text })

  it('joins adjacent minutes with the same lines, and nothing else', () => {
    const stretches = logStretches([
      line(0, 'a'),
      line(1, 'a'),
      line(2, 'a'),
      line(4, 'a'),
      line(5, 'b'),
      line(5, 'c'),
      line(6, 'b'),
      line(6, 'c'),
      line(7, 'b'),
    ])
    expect(
      stretches.map((each) => [each.from, each.to, each.entries.map((e) => e.text).join('+')]),
    ).toEqual([
      [0, 2, 'a'],
      [4, 4, 'a'],
      [5, 6, 'b+c'],
      [7, 7, 'b'],
    ])
  })
})

describe('where a click opens the log', () => {
  const withStation = LEVELS.filter((level) => level.crowd || level.pipeline)

  it('is in every level with a weather station: the crowd levels and Level 11', () => {
    // Level 4's station measures the upload servers' CPU for Trusted Advisor (ADR 0040).
    expect(withStation.map((level) => level.id)).toEqual([4, 5, 6, 11, 12])
  })

  it('covers the station’s post and readout, and no Cloudling or cloud in those levels', () => {
    const post = { x: WEATHER_STATION.x - 14, y: WEATHER_STATION.y - 120, width: 28, height: 120 }
    expect(overlaps(post, WEATHER_STATION_AREA)).toBe(true)
    for (const level of withStation) {
      for (const kite of level.population) {
        const feet = cloudlingPosition(kite.groundPosition)
        const cloudling = { x: feet.x - 20, y: feet.y - 66, width: 40, height: 88 }
        expect(overlaps(cloudling, WEATHER_STATION_AREA), `${level.slug}: ${kite.id}`).toBe(false)
      }
      const layout = layoutScene(level.referenceSolution, skyExtrasOf(level))
      for (const [id, rect] of Object.entries(layout.clouds))
        expect(overlaps(rect, post), `${level.slug}: ${id}`).toBe(false)
    }
  })
})
