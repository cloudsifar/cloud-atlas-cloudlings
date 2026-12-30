// Saved progress and settings. localStorage only, under one versioned key.
// Every read and write is wrapped: if storage is unavailable (private mode,
// blocked cookies, quota) the game works normally and simply forgets on reload.

const STORAGE_KEY = 'cloud-atlas-cloudlings/v1'

export type Settings = {
  /** null = follow the operating system's "reduce motion" setting. */
  reducedMotion: boolean | null
  musicVolume: number
  musicMuted: boolean
  effectsVolume: number
  effectsMuted: boolean
}

export type SavedData = {
  /** Best star count per completed level id. */
  bestStars: Record<string, number>
  /** Professor Oktas has shown this player round the screen, or been told to skip it (ADR 0072). */
  seenTour: boolean
  /** The Cloudspotter cards the player has opened, in the order they were found (ADR 0074). */
  cards: string[]
  settings: Settings
}

const DEFAULTS: SavedData = {
  bestStars: {},
  seenTour: false,
  cards: [],
  settings: {
    reducedMotion: null,
    musicVolume: 0.3,
    musicMuted: false,
    effectsVolume: 0.6,
    effectsMuted: false,
  },
}

let cache: SavedData | null = null

export function loadSavedData(): SavedData {
  if (cache) return cache
  let stored: Partial<SavedData> = {}
  try {
    const text = window.localStorage.getItem(STORAGE_KEY)
    if (text) stored = JSON.parse(text) as Partial<SavedData>
  } catch {
    // Unavailable or corrupt: fall back to defaults.
  }
  cache = {
    bestStars: { ...stored.bestStars },
    seenTour: stored.seenTour === true,
    cards: Array.isArray(stored.cards) ? [...stored.cards] : [],
    settings: { ...DEFAULTS.settings, ...stored.settings },
  }
  return cache
}

function save(data: SavedData): void {
  cache = data
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Unavailable: keep the in-memory copy for this visit.
  }
}

export function recordLevelResult(levelId: number, stars: number): void {
  const data = loadSavedData()
  const best = Math.max(stars, data.bestStars[String(levelId)] ?? 0)
  save({ ...data, bestStars: { ...data.bestStars, [String(levelId)]: best } })
}

export function updateSettings(change: Partial<Settings>): void {
  const data = loadSavedData()
  save({ ...data, settings: { ...data.settings, ...change } })
}

/** Whether Professor Oktas has shown the player round: false again to have him do it once more. */
export function rememberTour(seen: boolean): void {
  if (loadSavedData().seenTour !== seen) save({ ...loadSavedData(), seenTour: seen })
}

/** Puts a card in the player's deck. True if it wasn't there already. */
export function collectCard(id: string): boolean {
  const data = loadSavedData()
  if (data.cards.includes(id)) return false
  save({ ...data, cards: [...data.cards, id] })
  return true
}

export function resetProgress(): void {
  save({ ...loadSavedData(), bestStars: {}, seenTour: false, cards: [] })
}

/** The system's reduced-motion setting, looked up once: its `matches` follows changes. */
let reducedMotionQuery: MediaQueryList | null | undefined
export function prefersReducedMotion(): boolean {
  const chosen = loadSavedData().settings.reducedMotion
  if (chosen !== null) return chosen
  try {
    reducedMotionQuery ??= window.matchMedia('(prefers-reduced-motion: reduce)')
    return reducedMotionQuery.matches
  } catch {
    reducedMotionQuery = null
    return false
  }
}
