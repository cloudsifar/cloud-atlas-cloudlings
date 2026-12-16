// A fact card shows a small picture of what it is about beside its title (Simon,
// 16 December 2026): "anything where a clickable name displays a card ... the image in the
// top right of the card, say 20 pixels tall. Some cards won't have an image, such as VPC
// and subnets."

import { describe, expect, it } from 'vitest'
import { ART } from '../../src/game/art'
import { FACT_CARDS } from '../../src/levels'
import { factCardArt } from '../../src/ui/panels'

describe('the picture on a fact card', () => {
  it('is the cloud the card is about', () => {
    expect(factCardArt('load-balancer')).toBe('cloud.stratocumulus.load-balancer')
    expect(factCardArt('dynamodb-table')).toBe('cloud.altostratus.dynamodb-table')
    expect(factCardArt('iam-role')).toBe('cloud.cirrus.iam-role')
  })

  it('is the nearest picture for a card about something without a cloud of its own', () => {
    expect(factCardArt('dead-letter-queue')).toBe('cloud.nimbostratus.sqs-queue')
    expect(factCardArt('cloudwatch')).toBe('station.body')
    expect(factCardArt('efs-file-system')).toBe('construct.efs-cabinet')
  })

  it('is left out for a VPC, a subnet or an idea', () => {
    for (const id of ['vpc', 'subnet', 'concept-cidr', 'region-and-zones'])
      expect(factCardArt(id), id).toBeNull()
  })

  it('is always a picture the game has', () => {
    for (const id of Object.keys(FACT_CARDS)) {
      const art = factCardArt(id)
      if (art) expect(typeof ART[art].file, `${id}: ${art}`).toBe('string')
    }
  })
})
