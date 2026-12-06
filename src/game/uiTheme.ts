// The interface's colours: a manga-style hue system, one set per AWS region (Simon, 6
// December 2026; ADR 0038). Warm paper and charcoal-brown ink are shared by every screen.
// Each region adds three hues:
// - a header fill, for speaker nameplates, window borders and menu tabs;
// - a halftone accent, at 20–30% opacity, for drop shadows and dots behind pop-ups;
// - a badge pop, for active buttons, unread markers and chosen options.
// The start screen and the main menu are neutral, and each level tile there wears its own
// region's colours. The sky, the clouds and the icons keep their own colours, because
// Simon's art will replace them. So do the colours that mean something: green got through,
// red stopped, gold a change took effect, blue "over here" (styles.css, render.ts).

import type { RegionCode } from '../levels'

/** Warm paper: the inside of every bubble, card, panel and menu. */
export const PAPER = '#FAF8F5'
/** Charcoal-brown ink, in place of black: text, outlines, the borders of cards. */
export const INK = '#3A3532'
/** Secondary text (notes, subtitles, labels): at least 4.5:1 on paper and on every fill. */
export const INK_SOFT = '#5A524C'

export type UiTheme = {
  /** The header and menu fill: speaker nameplates, window borders, menu tabs. */
  fill: string
  /** The shadow and halftone accent, used at 20–30% opacity behind pop-ups. */
  halftone: string
  /** The badge pop: active buttons, unread markers, chosen options. */
  pop: string
  /** Text on the pop. Ink wherever a pop is light enough to carry it (4.5:1). */
  onPop: string
}

/**
 * Simon's palette for each region. One change, for legibility (his answer: "make changes
 * so the contrast ensures everything is legible"): Germany's pop, #B58994, carries ink at
 * only 4.02:1, so it is lightened to #BD969F (4.63:1). White text fails on every pop
 * (2.2–3.0:1), so text on a pop is ink.
 */
export const REGION_UI: Record<RegionCode, UiTheme> = {
  // North America: Levels 1–3.
  'us-east-1': { fill: '#EBC3B0', halftone: '#8EA1B2', pop: '#D98A76', onPop: INK },
  // Germany: Levels 4–6.
  'eu-central-1': { fill: '#E3DDD3', halftone: '#85998D', pop: '#BD969F', onPop: INK },
  // South America: Levels 7–9.
  'sa-east-1': { fill: '#F0DCA8', halftone: '#8BB8AC', pop: '#D69378', onPop: INK },
  // Japan: Levels 10–12.
  'ap-northeast-1': { fill: '#F5DCE0', halftone: '#B3A8C9', pop: '#9BB59B', onPop: INK },
}

/**
 * The start screen and the main menu: no region's colours. Its active buttons are ink with
 * paper text, and its tabs and shadows are warm greys.
 */
export const NEUTRAL_UI: UiTheme = { fill: '#E9E4DE', halftone: '#9C948D', pop: INK, onPop: PAPER }

/** How much of the fill tints paper behind a form row in a card (`--fill-soft`). */
export const FILL_SOFT_SHARE = 0.3
/** The halftone's opacity in shadows and dots: Simon's 20–30%. */
export const HALFTONE_OPACITY = 0.3

function channels(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  return [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16)) as [number, number, number]
}

/** `share` of `colour` over `base`, as an opaque hex colour. */
export function mix(colour: string, base: string, share: number): string {
  const over = channels(colour)
  const under = channels(base)
  return `#${over
    .map((channel, index) =>
      Math.round(channel * share + (under[index] ?? 0) * (1 - share))
        .toString(16)
        .padStart(2, '0')
        .toUpperCase(),
    )
    .join('')}`
}

/** A hex colour at an opacity, for the canvas and for CSS. */
export function withOpacity(hex: string, opacity: number): string {
  const [red, green, blue] = channels(hex)
  return `rgba(${red}, ${green}, ${blue}, ${opacity})`
}

/** WCAG 2 relative luminance of a hex colour. */
export function luminance(hex: string): number {
  const [red, green, blue] = channels(hex).map((channel) => {
    const share = channel / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** WCAG 2 contrast ratio of two hex colours: 4.5 or more for text, 3 for large text and marks. */
export function contrastRatio(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [
    number,
    number,
  ]
  return (light + 0.05) / (dark + 0.05)
}

/**
 * A theme as the CSS custom properties the stylesheet reads. The neutral theme's are the
 * defaults in styles.css (`:root`); a level sets its region's on the game layer, and each
 * level tile on the main menu sets its own.
 */
export function themeVariables(theme: UiTheme): Record<string, string> {
  return {
    '--fill': theme.fill,
    '--fill-soft': mix(theme.fill, PAPER, FILL_SOFT_SHARE),
    '--halftone': theme.halftone,
    '--shade': withOpacity(theme.halftone, HALFTONE_OPACITY),
    '--pop': theme.pop,
    '--on-pop': theme.onPop,
  }
}
