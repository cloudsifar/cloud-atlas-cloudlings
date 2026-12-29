// The game's state for one level, and the only ways to change it.
//
// A plain closure rather than a class or a state library: `getState` reads,
// the named methods change, `subscribe` tells the UI to redraw.

import { evaluatePredicate, type Scene } from '../engine'
import {
  gotThrough,
  narrationFigures,
  runLevel,
  withFigures,
  type Level,
  type LevelRun,
  type NarrationStep,
  type NarrationTrigger,
  type Stars,
} from '../levels'
import { troubleIn, type Trouble } from './advice'

export type GameState = {
  level: Level
  scene: Scene
  undoStack: Scene[]
  redoStack: Scene[]
  /** editing: the player builds. flying: kites are in the air, editing is locked. landed: the run is over. */
  phase: 'editing' | 'flying' | 'landed'
  /** The most recent flight, or null if no kite has flown yet. */
  lastRun: LevelRun | null
  /** False once the scene has changed since `lastRun`: its verdicts no longer describe the sky. */
  lastRunIsCurrent: boolean
  /** The sky the last flight flew in, and the narrator's step it flew at. Null before any. */
  flown: { scene: Scene; narrationIndex: number } | null
  runCount: number
  /**
   * The attackers who have got in on any flight since the level began, by kite id. Stopping them
   * later doesn't change that (Simon, 29 December 2026: "I don't want to pretend that hacks
   * weren't successful"; ADR 0073).
   */
  gotIn: string[]
  /** Index into level.narration; equal to its length when the narrator has finished. */
  narrationIndex: number
  /** `runCount` when the current narration step began, so "run-finished" means a new run. */
  narrationRunBaseline: number
  /** Ids whose config card has been opened during the current narration step. */
  openedCards: string[]
  /** What stands open over the sky: whose config card, and whether a note is beside a cloud. */
  windows: { card: string | null; note: boolean }
  /** How many hint tiers (0–3) are revealed, per objective id. */
  hintTiers: Record<string, number>
  /**
   * Which go at the level this is: 1, and one more each time Reset level starts it again.
   * The sky and the screen remember things of their own (an attacker still inside, a
   * speech bubble, an open report), and forget them all when this changes (ADR 0061).
   */
  attempt: number
  /**
   * Flights in a row, up to the last, in which something went wrong that would not in the
   * level's reference solution (advice.ts). Back to none after a flight in which nothing
   * did, and after one the narrator was waiting for: that trouble was the story's. From the
   * third, Professor Oktas says which setting to look at (ADR 0063).
   */
  troubledFlights: number
  /** The stars of every flight that completed the level, this go at it, in order. */
  completions: Stars[]
  /** The last flight to complete the level, and the sky it flew in, for the results. */
  completed: { run: LevelRun; scene: Scene } | null
  /**
   * `runCount` when the player last closed the results to keep building, once the narrator
   * was at his last step; null until then.
   */
  keptBuildingAt: number | null
}

export type Store = {
  getState(): GameState
  subscribe(listener: () => void): () => void
  /** Applies a scene edit (see edits.ts). Ignored while kites are flying. */
  applyEdit(change: (scene: Scene) => Scene): void
  undo(): void
  redo(): void
  /** Starts the level again, exactly as it first opened. */
  reset(): void
  /** Evaluates the scene and enters the flying phase. Returns the run for playback. */
  startRun(): LevelRun
  /** Called by playback when the last kite has landed, or by Stop. */
  finishRun(): void
  noteCardOpened(subjectId: string): void
  /** What stands open over the sky now, for steps that wait for a window to be closed. */
  noteWindows(windows: GameState['windows']): void
  acknowledgeNarration(): void
  revealHint(objectiveId: string): void
  /** The player has read the results and is staying to build (ADR 0070). */
  keepBuilding(): void
}

/** A quiet run of a scene nobody has flown yet, kept per scene (scenes are never edited in place). */
const rehearsals = new WeakMap<Scene, Map<number, LevelRun>>()

/**
 * What flying this scene would show, without flying it: the same pure, deterministic
 * run, worked out once per scene and narrator step (a Cloudling may have moved: Level 9).
 * The Fly button's pointer asks it.
 */
