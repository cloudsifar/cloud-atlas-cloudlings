// The sky view: owns the canvas, runs the frame loop, and turns pointer input
// into game actions. It draws through render.ts and changes the game only
// through the store and the callbacks it is given, so it knows nothing about
// the DOM panels around it.

import { frameDue, needsFullRate } from './framePacing'
import {
  resourcesOfKind,
  securityGroupIdsOf,
  type Resource,
  type ResourceKind,
  type Scene,
} from '../engine'
import { inCrowd, populationAt, type LevelRun, type PaletteEntry } from '../levels'
import { canStartConnection, connect, moveToSubnet, validSubnetsFor } from './edits'
import { cloudDragFor, cloudDrop, trayDragAt, type CloudDrag, type TrayDrag } from './trayDrag'
import {
  cidrLabelRect,
  CLOUDLING_HEIGHT,
  cloudlingPosition,
  contains,
  dropZones,
  handlePosition,
  layoutScene,
  resourceAt,
  skyExtrasOf,
  STAGE,
  subnetAt,
  zoneAt,
  type Point,
} from './layout'
import {
  crowdClock,
  crowdCuesBetween,
  crowdRunDuration,
  TICK_DURATION,
  WEATHER_STATION_AREA,
} from './crowdPlayback'
import { buildScripts, frameAt, runDuration, soundsBetween, type KiteScript } from './playback'
import { nightDuration } from './pipelinePlayback'
import { drawSky, type SkyHits, SNAP_DURATION, type DragView, type StandingBreach } from './render'
import { minutesOfDay, timeOfDayAt } from './light'
import {
  clickCloudling,
  closeSpeech,
  levelDone,
  speechOpacity,
  speechShowing,
  type Speech,
} from './speech'
import { playSound } from './sound'
import { prefersReducedMotion } from './storage'
import { rehearse, type Store } from './store'

/** The run's journeys by the named Cloudlings who stand apart from its crowd. */
function outsideCrowd(run: LevelRun, level: { crowd?: Parameters<typeof inCrowd>[1] }): LevelRun {
  const crowd = level.crowd
  return crowd
    ? { ...run, kiteRuns: run.kiteRuns.filter((each) => !inCrowd(each.kite, crowd)) }
    : run
}

export type SkyCallbacks = {
  onSelectResource(id: string): void
  onSelectSubnet(id: string): void
  onSelectKite(id: string): void
  /** The VPC's CIDR caption was clicked. */
  onSelectVpcCidr(): void
  /** The weather station was clicked: its log of the last flight (levels with one). */
  onSelectStation?(): void
  onSelectNothing(): void
  /** A cloud from the palette was let go over a zone where it belongs. */
  onPlaced(entry: PaletteEntry, subnetId: string | undefined): void
  /** A cloud from the palette was let go over the sky, but not where it belongs: it goes back to the tray. */
  onDropRejected(kind: ResourceKind): void
  /**
   * A placed cloud was let go outside its band, or for one that doesn't move, anywhere but
   * the tray, and drifted back. `couldTakeOut`: the tray would have taken it.
   */
  onDriftedBack(resource: Resource, couldTakeOut: boolean): void
  /** A cloud was dragged out of the sky and let go over the tray (ADR 0044). */
  onTakeOut?(resourceId: string): void
  /**
   * A cloud that can go back to the tray is being dragged ('open'), is over the tray
   * ('over'), or the drag is over ('off'): the screen lights the tray up.
   */
  onTrayDrag?(state: TrayDrag, resourceId: string | null): void
  /** A one-line explanation to show the player (e.g. why a connection was refused). */
  onMessage(text: string): void
  /**
   * In a crowd level, the minute on show changed: a number while the crowd flies, null
   * otherwise. The side panel's CloudWatch log follows it (ADR 0012).
   */
  onCrowdMinute?(minute: number | null): void
}

