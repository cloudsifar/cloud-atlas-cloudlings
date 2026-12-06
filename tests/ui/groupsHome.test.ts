// A trace names the card that keeps the security groups that refused a step. Simon, Level
// 12: a deleted outbound rule stopped Aoi's booking at "bookings-app-sg", and nothing said
// that group was on bookings-fleet's card, so it looked as though it couldn't be changed.

import { describe, expect, it } from 'vitest'
import { failingStep } from '../../src/engine'
import { LEVELS, runLevel } from '../../src/levels'
import { refusedGroupsHome } from '../../src/ui/panels'

const festival = LEVELS.find((level) => level.slug === 'opening-night')!
const last = festival.narration.length - 1

describe('where a refusing security group is kept', () => {
  it('names the fleet’s card for a group worn by its instances, at the refused direction', () => {
    const scene = structuredClone(festival.referenceSolution)
    scene.securityGroups.find((group) => group.id === 'bookings-fleet-sg')!.outbound = []
    const aoi = runLevel(festival, scene, last).kiteRuns.find((run) => run.kite.id === 'aoi')!
    const step = failingStep(aoi.result)!
    expect(step.at).toEqual({ kind: 'resource', id: 'bookings-fleet#1' })
    expect(refusedGroupsHome(step, scene)).toEqual({
      cardId: 'bookings-fleet',
      cardName: 'bookings-fleet',
      groupNames: ['"bookings-fleet-sg"'],
      focusKey: 'bookings-fleet-sg-outbound-port',
      pulseKey: 'security-group:bookings-fleet-sg',
    })
  })

  it('names the database’s card when its group refuses the fleet', () => {
    const scene = structuredClone(festival.referenceSolution)
    scene.securityGroups.find((group) => group.id === 'bookings-db-sg')!.inbound = []
    const aoi = runLevel(festival, scene, last).kiteRuns.find((run) => run.kite.id === 'aoi')!
    const home = refusedGroupsHome(failingStep(aoi.result)!, scene)
    expect(home).toMatchObject({
      cardId: 'bookings-db',
      cardName: 'bookings-database',
      focusKey: 'bookings-db-sg-inbound-port',
    })
  })

  it('says nothing for a step that security groups did not refuse', () => {
    const run = runLevel(festival, festival.referenceSolution, last)
    const aoi = run.kiteRuns.find((each) => each.kite.id === 'aoi')!
    for (const step of aoi.result.trace)
      expect(refusedGroupsHome(step, festival.referenceSolution)).toBeNull()
  })
})
