// Where the numbered marks of a journey stand. Simon, 29 December 2026, on Level 7: "if I click
// camilla it shows the number 13 in private subnet B, however the traffic event was actually in
// public subnet B if you look at her logs." No AWS behaviour here: the trace says what was
// checked where, and these tests hold the drawing to it.

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import { layoutScene, skyExtrasOf, type Point, type Rect } from '../../src/game/layout'
import { placeMarks } from '../../src/game/marks'
import { buildScripts, type KiteScript } from '../../src/game/playback'
import { LEVELS, runLevel, type Level } from '../../src/levels'

const scriptsOf = (level: Level, scene: Scene, step?: number) => {
  const layout = layoutScene(scene, skyExtrasOf(level))
  return { layout, scripts: buildScripts(runLevel(level, scene, step), scene, layout) }
}
/** The marks of a journey with the numbers its log gives them. */
const numbered = (script: KiteScript) =>
  script.beats.filter((beat) => !beat.unmarked).map((beat, index) => ({ ...beat, no: index + 1 }))
/** The mark and its number, as `marker` draws them: a disc, and two digits up to its right. */
const boxOf = ({ x, y }: Point): Rect => ({ x: x - 8, y: y - 18, width: 33, height: 26 })
const holds = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height

describe('Level 7 step 6, as Simon played it', () => {
  const level = LEVELS.find((each) => each.slug === 'the-wrong-kite')!
  // edge-acl lets HTTPS in and replies out; no deny rule yet, and no web ACL.
  const scene = structuredClone(level.referenceSolution)
  const acl = scene.networkAcls.find((each) => each.id === 'edge-acl')!
  acl.inbound = acl.inbound.filter((rule) => rule.action === 'allow')
  scene.resources = scene.resources.filter((each) => each.kind !== 'waf-web-acl')

  it('marks Camila’s thirteenth check in Public subnet B, where her log has it', () => {
    const { layout, scripts } = scriptsOf(level, scene, 5)
    const camila = scripts.find((script) => script.kiteRun.kite.id === 'green-3')!
    const marks = numbered(camila)
    const thirteenth = marks.find(({ no }) => no === 13)!
    expect(thirteenth.step.at).toEqual({ kind: 'subnet', id: 'public-b' })
    expect(holds(layout.subnets['public-b']!, boxOf(thirteenth.mark))).toBe(true)
    // It used to stand on the seventh, the kite's own way through the same fence.
    const seventh = marks.find(({ no }) => no === 7)!
    expect(Math.hypot(thirteenth.mark.x - seventh.mark.x, thirteenth.mark.y - seventh.mark.y))
      // A mark and its number wide.
      .toBeGreaterThan(20)
  })
})

describe('every journey in every level', () => {
  for (const level of LEVELS)
    it(`stands Level ${level.id}'s marks where the log has them, none hiding another`, () => {
      let checked = 0
      for (const scene of [
        level.initialScene,
        level.referenceSolution,
        ...Object.values(level.narrationCheckpoints ?? {}),
      ]) {
        const { layout, scripts } = scriptsOf(level, scene)
        for (const script of scripts) {
          const marks = numbered(script)
          for (const { no, step, mark } of marks) {
            const what = `${script.kiteRun.kite.id}, check ${no} (${step.check})`
            const own = step.at.kind === 'subnet' ? layout.subnets[step.at.id] : undefined
            if (own) expect(holds(own, boxOf(mark)), what).toBe(true)
            for (const other of marks.slice(0, no - 1)) {
              const apart =
                Math.abs(other.mark.x - mark.x) >= 26 || Math.abs(other.mark.y - mark.y) >= 22
              expect(apart, `${what} over check ${other.no}`).toBe(true)
              checked++
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(0)
    })
})

describe('placing marks', () => {
  const at = { x: 100, y: 100 }
  it('puts checks made one after another at the same thing in a row, in order', () => {
    const row = placeMarks([1, 2, 3].map(() => ({ at: 'alb', point: at })))
    expect(row).toEqual([
      { x: 74, y: 100 },
      { x: 100, y: 100 },
      { x: 126, y: 100 },
    ])
  })
  it('and those made there later in a row of their own', () => {
    const marks = placeMarks([
      { at: 'server', point: at },
      { at: 'database', point: { x: 400, y: 100 } },
      { at: 'server', point: at },
    ])
    expect(marks[2]).toEqual({ x: 100, y: 122 })
  })
  it('steps along a fence, towards the middle, when a check is made there twice', () => {
    const within = { x: 0, y: 0, width: 300, height: 140 }
    const marks = placeMarks([
      { at: 'subnet', point: { x: 0, y: 0 }, within },
      { at: 'server', point: { x: 150, y: 90 } },
      { at: 'subnet', point: { x: 0, y: 0 }, within },
    ])
    expect([marks[0], marks[2]]).toEqual([
      { x: 11, y: 36 },
      { x: 37, y: 36 },
    ])
  })
})