export type SkyView = {
  /** Called by the palette when the player starts dragging a specimen card. */
  beginPaletteDrag(entry: PaletteEntry, event: PointerEvent): void
  setHighlights(highlights: readonly string[]): void
  setSelectedKite(kiteId: string | null): void
  /** While inactive (the menu is open over a paused level) nothing is drawn and a flight is paused. */
  setActive(active: boolean): void
  /** Starts animating the run the store has just begun (call straight after `store.startRun()`). The view calls `store.finishRun()` when the last kite lands. */
  play(): void
  destroy(): void
}

/** How far the pointer must move before a press on a cloud becomes a drag. */
const DRAG_THRESHOLD = 8

type Press =
  | { kind: 'resource'; id: string; at: Point }
  | { kind: 'subnet'; id: string; at: Point }
  | { kind: 'kite'; id: string; at: Point }
  | { kind: 'cidr'; at: Point }
  | { kind: 'station'; at: Point }
  | { kind: 'nothing'; at: Point }

export function createSkyView(
  canvas: HTMLCanvasElement,
  store: Store,
  callbacks: SkyCallbacks,
): SkyView {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is not available')
  canvas.width = STAGE.width
  canvas.height = STAGE.height

  let highlights: readonly string[] = []
  let selectedKiteId: string | null = null
  let drag: DragView | null = null
  /** What a drag in progress will do when the pointer is released. */
  let dragAction:
    | { kind: 'palette'; entry: PaletteEntry }
    | { kind: 'move'; resourceId: string; plan: CloudDrag }
    | { kind: 'connect'; fromId: string }
    | null = null
  /** How the tray was last told to look, so the screen hears of each change once. */
  let trayShown: TrayDrag = 'off'
  function showTray(next: TrayDrag, resourceId: string | null): void {
    if (next === trayShown) return
    trayShown = next
    callbacks.onTrayDrag?.(next, next === 'off' ? null : resourceId)
  }
  let press: Press | null = null
  /** The Cloudling saying what it wants: its bubble, opening, standing or fading. */
  let speech: Speech | null = null
  let active = true
  let suspendedAt = 0
  /** When the sky was last drawn, the state drawn, and when the player last moved or typed. */
  let lastDrawnAt = -Infinity
  let lastDrawnState: object | null = null
  let lastInputAt = -Infinity
  /** Highlights or the selected kite changed since the last frame drawn. */
  let dirty = true
  /** The crowd minute last reported to the screen, so it hears of each change once. */
  let shownMinute: number | null = null

  let scripts: KiteScript[] = []
  let scriptsScene: Scene | null = null
  // Breaches that outlast their run, the run they came from, and the scene last checked.
  let standing: StandingBreach[] = []
  let standingRun: object | null = null
  let standingScene: Scene | null = null
  let runStartedAt = 0
  let previousRunTime = 0
  // Where the last frame drew each kite, for clicks on the kite itself.
  let lastHits: SkyHits = { kites: {} }

  let lastScene = store.getState().scene
  let sunlightStartedAt: Record<string, number> = {}
  /** Which go at the level the sky is showing (GameState.attempt). */
  let attempt = store.getState().attempt
  let frameRequest = 0
  let now = 0

  const toStage = (event: PointerEvent): Point => {
    const bounds = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * STAGE.width,
      y: ((event.clientY - bounds.top) / bounds.height) * STAGE.height,
    }
  }

  /** Golden sunlight on every cloud whose own settings, or whose security groups, just changed. */
  function noteSceneChange(previous: Scene, next: Scene): void {
    const groupChanged = (id: string) =>
      JSON.stringify(previous.securityGroups.find((group) => group.id === id)) !==
      JSON.stringify(next.securityGroups.find((group) => group.id === id))
    let changed = false
    for (const resource of next.resources) {
      const before = previous.resources.find((candidate) => candidate.id === resource.id)
      const groups = securityGroupIdsOf(resource)
      if (JSON.stringify(before) !== JSON.stringify(resource) || groups.some(groupChanged)) {
        sunlightStartedAt[resource.id] = now
        changed = true
      }
    }
    if (JSON.stringify(previous.routeTables) !== JSON.stringify(next.routeTables)) {
      // A route change takes effect at the gateway it concerns.
      for (const gateway of [
        ...resourcesOfKind(next, 'internet-gateway'),
        ...resourcesOfKind(next, 'nat-gateway'),
      ]) {
        sunlightStartedAt[gateway.id] = now
      }
      changed = true
    }
    if (changed) playSound('change-applied')
  }

  /**
   * The level started again (Reset level): everything this view remembers from the last go
   * is forgotten, so every Cloudling stands where it began, kite in hand. An attacker who
   * got in used to stay in, snickering, because the level's opening sky would let him in
   * again (Simon, Level 7, 23 December 2026).
   */
  function startAgain(state: ReturnType<Store['getState']>): void {
    attempt = state.attempt
    standing = []
    standingRun = null
    standingScene = null
    scripts = []
    scriptsScene = null
    previousRunTime = 0
    speech = null
    sunlightStartedAt = {}
    lastScene = state.scene // no golden sunlight: nothing was changed, only put back
    drag = null
    dragAction = null
    press = null
    showTray('off', null)
  }

  function frame(timestamp: number): void {
    now = timestamp
    const state = store.getState()
    if (state.attempt !== attempt) startAgain(state)
    // Nothing moving faster than a slow bob: wait for the idle rate (framePacing.ts).
    const fullRate = needsFullRate({
      changed: dirty || state !== lastDrawnState,
      flying: state.phase === 'flying',
      handling: drag !== null || press !== null,
      sinceInput: timestamp - lastInputAt,
      animating:
        speechShowing(speech, timestamp) || standing.some((breach) => breach.snappedAt !== null),
      effectAges: Object.values(sunlightStartedAt).map((started) => timestamp - started),
    })
    if (!frameDue(timestamp, lastDrawnAt, fullRate)) {
      frameRequest = requestAnimationFrame(frame)
      return
    }
    lastDrawnAt = timestamp
    lastDrawnState = state
    dirty = false
    if (state.scene !== lastScene) {
      noteSceneChange(lastScene, state.scene)
      lastScene = state.scene
    }
    const layout = layoutScene(state.scene, skyExtrasOf(state.level))
    const reducedMotion = prefersReducedMotion()

    // Which run, if any, is on show? Only one that still describes the current scene.
    const showRun = state.lastRun !== null && state.lastRunIsCurrent
    // In a crowd level the crowd is what flies; the named kites are its regulars. Those
    // outside it fly their own journeys alongside, where the level says so (Level 4).
    const crowd = showRun ? (state.lastRun?.crowd ?? null) : null
    if (showRun && state.lastRun && scriptsScene !== state.scene) {
      scripts = crowd
        ? state.level.flyOutsideCrowd
          ? buildScripts(outsideCrowd(state.lastRun, state.level), state.scene, layout)
          : []
        : buildScripts(state.lastRun, state.scene, layout)
      scriptsScene = state.scene
    }
    if (!showRun) {
      scripts = []
      scriptsScene = null
    }

    let runTime = Infinity // landed: every kite at its final frame
    if (state.phase === 'flying') {
      // With reduced motion there is no flight: after a short beat the result is shown as a static path.
      runTime = reducedMotion
        ? timestamp - runStartedAt > 400
          ? Infinity
          : 0
        : crowd
          ? crowdClock(crowd, timestamp - runStartedAt) // eventful minutes play slower
          : timestamp - runStartedAt
      if (!reducedMotion) {
        if (crowd) {
          for (const cue of crowdCuesBetween(crowd, previousRunTime, runTime))
            playSound(cue.sound, cue.volume)
          for (const sound of soundsBetween(scripts, previousRunTime, runTime)) playSound(sound)
        } else {
          for (const sound of soundsBetween(scripts, previousRunTime, runTime)) playSound(sound)
        }
      }
      previousRunTime = runTime
      // A night's pipeline (Level 11) plays after the kites have landed.
      const total = crowd
        ? Math.max(crowdRunDuration(crowd), runDuration(scripts))
        : runDuration(scripts) +
          nightDuration(showRun ? (state.lastRun?.pipeline ?? null) : null, state.scene)
      if (runTime >= total) store.finishRun()
    }
    const pipeline = showRun ? (state.lastRun?.pipeline ?? null) : null
    const nightTime =
      pipeline === null ? -1 : Number.isFinite(runTime) ? runTime - runDuration(scripts) : Infinity
    const minute =
      state.phase === 'flying' && crowd && Number.isFinite(runTime)
        ? Math.min(crowd.ticks.length - 1, Math.floor(runTime / TICK_DURATION))
        : null
    if (minute !== shownMinute) {
      shownMinute = minute
      callbacks.onCrowdMinute?.(minute)
    }

    // A breach outlasts its run (brief, Section 6): the cloud stays compromised, with the
    // attacker's string still attached, until the player fixes the cause. The moment
    // the sky as it now stands would turn the attacker away, the string snaps.
    if (state.phase === 'flying') {
      standing = []
      standingRun = null
    } else if (showRun && state.lastRun && standingRun !== state.lastRun) {
      standingRun = state.lastRun
      standing = state.lastRun.kiteRuns
        .filter((kiteRun) => kiteRun.result.outcome === 'breach')
        .map((kiteRun) => {
          // What the attack got into: the cloud it was delivered to (a web server
          // behind the load balancer, say), else the cloud it aimed at.
          const delivered = [...kiteRun.result.trace]
            .reverse()
            .find((step) => step.check === 'delivery' && step.at.kind === 'resource')
          const id = delivered?.at.kind === 'resource' ? delivered.at.id : undefined
          const script = scripts.find((each) => each.kiteRun.kite.id === kiteRun.kite.id)
          return {
            kiteId: kiteRun.kite.id,
            resourceId:
              id && state.scene.resources.some((resource) => resource.id === id)
                ? id
                : kiteRun.kite.destinationId,
            at: script ? frameAt(script, Infinity).kitePosition : { x: 0, y: 0 },
            snappedAt: null,
          }
        })
      standingScene = state.scene
    }
    if (
      !showRun &&
      state.phase !== 'flying' &&
      standingScene !== state.scene &&
      standing.length > 0
    ) {
      standingScene = state.scene
      const rehearsal = rehearse(state.level, state.scene, state.narrationIndex)
      for (const breach of standing) {
        if (breach.snappedAt !== null) continue
        const now = rehearsal.kiteRuns.find((kiteRun) => kiteRun.kite.id === breach.kiteId)
        if (now && now.result.outcome !== 'breach') {
          breach.snappedAt = timestamp
          playSound('string-snap')
        }
      }
    }
    standing = standing.filter(
      (breach) =>
        breach.snappedAt === null ||
        (!reducedMotion && timestamp - breach.snappedAt < SNAP_DURATION),
    )
    const compromisedIds = standing
      .filter((breach) => breach.snappedAt === null)
      .map((breach) => breach.resourceId)

    // The light (Level 12): the night's clock while it flies, else the narrator's step's time.
    const stepTime = timeOfDayAt(
      state.level.timeOfDay,
      state.level.narration,
      state.narrationIndex,
      null,
    )
    const timeOnShow =
      stepTime !== null && state.phase === 'flying' && crowd?.startsAt && Number.isFinite(runTime)
        ? minutesOfDay(crowd.startsAt) + runTime / TICK_DURATION
        : stepTime
    lastHits = drawSky(context!, {
      level: state.level,
      population: populationAt(state.level, state.narrationIndex),
      scene: state.scene,
      layout,
      time: timestamp,
      lockedIds: state.level.lockedIds,
      editable: state.phase !== 'flying',
      scripts,
      runTime,
      crowd,
      pipeline,
      audience: showRun ? (state.lastRun?.audience ?? null) : null,
      minutesOfDay: timeOnShow,
      nightTime,
      compromisedIds,
      standingBreaches: showRun ? [] : standing,
      sunlightStartedAt,
      highlights,
      selectedKiteId,
      drag,
      speech: speechShowing(speech, timestamp)
        ? { kiteId: speech.kiteId, opacity: speechOpacity(speech, timestamp, reducedMotion) }
        : null,
      levelDone: levelDone(state.level, state.narrationIndex),
      outcomes:
        showRun && state.lastRun
          ? Object.fromEntries(
              state.lastRun.kiteRuns.map((each) => [each.kite.id, each.result.outcome]),
            )
          : {},
      reducedMotion,
    })
    frameRequest = requestAnimationFrame(frame)
  }

  // --- pointer input ---------------------------------------------------------

  /**
   * The kite whose Cloudling, or whose kite, is under the pointer. The kite is wherever
   * the last frame drew it: up in the sky mid-flight, back in the hand, or on the ground
   * (Simon, Level 11: clicking the kite did nothing).
   */
  function kiteAt(point: Point): string | undefined {
    const state = store.getState()
    const population = populationAt(state.level, state.narrationIndex)
    const byCloudling = population.find((kite) => {
      const feet = cloudlingPosition(kite.groundPosition)
      return (
        Math.abs(point.x - feet.x) <= 20 &&
        point.y >= feet.y - CLOUDLING_HEIGHT - 8 &&
        point.y <= feet.y + 22
      )
    })
    if (byCloudling) return byCloudling.id
    // Nearest kite within reach: a kite is about 24 by 30 pixels.
    let nearest: { id: string; distance: number } | undefined
    for (const kite of population) {
      const drawn = lastHits.kites[kite.id]
      if (!drawn) continue
      const distance = Math.hypot(point.x - drawn.x, point.y - drawn.y)
      if (distance <= 20 && (!nearest || distance < nearest.distance))
        nearest = { id: kite.id, distance }
    }
    return nearest?.id
  }

  /** Over the weather station, in a level that has one (a crowd's, or Level 11's night). */
  function stationAt(point: Point): boolean {
    const { level } = store.getState()
    return (
      (level.crowd !== undefined || level.pipeline !== undefined) &&
      contains(WEATHER_STATION_AREA, point)
    )
  }

  function onPointerDown(event: PointerEvent): void {
    lastInputAt = performance.now()
    const state = store.getState()
    const point = toStage(event)
    const layout = layoutScene(state.scene, skyExtrasOf(state.level))
    const editable = state.phase !== 'flying'
    const locked = (id: string) => state.level.lockedIds.includes(id)

    const kiteId = kiteAt(point)
    if (kiteId) {
      press = { kind: 'kite', id: kiteId, at: point }
      return
    }
    // A click anywhere else closes a Cloudling's bubble (Simon, 23 December 2026).
    speech = closeSpeech(speech, performance.now())
    if (contains(cidrLabelRect(layoutScene(state.scene, skyExtrasOf(state.level)).vpc), point)) {
      press = { kind: 'cidr', at: point }
      return
    }
    if (editable) {
      // Connector handles sit on top of their clouds, so test them first.
      const handleOwner = state.scene.resources.find((resource) => {
        const rect = layout.clouds[resource.id]
        if (!rect || locked(resource.id) || !canStartConnection(resource.kind)) return false
        const handle = handlePosition(rect)
        return Math.hypot(point.x - handle.x, point.y - handle.y) <= 11
      })
      if (handleOwner) {
        dragAction = { kind: 'connect', fromId: handleOwner.id }
        drag = { kind: 'connect', from: point, to: point }
        canvas.setPointerCapture(event.pointerId)
        return
      }
    }
    const resource = resourceAt(state.scene, layout, point)
    const subnet = subnetAt(state.scene, layout, point)
    press = resource
      ? { kind: 'resource', id: resource.id, at: point }
      : stationAt(point)
        ? { kind: 'station', at: point }
        : subnet
          ? { kind: 'subnet', id: subnet.id, at: point }
          : { kind: 'nothing', at: point }
    canvas.setPointerCapture(event.pointerId)
  }

  /** A pointing hand over anything that does something when clicked. */
  function updateCursor(point: Point): void {
    const state = store.getState()
    const layout = layoutScene(state.scene, skyExtrasOf(state.level))
    const clickable =
      kiteAt(point) !== undefined ||
      contains(cidrLabelRect(layout.vpc), point) ||
      resourceAt(state.scene, layout, point) !== undefined ||
      stationAt(point) ||
      subnetAt(state.scene, layout, point) !== undefined
    canvas.style.cursor = drag ? 'grabbing' : clickable ? 'pointer' : 'default'
  }

  function onPointerMove(event: PointerEvent): void {
    lastInputAt = performance.now()
    const point = toStage(event)
    if (!drag && !press) updateCursor(point)
    if (drag?.kind === 'connect') {
      drag = { ...drag, to: point }
      return
    }
    if (drag?.kind === 'place') {
      drag = { ...drag, point }
      if (dragAction?.kind === 'move')
        showTray(trayDragAt(dragAction.plan, point), dragAction.resourceId)
      return
    }
    // A press on a cloud that moves, or that can go back to the tray, becomes a drag once
    // the pointer has travelled far enough. Any other press stays a click.
    if (
      press?.kind === 'resource' &&
      Math.hypot(point.x - press.at.x, point.y - press.at.y) > DRAG_THRESHOLD
    ) {
      const state = store.getState()
      const pressedId = press.id
      const resource = state.scene.resources.find((candidate) => candidate.id === pressedId)
      const layout = layoutScene(state.scene, skyExtrasOf(state.level))
      const plan = cloudDragFor(state.level, state.scene, layout, state.phase, pressedId)
      if (resource && plan) {
        dragAction = { kind: 'move', resourceId: resource.id, plan }
        drag = { kind: 'place', resourceKind: resource.kind, point, zones: plan.zones }
        press = null
        showTray(trayDragAt(plan, point), resource.id)
      }
    }
  }

  function finishDrag(point: Point, overSky: boolean): void {
    const state = store.getState()
    const layout = layoutScene(state.scene, skyExtrasOf(state.level))
    const action = dragAction
    drag = null
    dragAction = null
    showTray('off', null)
    if (!action) return

    if (action.kind === 'connect') {
      const target = resourceAt(state.scene, layout, point)
      if (!target || target.id === action.fromId) return
      const result = connect(state.scene, action.fromId, target.id)
      if (result.ok) store.applyEdit(() => result.scene)
      else callbacks.onMessage(result.reason)
      return
    }
    if (action.kind === 'palette') {
      if (!overSky) return // let go over the tray: nothing placed
      const kind = action.entry.resource.kind
      // Only a drop over a lit zone places the cloud (ADR 0007). Anywhere else, it goes back.
      const zone = zoneAt(
        dropZones(layout, kind, validSubnetsFor(state.scene, action.entry.resource)),
        point,
      )
      if (zone) callbacks.onPlaced(action.entry, zone.subnetId)
      else callbacks.onDropRejected(kind)
      return
    }
    const resource = state.scene.resources.find((candidate) => candidate.id === action.resourceId)
    if (!resource) return
    const drop = cloudDrop(action.plan, point)
    if (drop.kind === 'take-out') {
      // Over the tray: the screen takes it out, or asks first, or says why it can't go yet.
      callbacks.onTakeOut?.(resource.id)
    } else if (drop.kind === 'move') {
      store.applyEdit((scene) => moveToSubnet(scene, resource.id, drop.subnetId))
    } else {
      // Dropped outside its band: the cloud stays where it belongs, and says why.
      playSound('drift-back')
      callbacks.onDriftedBack(resource, action.plan.toTray)
    }
  }

  function onPointerUp(event: PointerEvent): void {
    const point = toStage(event)
    if (drag) {
      finishDrag(point, true)
      return
    }
    const pressed = press
    press = null
    if (!pressed) return
    switch (pressed.kind) {
      case 'resource':
        callbacks.onSelectResource(pressed.id)
        break
      case 'subnet':
        callbacks.onSelectSubnet(pressed.id)
        break
      case 'kite':
        // The Cloudling says what it wants, or stops if it was the one speaking; after a
        // flight its kite's journey opens too.
        speech = clickCloudling(speech, pressed.id, performance.now())
        playSound('click')
        callbacks.onSelectKite(pressed.id)
        break
      case 'cidr':
        callbacks.onSelectVpcCidr()
        break
      case 'station':
        playSound('click')
        callbacks.onSelectStation?.()
        break
      case 'nothing':
        callbacks.onSelectNothing()
        break
    }
  }

  /** A click anywhere off the sky (a panel, a card, the narrator) closes a bubble too. */
  function onWindowDown(event: PointerEvent): void {
    if (event.target === canvas || !speechShowing(speech, performance.now())) return
    speech = closeSpeech(speech, performance.now())
    dirty = true
  }

  // A palette drag starts outside the canvas, so it is tracked on the window.
  function onWindowMove(event: PointerEvent): void {
    if (drag) lastInputAt = performance.now()
    if (dragAction?.kind === 'palette' && drag?.kind === 'place')
      drag = { ...drag, point: toStage(event) }
  }
  function onWindowUp(event: PointerEvent): void {
    if (dragAction?.kind !== 'palette') return
    const bounds = canvas.getBoundingClientRect()
    const inside =
      event.clientX >= bounds.left &&
      event.clientX <= bounds.right &&
      event.clientY >= bounds.top &&
      event.clientY <= bounds.bottom
    const point = toStage(event)
    // The palette tray and side panel sit over the canvas; only the open sky counts.
    finishDrag(point, inside && point.x > 196 && point.x < 1084)
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointerdown', onWindowDown)
  window.addEventListener('pointermove', onWindowMove)
  window.addEventListener('pointerup', onWindowUp)
  frameRequest = requestAnimationFrame(frame)

  return {
    beginPaletteDrag(entry, event) {
      const state = store.getState()
      if (state.phase === 'flying') return
      const kind = entry.resource.kind
      dragAction = { kind: 'palette', entry }
      drag = {
        kind: 'place',
        resourceKind: kind,
        point: toStage(event),
        zones: dropZones(
          layoutScene(state.scene, skyExtrasOf(state.level)),
          kind,
          validSubnetsFor(state.scene, entry.resource),
        ),
      }
    },
    setHighlights(next) {
      highlights = next
      dirty = true
    },
    setSelectedKite(kiteId) {
      selectedKiteId = kiteId
      dirty = true
    },
    setActive(next) {
      if (next === active) return
      active = next
      if (!active) {
        cancelAnimationFrame(frameRequest)
        suspendedAt = performance.now()
        drag = null
        dragAction = null
        press = null
        showTray('off', null)
        return
      }
      // Carry on where the player left off: a flight resumes rather than jumping ahead.
      const paused = performance.now() - suspendedAt
      runStartedAt += paused
      if (speech)
        speech = {
          ...speech,
          startedAt: speech.startedAt + paused,
          endsAt: speech.endsAt + paused,
        }
      dirty = true
      frameRequest = requestAnimationFrame(frame)
    },
    play() {
      runStartedAt = now
      previousRunTime = 0
      scriptsScene = null // rebuild the timetable for this run on the next frame
    },
    destroy() {
      cancelAnimationFrame(frameRequest)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointerdown', onWindowDown)
      window.removeEventListener('pointermove', onWindowMove)
      window.removeEventListener('pointerup', onWindowUp)
    },
  }
}
