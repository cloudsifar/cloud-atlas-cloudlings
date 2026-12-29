// After a break-in (ADR 0073). Simon, 29 December 2026: "Those hacks can't happen now, but the
// ones in the past executed ... I don't want to pretend that hacks weren't successful." So
// Level 7 says what the shop does about the stolen password that worked and the script that was
// saved, but only to a player on whose sky they did.
//
// AWS WAF inspects web requests as they arrive, so a rule added later does nothing about what an
// application has already stored:
// https://docs.aws.amazon.com/waf/latest/developerguide/how-aws-waf-works.html
// The order of the work (detect, analyse, contain, eradicate, recover):
// https://docs.aws.amazon.com/security-ir/latest/userguide/operations.html

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import { createStore, type Store } from '../../src/game/store'
import { FACT_CARDS, LEVELS, validateLevel, type Level } from '../../src/levels'

const level = LEVELS.find((each) => each.slug === 'the-wrong-kite')!
const stepOf = (store: Store) => level.narration[store.getState().narrationIndex]?.id
const fly = (store: Store) => {
  store.startRun()
  store.finishRun()
}
const solved = () => structuredClone(level.referenceSolution)
/** The finished sky without its deny rule, so the block-listed range still gets in. */
const withoutDeny = (scene: Scene): Scene => {
  for (const acl of scene.networkAcls)
    acl.inbound = acl.inbound.filter((rule) => rule.action === 'allow' || rule.number > 32000)
  return scene
}
/** Reads and flies on over the finished sky until the level is complete. */
function finish(store: Store): string[] {
  store.applyEdit(solved)
  const seen: string[] = []
  for (let turn = 0; turn < 30 && stepOf(store) !== 'wrap'; turn++) {
    const step = level.narration[store.getState().narrationIndex]!
    if (seen.at(-1) !== step.id) seen.push(step.id)
    if (step.advanceWhen.kind === 'acknowledged') store.acknowledgeNarration()
    else fly(store)
  }
  return seen
}

describe('Level 7, once its defences are up', () => {
  it('goes back over the two attacks that got in before them', () => {
    const store = createStore(level)
    fly(store)
    expect(store.getState().gotIn).toEqual(['red-range', 'red-script', 'red-flood'])
    const seen = finish(store)
    expect(seen.slice(-2)).toEqual(['stolen-password', 'saved-script'])
    expect(stepOf(store)).toBe('wrap')
    // Turning them away since hasn't changed what they did.
    expect(store.getState().lastRun!.stars.works).toBe(true)
    expect(store.getState().gotIn).toHaveLength(3)
  })

  it('says nothing of the kind to a player who let nobody in', () => {
    const store = createStore(level)
    store.applyEdit(solved)
    const seen = finish(store)
    expect(store.getState().gotIn).toEqual([])
    expect(seen).not.toContain('stolen-password')
    expect(seen).not.toContain('saved-script')
    expect(stepOf(store)).toBe('wrap')
  })

  it('tells only what happened: one attack that got in, and not the one that didn’t', () => {
    const store = createStore(level)
    // WAF up before the first flight, but the block-listed range let through.
    store.applyEdit(() => withoutDeny(solved()))
    fly(store)
    expect(store.getState().gotIn).toEqual(['red-range'])
    const seen = finish(store)
    expect(seen).toContain('stolen-password')
    expect(seen).not.toContain('saved-script')
  })

  it('forgets it all when the level is started again', () => {
    const store = createStore(level)
    fly(store)
    store.reset()
    expect(store.getState().gotIn).toEqual([])
  })

  it('has no attacker deny what he did, turned away or beaten', () => {
    for (const id of ['red-range', 'red-script']) {
      const kite = level.population.find((each) => each.id === id)!
      for (const words of [kite.saysAtEnd!, kite.saysAfter!.failed!])
        expect(words).not.toMatch(/\bbefore I\b|\btried\b|^My\b/)
    }
  })
})

describe('a step told only after a break-in', () => {
  const errorsWith = (change: (level: Level) => void) => {
    const copy = structuredClone(level)
    change(copy)
    return validateLevel(copy, Object.keys(FACT_CARDS))
  }
  const at = (id: string) => level.narration.findIndex((step) => step.id === id)

  it('names red kites, is only to be read, and isn’t the last', () => {
    expect(errorsWith(() => undefined)).toEqual([])
    const index = at('stolen-password')
    expect(errorsWith((copy) => (copy.narration[index]!.ifGotIn = ['green-1']))).toEqual([
      `narration[${index}].ifGotIn: expected the ids of red kites in the population`,
    ])
    const last = at('wrap')
    expect(errorsWith((copy) => (copy.narration[last]!.ifGotIn = ['red-range']))).toEqual([
      `narration[${last}].ifGotIn: only a step to read, with another after it, can be passed over`,
    ])
  })
})