export function rehearse(
  level: Level,
  scene: Scene,
  narrationIndex = level.narration.length,
): LevelRun {
  let byStep = rehearsals.get(scene)
  if (!byStep) {
    byStep = new Map()
    rehearsals.set(scene, byStep)
  }
  let rehearsal = byStep.get(narrationIndex)
  if (!rehearsal) {
    rehearsal = runLevel(level, scene, narrationIndex)
    byStep.set(narrationIndex, rehearsal)
  }
  return rehearsal
}

/** What went wrong in the last flight, if anything, against a sound sky's at the same step. */
export function troubleOnShow(
  state: Pick<GameState, 'level' | 'lastRun' | 'flown'>,
): Trouble | null {
  const { level, lastRun, flown } = state
  if (!lastRun || !flown) return null
  const sound = rehearse(level, level.referenceSolution, flown.narrationIndex)
  return troubleIn(level, flown.scene, lastRun, sound)
}

/**
 * Whether the narrator's current step is waiting only for a flight: it moves on after a
 * run of the change it asked for, and the sky as it stands would satisfy it. The Fly
 * button points itself out then, so a step that says "make this change" never leaves
 * the player wondering what comes next (Simon, Level 7 step 5, 26 November 2026). The
 * run is the same pure, deterministic one that flying would make.
 */
export function readyToFly(state: GameState): boolean {
  if (state.phase === 'flying' || state.lastRunIsCurrent) return false
  const trigger = state.level.narration[state.narrationIndex]?.advanceWhen
  if (trigger?.kind === 'level-complete')
    return completes(trigger, state.scene, rehearse(state.level, state.scene, state.narrationIndex))
  if (trigger?.kind !== 'run-finished' || trigger.predicate === undefined) return false
  const rehearsal = rehearse(state.level, state.scene, state.narrationIndex)
  return evaluatePredicate(
    state.scene,
    rehearsal.kiteRuns,
    trigger.predicate,
    rehearsal.crowd ?? null,
    rehearsal.pipeline ?? null,
  )
}

/** Did this run, of this sky, complete the level as the step asks (a `level-complete` trigger)? */
function completes(
  trigger: Extract<NarrationTrigger, { kind: 'level-complete' }>,
  scene: Scene,
  run: LevelRun,
): boolean {
  return (
    run.objectives.every((objective) => objective.met) &&
    (trigger.predicate === undefined ||
      evaluatePredicate(
        scene,
        run.kiteRuns,
        trigger.predicate,
        run.crowd ?? null,
        run.pipeline ?? null,
      ))
  )
}

/**
 * Whether the kites have flown in the current step without moving the narrator on: a
 * step that waits for a flight with a predicate, or for the level to be complete, and a
 * flight has finished since it began.
 * Had that flight satisfied it, the narrator would have moved on, so it fell short.
 */
export function flownWithoutAdvancing(state: GameState): boolean {
  const trigger = state.level.narration[state.narrationIndex]?.advanceWhen
  return (
    (trigger?.kind === 'level-complete' ||
      (trigger?.kind === 'run-finished' && trigger.predicate !== undefined)) &&
    state.runCount > state.narrationRunBaseline
  )
}

/**
 * The words the narrator shows for its current step: the step's own, or its `notYet`
 * words once a flight in this step has fallen short (ADR 0031). Past the last step there
 * are none.
 */
export function narrationTextFor(state: GameState): string | null {
  const step = state.level.narration[state.narrationIndex]
  if (!step) return null
  const text = step.notYet !== undefined && flownWithoutAdvancing(state) ? step.notYet : step.text
  if (!/\{[a-z-]+\}/.test(text)) return text
  // Figures from the last flight (Level 12's morning): the player's own night. Before
  // any flight, the reference solution's night stands in.
  const run = state.lastRun ?? rehearse(state.level, state.level.referenceSolution)
  return withFigures(text, narrationFigures(run))
}

/** Steps the narrator goes back over when something built is taken away (`rewindNarration`). */
const PASSED_OVER: readonly NarrationTrigger['kind'][] = ['scene', 'card-opened', 'window-closed']

