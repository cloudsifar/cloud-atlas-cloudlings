// The title face (Simon, 17 December 2026; ADR 0055): Lambda by GGBotNet, under the SIL
// Open Font License 1.1 (assets/fonts/Lambda-OFL.txt). The licence lets the font be
// bundled with software "provided that each copy contains the above copyright notice and
// this license" (condition 2), and "No Modified Version of the Font Software may use the
// Reserved Font Name(s)" (condition 3). So it ships beside its licence, and whole: a
// subset or any other change would have to be renamed.
// https://ggbot.itch.io/lambda-font

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/ui/styles.css', 'utf8')
const faces = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((match) => match[1] ?? '')

/** Lambda-Regular.woff2 from Lambda_Font_0_25.zip, as GGBotNet publishes it. */
const PUBLISHED_SHA256 = 'a27f5feb61597f07e49f37a12bc3f9b404b23a92c9f0ddba9a2e9eee604c7496'

describe('the title face', () => {
  it('is Lambda, from the font bundled in assets/fonts', () => {
    expect(faces).toHaveLength(1)
    const face = faces[0] ?? ''
    expect(face).toMatch(/font-family:\s*'Lambda'/)
    const file = /url\('\.\.\/\.\.\/(assets\/fonts\/[^']+)'\)/.exec(face)?.[1]
    expect(file).toBe('assets/fonts/Lambda-Regular.woff2')
    expect(css).toMatch(/--title-font:\s*'Lambda',/)
  })

  it('is shipped whole, as its maker publishes it, so it keeps its name', () => {
    const bytes = readFileSync('assets/fonts/Lambda-Regular.woff2')
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('wOF2')
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(PUBLISHED_SHA256)
  })

  it('travels with its licence, as every bundled font must', () => {
    const licence = readFileSync('assets/fonts/Lambda-OFL.txt', 'utf8')
    expect(licence).toContain('Copyright © 2021-2025 GGBotNet')
    expect(licence).toContain('Reserved Font Name "Lambda"')
    expect(licence).toContain('SIL OPEN FONT LICENSE Version 1.1')
    const files = readdirSync('assets/fonts')
    const fonts = files.filter((name) => /\.(woff2?|ttf|otf)$/.test(name))
    expect(fonts.length).toBeGreaterThan(0)
    for (const font of fonts) expect(files).toContain(`${font.split('-')[0]}-OFL.txt`)
  })
})
