// The title faces (Simon, 17 December 2026; ADR 0055 and its addendum): Lambda by
// GGBotNet for titles, and Press Start 2P by CodeMan38 for the game's name and the menu's
// "Play" and "Choose a level". Both are under the SIL Open Font License 1.1
// (assets/fonts/*-OFL.txt), which lets a font be bundled with software "provided that each
// copy contains the above copyright notice and this license" (condition 2), and says "No
// Modified Version of the Font Software may use the Reserved Font Name(s)" (condition 3).
// So each ships beside its licence, and whole: a subset or any other change would have to
// be renamed.
// https://ggbot.itch.io/lambda-font

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/ui/styles.css', 'utf8')
const faces = Object.fromEntries(
  [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((match) => {
    const face = match[1] ?? ''
    const family = /font-family:\s*'([^']+)'/.exec(face)?.[1] ?? ''
    const file = /url\('\.\.\/\.\.\/(assets\/fonts\/[^']+)'\)/.exec(face)?.[1] ?? ''
    return [family, file]
  }),
)

/** Each font file as bundled: Lambda as GGBotNet publishes it (version 0.25), Press Start 2P as bundled since ADR 0009. */
const SHA256: Record<string, string> = {
  'assets/fonts/Lambda-Regular.woff2':
    'a27f5feb61597f07e49f37a12bc3f9b404b23a92c9f0ddba9a2e9eee604c7496',
  'assets/fonts/PressStart2P-Regular.ttf':
    '034c77f1f05ec89421e4a63f0e3a4ca1ecf852cc6d2bf611f126f275728e017d',
}

describe('the title faces', () => {
  it('are Lambda for titles and Press Start 2P for the game’s name, both bundled', () => {
    expect(faces).toEqual({
      Lambda: 'assets/fonts/Lambda-Regular.woff2',
      'Press Start 2P': 'assets/fonts/PressStart2P-Regular.ttf',
    })
    expect(css).toMatch(/--title-font:\s*'Lambda',/)
    expect(css).toMatch(/--retro-font:\s*'Press Start 2P',/)
  })

  it('are shipped whole, so they keep their names', () => {
    for (const [file, sha256] of Object.entries(SHA256))
      expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(sha256)
    expect(
      readFileSync('assets/fonts/Lambda-Regular.woff2').subarray(0, 4).toString('latin1'),
    ).toBe('wOF2')
  })

  it('travel with their licences, as every bundled font must', () => {
    const lambda = readFileSync('assets/fonts/Lambda-OFL.txt', 'utf8')
    expect(lambda).toContain('Copyright © 2021-2025 GGBotNet')
    expect(lambda).toContain('Reserved Font Name "Lambda"')
    const pixel = readFileSync('assets/fonts/PressStart2P-OFL.txt', 'utf8')
    expect(pixel).toContain('The Press Start 2P Project Authors')
    expect(pixel).toContain('Reserved Font Name "Press Start 2P"')
    for (const licence of [lambda, pixel])
      expect(licence).toContain('SIL Open Font License, Version 1.1')
    const files = readdirSync('assets/fonts')
    const fonts = files.filter((name) => /\.(woff2?|ttf|otf)$/.test(name))
    expect(fonts).toHaveLength(2)
    for (const font of fonts) expect(files).toContain(`${font.split('-')[0]}-OFL.txt`)
  })
})
