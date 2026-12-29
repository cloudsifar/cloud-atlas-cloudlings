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
  settings: Settings
}

const DEFAULTS: SavedData = {
  bestStars: {},
  seenTour: false,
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

export function resetProgress(): void {
  save({ ...loadSavedData(), bestStars: {}, seenTour: false })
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
