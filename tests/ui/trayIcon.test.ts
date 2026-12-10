// A cloud on its tray card keeps its shape (ADR 0050). Every card's icon was once 60 × 30,
// which suited the placeholders, drawn in code to any size, but stretched a picture: Simon's
// RDS sheet (about 5:1 as drawn) would have been squeezed to 2:1, the WAF net to a sack.

import { describe, expect, it } from 'vitest'
import type { ResourceKind } from '../../src/engine'
import { GENUS_OF, spriteSize } from '../../src/game/layout'
import { trayIconSize } from '../../src/ui/panels'

const KINDS = Object.keys(GENUS_OF) as ResourceKind[]

describe('a cloud on its tray card', () => {
  it('fits the 64 × 34 part of the 72 × 40 icon', () => {
    for (const kind of KINDS) {
      const { width, height } = trayIconSize(spriteSize(kind))
      expect(width, kind).toBeLessThanOrEqual(64)
      expect(height, kind).toBeLessThanOrEqual(34)
      // As big as the icon allows: it reaches one side or the other.
      expect(width === 64 || height === 34, kind).toBe(true)
    }
  })

  it('keeps the proportions of its box in the sky, to the nearest pixel', () => {
    for (const kind of KINDS) {
      const box = spriteSize(kind)
      if (box.width / box.height > 4) continue
      const { width, height } = trayIconSize(box)
      const scale = Math.min(64 / box.width, 34 / box.height)
      expect(Math.abs(width - box.width * scale), kind).toBeLessThanOrEqual(0.5)
      expect(Math.abs(height - box.height * scale), kind).toBeLessThanOrEqual(0.5)
    }
  })

  it('draws the S3 tower tall and thin, and the load balancer wide and flat', () => {
    expect(trayIconSize(spriteSize('s3-bucket'))).toEqual({ width: 13, height: 34 })
    expect(trayIconSize(spriteSize('load-balancer'))).toEqual({ width: 64, height: 17 })
    expect(trayIconSize(spriteSize('rds-database'))).toEqual({ width: 64, height: 18 })
  })

  it('draws a box flatter than 4:1 at 4:1, so the WAF net is not a line', () => {
    expect(spriteSize('waf-web-acl').width / spriteSize('waf-web-acl').height).toBeGreaterThan(4)
    expect(trayIconSize(spriteSize('waf-web-acl'))).toEqual({ width: 64, height: 16 })
    expect(trayIconSize(spriteSize('efs-file-system'))).toEqual({ width: 64, height: 16 })
  })
})
