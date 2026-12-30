// Every Cloudspotter card has a picture side (Simon, 30 December 2026): "On one side is a large
// icon ... an opportunity for some graphics which are quite small in the game to be enjoyed at
// a much higher resolution." It replaces the 20-pixel picture some cards had beside their
// titles (16 December 2026): now every card has one, and none is left without (ADR 0074).

import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FACT_CARDS } from '../../src/levels'
import { cardPicture } from '../../src/ui/cardView'

const FOLDER = 'public/cards'

/** A WebP's size, from its header: VP8X where it has transparency, VP8 where it is solid. */
function sizeOf(file: string): { width: number; height: number } {
  const bytes = readFileSync(file)
  const kind = bytes.toString('latin1', 8, 16)
  if (kind === 'WEBPVP8X')
    return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 }
  expect(kind, file).toBe('WEBPVP8 ')
  return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff }
}

describe('the picture side of a Cloudspotter card', () => {
  it('is there for every card, with none to spare', () => {
    const files = readdirSync(FOLDER).filter((file) => file.endsWith('.webp'))
    expect(files.sort()).toEqual(
      Object.keys(FACT_CARDS)
        .map((id) => `${id}.webp`)
        .sort(),
    )
  })

  it('is drawn at 720 by 860, almost twice the size it is shown at', () => {
    for (const id of Object.keys(FACT_CARDS))
      expect(sizeOf(`public/${cardPicture(id)}`), id).toEqual({ width: 720, height: 860 })
  })
})