export function createStore(level: Level): Store {
  const initial = (attempt: number): GameState => ({
    level,
    scene: structuredClone(level.initialScene),
    undoStack: [],
    redoStack: [],
    phase: 'editing',
    lastRun: null,
    lastRunIsCurrent: false,
    flown: null,
    runCount: 0,
    gotIn: [],
    narrationIndex: 0,
    narrationRunBaseline: 0,
    openedCards: [],
    windows: { card: null, note: false },
    hintTiers: {},
    attempt,
    troubledFlights: 0,
    completions: [],
    completed: null,
    keptBuildingAt: null,
  })

  let state = initial(1)
  const listeners = new Set<() => void>()

  function triggerMet(trigger: NarrationTrigger): boolean {
    switch (trigger.kind) {
      case 'acknowledged':
        return false // only the Next button moves these on
      case 'card-opened':
        return (
          state.openedCards.includes(trigger.subjectId) ||
          state.windows.card === trigger.subjectId ||
          (trigger.unless !== undefined &&
            evaluatePredicate(state.scene, state.lastRun?.kiteRuns ?? [], trigger.unless))
        )
      case 'window-closed':
        return trigger.window === 'note' ? !state.windows.note : state.windows.card === null
      case 'scene':
        return evaluatePredicate(
          state.scene,
          state.lastRun?.kiteRuns ?? [],
          trigger.predicate,
          state.lastRun?.crowd ?? null,
          state.lastRun?.pipeline ?? null,
        )
      case 'run-finished':
        return (
          state.phase !== 'flying' &&
          state.runCount > state.narrationRunBaseline &&
          (trigger.predicate === undefined ||
            (state.lastRunIsCurrent &&
              evaluatePredicate(
                state.scene,
                state.lastRun?.kiteRuns ?? [],
                trigger.predicate,
                state.lastRun?.crowd ?? null,
                state.lastRun?.pipeline ?? null,
              )))
        )
      case 'level-complete':
        // Whenever it was flown: a player who has done it all already isn't sent up again.
        return (
          state.phase !== 'flying' &&
          state.lastRunIsCurrent &&
          state.lastRun !== null &&
          completes(trigger, state.scene, state.lastRun)
        )
    }
  }

  /** A step about an attack that never got through, this go at the level. */
  const passedOver = (step: NarrationStep): boolean =>
    step.ifGotIn !== undefined && !step.ifGotIn.some((id) => state.gotIn.includes(id))

  function nextNarrationStep(): void {
    const narrationIndex = state.narrationIndex + 1
    // A Cloudling that moves at this step (Level 9's operator), or moves on to its next
    // job (Level 10's artists), makes the last flight out of date: it was flown from where
    // the Cloudling used to stand, or for the job it used to have.
    // Past the last step there is no step id, and a Cloudling without a move must not
    // match that: the flight that completes the level stays on show.
    const stepId = level.narration[narrationIndex]?.id
    // A new night in the pipeline (Level 11) changes what a flight shows, as a move does.
    const someoneMoves =
      stepId !== undefined &&
      (level.population.some(
        (kite) =>
          kite.moves?.atStep === stepId ||
          kite.changes?.atStep === stepId ||
          kite.appearsAt === stepId ||
          (kite.then?.some((turn) => turn.atStep === stepId) ?? false),
      ) ||
        (level.pipeline?.nights.some((night) => night.fromStep === stepId) ?? false) ||
        // The night begins (Level 12): flights from here play the crowd.
        level.crowdFrom === stepId)
    const left = level.narration[state.narrationIndex]?.advanceWhen.kind
    state = {
      ...state,
      troubledFlights: left === 'scene' ? state.troubledFlights : 0,
      narrationIndex,
      narrationRunBaseline: state.runCount,
      openedCards: [],
      lastRunIsCurrent: someoneMoves ? false : state.lastRunIsCurrent,
    }
  }

  /**
   * A step the player completed by building something un-completes if that thing is
   * undone: remove Level 1's load balancer and the narrator goes back to placing it, so
   * the guidance for setting it up comes back with it. Only scene steps go back; steps
   * the player acknowledged or saw happen stay done. Levels keep their scene steps
   * cumulative (each still holds in the reference solution), which the level tests check.
   *
   * It goes back no further than the last step the player passed by reading or flying
   * (ADR 0032). Past that, going forward again would stop at that step and ask for it
   * again (a Next, a flight), and in Level 11 a night begins at a step: rewiring the
   * bucket at the fan-out would have rolled the night back to the evening. Opening a card and
   * closing a window are passed over (Level 1): going forward again, a step whose window isn't
   * open is no stop at all.
   */
  function rewindNarration(next: GameState): GameState {
    let floor = 0
    for (let index = 0; index < next.narrationIndex; index++)
      if (!PASSED_OVER.includes(level.narration[index]!.advanceWhen.kind)) floor = index + 1
    for (let index = floor; index < next.narrationIndex; index++) {
      const trigger = level.narration[index]?.advanceWhen
      if (trigger?.kind !== 'scene') continue
      const stillHolds = evaluatePredicate(
        next.scene,
        next.lastRun?.kiteRuns ?? [],
        trigger.predicate,
        next.lastRun?.crowd ?? null,
        next.lastRun?.pipeline ?? null,
      )
      if (!stillHolds)
        return {
          ...next,
          narrationIndex: index,
          narrationRunBaseline: next.runCount,
          openedCards: [],
        }
    }
    return next
  }

  /** Every change goes through here: move the narrator back or on as the scene says, then notify. */
  function commit(next: GameState): void {
    state = rewindNarration(next)
    let step = level.narration[state.narrationIndex]
    while (step && (passedOver(step) || triggerMet(step.advanceWhen))) {
      nextNarrationStep()
      step = level.narration[state.narrationIndex]
    }
    for (const listener of listeners) listener()
  }

  return {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    applyEdit(change) {
      if (state.phase === 'flying') return
      const scene = change(state.scene)
      if (JSON.stringify(scene) === JSON.stringify(state.scene)) return
      commit({
        ...state,
        scene,
        undoStack: [...state.undoStack, state.scene],
        redoStack: [],
        phase: 'editing',
        lastRunIsCurrent: false,
      })
    },

    undo() {
      const previous = state.undoStack[state.undoStack.length - 1]
      if (state.phase === 'flying' || !previous) return
      commit({
        ...state,
        scene: previous,
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack, state.scene],
        phase: 'editing',
        lastRunIsCurrent: false,
      })
    },

    redo() {
      const next = state.redoStack[state.redoStack.length - 1]
      if (state.phase === 'flying' || !next) return
      commit({
        ...state,
        scene: next,
        undoStack: [...state.undoStack, state.scene],
        redoStack: state.redoStack.slice(0, -1),
        phase: 'editing',
        lastRunIsCurrent: false,
      })
    },

    reset() {
      commit(initial(state.attempt + 1))
    },

    startRun() {
      const run = runLevel(level, state.scene, state.narrationIndex)
      const flown = { scene: state.scene, narrationIndex: state.narrationIndex }
      commit({ ...state, phase: 'flying', lastRun: run, lastRunIsCurrent: true, flown })
      return run
    },

    finishRun() {
      if (state.phase !== 'flying') return
      const troubledFlights = troubleOnShow(state) ? state.troubledFlights + 1 : 0
      const run = state.lastRun
      const completes = run !== null && state.flown !== null && run.stars.works
      commit({
        ...state,
        phase: 'landed',
        runCount: state.runCount + 1,
        gotIn: [
          ...new Set([
            ...state.gotIn,
            ...(run?.kiteRuns ?? [])
              .filter(({ kite, result }) => kite.kind === 'hostile' && gotThrough(result.outcome))
              .map(({ kite }) => kite.id),
          ]),
        ],
        troubledFlights,
        completions: completes ? [...state.completions, run.stars] : state.completions,
        completed: completes ? { run, scene: state.flown!.scene } : state.completed,
      })
    },

    noteWindows(windows) {
      const { card, note } = state.windows
      if (windows.card === card && windows.note === note) return
      commit({ ...state, windows })
    },

    noteCardOpened(subjectId) {
      if (!state.openedCards.includes(subjectId)) {
        commit({ ...state, openedCards: [...state.openedCards, subjectId] })
      }
    },

    acknowledgeNarration() {
      const step = level.narration[state.narrationIndex]
      if (step?.advanceWhen.kind !== 'acknowledged') return
      nextNarrationStep()
      commit(state)
    },

    revealHint(objectiveId) {
      const tier = Math.min(3, (state.hintTiers[objectiveId] ?? 0) + 1)
      commit({ ...state, hintTiers: { ...state.hintTiers, [objectiveId]: tier } })
    },

    keepBuilding() {
      // Results read in the middle of the story change nothing: his closing words are to come.
      if (state.completed === null || state.narrationIndex < level.narration.length - 1) return
      commit({ ...state, keptBuildingAt: state.runCount })
    },
  }
}
