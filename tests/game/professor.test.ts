// Professor Oktas answers the player who clicks him (ADR 0047). Simon, 10 December 2026:
// "When you do he will say, so you have done a,b,c, what else do you need to do? That
// forces the player to reread the text ... In early levels he might say it explicitly
// ... It's not as detailed as the hints they get in the right column - it's more 'check
// the NAT' or 'check the role permissions...'"
//
// What he says is the game's guidance, not AWS behaviour: the parts he checks are the
// step's own goal, tested as the store tests it (tests/game/store.test.ts). The AWS rules
// behind each part are in the engine's tests.

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import {
  addSecurityGroupRule,
  placeFromPalette,
  setListener,
  setRoute,
  setWebAclRule,
} from '../../src/game/edits'
import {
  ALL_DONE,
  canAskProfessor,
  listOf,
  professorSays,
  WHAT_ELSE,
  WHAT_FIRST,
  WHAT_TO_DO,
} from '../../src/game/professor'
import { LEVELS, type Level } from '../../src/levels'

const levelCalled = (slug: string): Level => {
  const level = LEVELS.find((each) => each.slug === slug)
  if (!level) throw new Error(`no level ${slug}`)
  return level
}
const stepAt = (level: Level, id: string): number => {
  const index = level.narration.findIndex((step) => step.id === id)
  if (index < 0) throw new Error(`no step ${id} in ${level.slug}`)
  return index
}
/** What he says on a step of a level, over a given sky, with no flight yet. */
const says = (level: Level, stepId: string, scene: Scene) =>
  professorSays({ level, narrationIndex: stepAt(level, stepId), scene, lastRun: null })
const entry = (level: Level, id: string) => {
  const found = level.palette.find((each) => each.resource.id === id)
  if (!found) throw new Error(`no ${id} in the tray`)
  return found
}

describe('when he can be asked', () => {
  const first = levelCalled('first-kite')
  it('on a step that waits for the sky to change, and only there', () => {
    expect(first.narration[0]?.advanceWhen.kind).toBe('acknowledged')
    expect(canAskProfessor(first, 0)).toBe(false)
    expect(canAskProfessor(first, stepAt(first, 'place-igw'))).toBe(true)
    const flight = first.narration.findIndex((step) => step.advanceWhen.kind === 'run-finished')
    expect(canAskProfessor(first, flight)).toBe(false)
    // Past the last step: the level's summary.
    expect(canAskProfessor(first, first.narration.length)).toBe(false)
    expect(
      professorSays({
        level: first,
        narrationIndex: 0,
        scene: first.initialScene,
        lastRun: null,
      }),
    ).toBeNull()
  })
})

describe('what he says', () => {
  it('lists what is done as English does: "a", "a and b", "a, b and c"', () => {
    expect(listOf(['a'])).toBe('a')
    expect(listOf(['a', 'b'])).toBe('a and b')
    expect(listOf(['a', 'b', 'c'])).toBe('a, b and c')
  })

  it('Levels 1 to 3: tells the player what to do (Level 2, the security group)', () => {
    const level = levelCalled('into-the-middle')
    const nudge = says(level, 'chain', level.initialScene)
    expect(nudge).toBe(level.narration[stepAt(level, 'chain')]?.professor?.[0]?.nudge)
    // Simon's own example: the instances' group lets in HTTP 80 from the load balancer's.
    expect(nudge).toContain('ec2-app-sg')
    expect(nudge).toContain('HTTP 80')
    expect(nudge).toContain('alb-sg')
  })

  it('Levels 4 to 9: points at where to look (Level 6, the fleet)', () => {
    const level = levelCalled('storm-front')
    expect(says(level, 'spread', level.initialScene)).toBe("Check the web fleet's subnets.")
  })

  it('Levels 10 to 12, one thing to do: asks what the step asks for', () => {
    const level = levelCalled('opening-night')
    expect(says(level, 'seats-record', level.initialScene)).toBe(WHAT_TO_DO)
  })

  it('Levels 10 to 12, several things: what is done, then "what else?" (Level 12, the front door)', () => {
    const level = levelCalled('opening-night')
    let scene = level.initialScene
    expect(says(level, 'front-door', scene)).toBe(WHAT_FIRST)

    scene = placeFromPalette(scene, entry(level, 'igw'))
    scene = setRoute(scene, 'rt-public', {
      destination: 'internet',
      target: { kind: 'internet-gateway' },
    })
    expect(says(level, 'front-door', scene)).toBe(
      `So you've added the public route to the Internet Gateway. ${WHAT_ELSE}`,
    )

    scene = placeFromPalette(scene, entry(level, 'bookings-alb'))
    scene = setListener(scene, 'bookings-alb', 'https')
    expect(says(level, 'front-door', scene)).toBe(
      "So you've added the public route to the Internet Gateway and set bookings-load-balancer" +
        ` to listen on HTTPS. ${WHAT_ELSE}`,
    )

    scene = placeFromPalette(scene, entry(level, 'bookings-waf'))
    scene = setWebAclRule(scene, 'bookings-waf', 'core-rule-set', { kind: 'core-rule-set' })
    // One rule of two: not done yet.
    expect(says(level, 'front-door', scene)).not.toContain('bookings-web-acl')
    scene = setWebAclRule(scene, 'bookings-waf', 'rate-based', { kind: 'rate-based', limit: 100 })
    expect(says(level, 'front-door', scene)).toBe(
      "So you've added the public route to the Internet Gateway, set bookings-load-balancer to" +
        ' listen on HTTPS and put bookings-web-acl on the load balancer with both rules.' +
        ` ${WHAT_ELSE}`,
    )

    scene = addSecurityGroupRule(scene, 'bookings-alb-sg', 'inbound', {
      ports: 'https',
      peer: { kind: 'anywhere' },
    })
    expect(says(level, 'front-door', scene)).toBe(ALL_DONE)
  })

  it('lists the parts done in any order, as the step names them', () => {
    const level = levelCalled('opening-night')
    let scene = placeFromPalette(level.initialScene, entry(level, 'bookings-alb'))
    scene = addSecurityGroupRule(scene, 'bookings-alb-sg', 'inbound', {
      ports: 'https',
      peer: { kind: 'anywhere' },
    })
    expect(says(level, 'front-door', scene)).toBe(
      `So you've let HTTPS in to the load balancer from anywhere. ${WHAT_ELSE}`,
    )
  })

  it('says it is all there once it is: the step moves on at once', () => {
    const level = levelCalled('first-kite')
    expect(says(level, 'place-igw', level.referenceSolution)).toBe(ALL_DONE)
  })
})
