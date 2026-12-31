// The game screen: the sky in the middle, panels around it. This file wires
// the store, the sky view and the panels together and redraws the panels
// whenever the game state or the screen's own state (which card is open) changes.

import { HTTPS_PORT, type CrowdRecord, type Resource } from '../engine'
import {
  canAskProfessor,
  centreOf,
  cloudlingPosition,
  createSkyView,
  createStore,
  earnedMore,
  flownWithoutAdvancing,
  layoutScene,
  loadSavedData,
  onTour,
  readoutOnBoard,
  rememberGreeting,
  rememberTour,
  SKY,
  STAGE,
  type Rect,
  skyExtrasOf,
  tourAnswered,
  tourAt,
  tourFor,
  tourOpens,
  tourView,
  STATION_BOARD,
  WEATHER_STATION_AREA,
  placeFromPalette,
  objectiveTickTimes,
  VERDICT_MS,
  playSound,
  professorAdvises,
  professorSays,
  readyToFly,
  recordLevelResult,
  removeResource,
  standsUnderLog,
  type GameState,
  type TrayDrag,
  soundOfCompletion,
} from '../game'
import {
  kiteToFlow,
  populationAt,
  REGION_NAMES,
  type Kite,
  type KiteRun,
  type Level,
  type PaletteEntry,
} from '../levels'
import { removalBlocker, renderConfigCard, type CardSubject } from './configCards'
import { mountCardView } from './cardView'
import { button, h, redraw, wearRegion } from './dom'
import { mountTour, type Lit } from './tour'
import {
  backInTray,
  DRIFT_BACK_TIP,
  EXPLANATIONS,
  renderNarrator,
  renderObjectives,
  renderPalette,
  renderProfessorBubble,
  renderResults,
  renderStationLog,
  renderAdvisorReport,
  renderTraceInspector,
  scrollToTheStop,
  type CrowdKiteChoice,
} from './panels'

export type GameNavigation = {
  /** Opens the menu over the level, which stays as it is and can be resumed. */
  toMenu(): void
  /** Null on the last level. */
  toNextLevel: (() => void) | null
}

export type GameScreen = {
  /** Hides or shows the level without losing it: the menu is opened over a paused level. */
  setActive(active: boolean): void
  /** Redraws the panels: a picture has arrived (ADR 0016). The sky redraws every frame anyway. */
  refresh(): void
  /** The level has come into full view (ADR 0010): Professor Oktas's tour or greeting begins. */
  inView(): void
  destroy(): void
}

/** Mounts the game for one level into `root`. */
export function mountGameScreen(
  root: HTMLElement,
  level: Level,
  navigation: GameNavigation,
  /** The player has just flown here with Professor Oktas (ADR 0077). */
  flownIn = false,
): GameScreen {
  const store = createStore(level)
  // The level's region dresses its interface: tabs, card headers, buttons, shadows (ADR 0038).
  wearRegion(root, level.region)

  // What this screen itself remembers (the game state lives in the store).
  let openCard: CardSubject | null = null
  /** A heading to pulse on a card opened from a trace: the refusing security group's. */
  let tracePulse: { cardId: string; key: string } | null = null
  /** The weather station's log is open: every event of the last flight. */
  let stationLogOpen = false
  /** Trusted Advisor's report on the last flight is open (Level 4). */
  let advisorOpen = false
  let selectedKiteId: string | null = null
  /** A kite from the crowd whose journey is open, chosen on the weather station. */
  let selectedCrowdKite: CrowdKiteChoice | null = null
  /**
   * The narrator step whose Professor Oktas bubble is open (ADR 0047). It closes when the
   * step changes, whichever way: done, read past, or gone back to.
   */
  let professorOpenAt: string | null = null
  /**
   * What he says unasked, once flight after flight has had something wrong (ADR 0063), and
   * the step it was said at. It closes like the other bubble, and when the kites fly again.
   */
  let advice: { words: string; stepId: string | undefined } | null = null
  let explanation: { resourceId: string; text: string } | null = null
  /** A cloud is being placed, and its explanation is about to open. */
  let placing = false
  let message: string | null = null
  let messageTimer = 0
  let resultsOpen = false
  /**
   * The last flight's verdict is in: its endings have played out and every objective has
   * ticked. Only then does Professor Oktas speak of it, and offer the results (ADR 0070).
   */
  let verdictIn = true
  let verdictTimer = 0
  /**
   * How many of the last run's objectives have ticked so far: they tick one at a time
   * after landing (ADR 0011). Everything counts as ticked until a run lands.
   */
  let objectivesTicked = Number.POSITIVE_INFINITY
  /** In a crowd level, the minute the flying crowd has reached; null when not flying. */
  let crowdMinute: number | null = null
  let tickTimers: number[] = []
  /** A cloud whose removal waits on the player confirming the level's warning. */
  let pendingRemoval: string | null = null
  /** A cloud being dragged that the tray would take, and whether it is over the tray. */
  let trayDrag: { state: TrayDrag; resourceId: string | null } = { state: 'off', resourceId: null }
  /** A control to focus once the cards are redrawn (a redrawn card scrolls back to its top). */
  let focusAfterDraw: string | null = null
  /**
   * How far down the open kite's log is, and whose it is, on which flight: a redraw keeps
   * the reader's place, and a newly opened log starts at what stopped the kite (ADR 0071).
   */
  let logPlace: { of: string; top: number } | null = null
  /**
   * Where Professor Oktas has got to with his tour of the screen (Level 1, ADR 0072), or with
   * his welcome to a new Region (ADR 0076).
   */
  let tour = tourFor(level, loadSavedData(), flownIn)
  let active = true
  let previousPhase: GameState['phase'] = 'editing'
  /** Which go at the level the screen is showing (GameState.attempt). */
  let attempt = store.getState().attempt

  /**
   * The level started again (Reset level): closes every card, log and report, and forgets
   * every message, so the screen is as it was when the level opened (ADR 0061).
   */
  function startAgain(): void {
    openCard = null
    tracePulse = null
    stationLogOpen = false
    advisorOpen = false
    selectedKiteId = null
    selectedCrowdKite = null
    cardView.close()
    professorOpenAt = null
    advice = null
    explanation = null
    message = null
    window.clearTimeout(messageTimer)
    resultsOpen = false
    crowdMinute = null
    pendingRemoval = null
    trayDrag = { state: 'off', resourceId: null }
    focusAfterDraw = null
    sidePanel.scrollTop = 0
    palette.scrollTop = 0
  }

  const canvas = h('canvas', {
    class: 'sky',
    attrs: {
      'aria-label': 'The sky: your VPC, its clouds, and the Cloudlings on the ground',
      role: 'img',
    },
  })
  const topBar = h('header', { class: 'top-bar' })
  const palette = h('aside', { class: 'palette', attrs: { 'aria-label': 'Clouds you can add' } })
  const sidePanel = h('aside', { class: 'side-panel', attrs: { 'aria-label': 'Objectives' } })
  const narrator = h('section', { class: 'narrator', attrs: { 'aria-label': 'Narrator' } })
  const cardLayer = h('div', { class: 'card-layer' })
  root.replaceChildren(canvas, topBar, palette, sidePanel, narrator, cardLayer)
  // Over everything, and out of the panels' redraws, so a card keeps its side and its place
  // (ADR 0074). The results mark the cards still to be opened.
  const cardView = mountCardView(root, () => {
    if (resultsOpen) draw()
  })
  const tourScreen = onTour(tour)
    ? mountTour(root, cardLayer, !level.tour, {
        onAnswer() {
          playSound('click')
          tour = tourAnswered(level, tour)
          draw()
        },
        onSkip() {
          playSound('click')
          tour = { at: 'over' }
          draw()
        },
      })
    : null

  /** What a light on the tour falls on, in stage pixels. Read once the panels are drawn. */
  function litBy(light: string, layout: ReturnType<typeof layoutScene>): Rect | null {
    const scale = root.getBoundingClientRect().width / STAGE.width || 1
    const origin = root.getBoundingClientRect()
    const round = (elements: Iterable<Element>): Rect | null => {
      const boxes = [...elements].map((each) => each.getBoundingClientRect())
      if (boxes.length === 0) return null
      const left = Math.min(...boxes.map((box) => box.left))
      const top = Math.min(...boxes.map((box) => box.top))
      return {
        x: (left - origin.left) / scale,
        y: (top - origin.top) / scale,
        width: (Math.max(...boxes.map((box) => box.right)) - left) / scale,
        height: (Math.max(...boxes.map((box) => box.bottom)) - top) / scale,
      }
    }
    /** One headed section of the side panel, to the next heading. */
    const section = (heading: string) => {
      const parts = [...sidePanel.children]
      const from = parts.findIndex((part) => part.tagName === 'H2' && part.textContent === heading)
      const next = parts.findIndex((part, index) => index > from && part.tagName === 'H2')
      return from < 0 ? null : round(parts.slice(from, next < 0 ? undefined : next))
    }
    const [kind, id] = light.split(':')
    if (kind === 'subnet') return layout.subnets[id ?? ''] ?? null
    if (kind === 'cloud') {
      const cloud = layout.clouds[id ?? '']
      // With its name, under it.
      return cloud
        ? { x: cloud.x - 14, y: cloud.y - 4, width: cloud.width + 28, height: cloud.height + 22 }
        : null
    }
    switch (light) {
      case 'tray':
        return round(palette.children)
      case 'objectives':
        return section('Objectives')
      case 'stars':
        return section('Stars')
      case 'buttons':
        return round(topBar.querySelectorAll('.button-row'))
      case 'banner':
        return round([narrator])
      case 'vpc':
        // From its name to the names of what stands on its lower edge.
        return { ...layout.vpc, y: layout.vpc.y - 24, height: layout.vpc.height + 64 }
      case 'cloudlings':
        return {
          x: SKY.left + 4,
          y: SKY.groundY - 86,
          width: SKY.right - SKY.left - 8,
          height: 106,
        }
      case 'station': {
        // Where its readout is on a board beside the post, a bucket stands over them (Level 4).
        const { x, y, width, height } = WEATHER_STATION_AREA
        const top = readoutOnBoard(store.getState().scene, skyExtrasOf(level))
          ? STATION_BOARD.y - 4
          : y
        return { x, y: top, width: width - 4, height: y + height - top }
      }
      case 'speech':
        return { x: SKY.left + 4, y: 330, width: SKY.right - SKY.left - 8, height: 302 }
      default:
        return null
    }
  }

  /** Draws the tour, last of all: its lights fall on the panels as they now stand. */
  function drawTour(state: GameState): void {
    if (!tourScreen) return
    tour = tourAt(level, tour, state.narrationIndex)
    if (tour.at === 'over') {
      if (level.tour) rememberTour()
      else rememberGreeting(level.region)
      tourScreen.end(narrator)
    }
    const view = tourView(level, tour, state.narrationIndex)
    if (view) {
      const layout = layoutScene(state.scene, skyExtrasOf(level))
      const lit = view.stop.light.flatMap((key): Lit[] => {
        const rect = litBy(key, layout)
        return rect ? [{ key, rect }] : []
      })
      tourScreen.show(view, lit, state.phase === 'flying')
    }
    // While he has the floor, nothing in the dark can be reached with the keyboard either.
    const blocked = onTour(tour) && tourScreen.blocking
    for (const part of [canvas, topBar, palette, sidePanel, narrator, cardLayer])
      part.inert = blocked
  }

  function showMessage(text: string): void {
    message = text
    window.clearTimeout(messageTimer)
    messageTimer = window.setTimeout(() => {
      message = null
      draw()
    }, 4500)
    draw()
  }

  /** Why the cloud belongs where it is; for one the tray would take, how to take it out. */
  function explainPlacement(resource: Resource, couldTakeOut = false): void {
    const placement = EXPLANATIONS[resource.kind]?.placement ?? ''
    explanation = {
      resourceId: resource.id,
      text: couldTakeOut ? `${placement} ${DRIFT_BACK_TIP}`.trim() : placement,
    }
    draw()
  }

  function place(entry: PaletteEntry, subnetId: string | undefined): void {
    // The note beside it is on its way: a step that waits for it to be closed (Level 1) must
    // not think there is none.
    placing = true
    store.noteWindows({ ...store.getState().windows, note: true })
    store.applyEdit((scene) => placeFromPalette(scene, entry, subnetId))
    placing = false
    // An earlier message (a rejected drop, a cloud gone back to the tray) is out of date.
    message = null
    // Every placement explains why the cloud belongs in its band.
    explainPlacement(entry.resource)
  }

  const nameOf = (kind: Resource['kind']) => EXPLANATIONS[kind]?.label ?? kind

  /** Opens the weather station's log, closing whatever card was open (one card at a time). */
  function openStationLog(): void {
    openCard = null
    selectedKiteId = null
    selectedCrowdKite = null
    stationLogOpen = true
    advisorOpen = false
    playSound('card-open')
    draw()
  }

  /** Opens Trusted Advisor's report, closing whatever card was open. */
  function openAdvisor(): void {
    openCard = null
    selectedKiteId = null
    selectedCrowdKite = null
    stationLogOpen = false
    advisorOpen = true
    playSound('card-open')
    draw()
  }

  const sky = createSkyView(canvas, store, {
    onSelectResource(id) {
      selectedKiteId = null
      selectedCrowdKite = null
      stationLogOpen = false
      advisorOpen = false
      openCard = { kind: 'resource', id }
      store.noteCardOpened(id)
      playSound('card-open')
      draw()
    },
    onSelectSubnet(id) {
      selectedKiteId = null
      selectedCrowdKite = null
      stationLogOpen = false
      advisorOpen = false
      openCard = { kind: 'subnet', id }
      store.noteCardOpened(id)
      playSound('card-open')
      draw()
    },
    onSelectKite(id) {
      // The Cloudling says what it wants (the sky view draws the bubble). Once the kites
      // have flown, its kite's journey opens in the trace inspector as well.
      openCard = null
      selectedCrowdKite = null
      stationLogOpen = false
      advisorOpen = false
      selectedKiteId = store.getState().lastRun ? id : null
      if (selectedKiteId) playSound('card-open')
      draw()
    },
    onSelectStation() {
      // Not while the kites fly: the side panel follows the flight minute by minute.
      if (store.getState().phase === 'flying') return
      openStationLog()
    },
    onSelectVpcCidr() {
      cardView.open('concept-cidr')
    },
    onSelectNothing() {
      openCard = null
      selectedKiteId = null
      selectedCrowdKite = null
      stationLogOpen = false
      advisorOpen = false
      draw()
    },
    onPlaced: place,
    onDropRejected(kind) {
      playSound('drift-back')
      showMessage(
        `That isn't where the ${nameOf(kind)} goes, so it went back to the tray. ${EXPLANATIONS[kind]?.placement ?? ''}`,
      )
    },
    onDriftedBack: explainPlacement,
    onTakeOut: takeOut,
    onTrayDrag(state, resourceId) {
      trayDrag = { state, resourceId }
      drawPalette(store.getState())
    },
    onMessage: showMessage,
    onCrowdMinute(minute) {
      crowdMinute = minute
      drawSidePanel(store.getState())
    },
  })

  function fly(): void {
    openCard = null
    selectedKiteId = null
    selectedCrowdKite = null
    stationLogOpen = false
    advisorOpen = false
    explanation = null
    store.startRun()
    sky.play()
  }

  /** Back to the sky from the results: Professor Oktas has something to say to that. */
  function closeResults(): void {
    resultsOpen = false
    store.keepBuilding()
    draw()
  }

  function removeNow(resourceId: string): void {
    const removed = store.getState().scene.resources.find((each) => each.id === resourceId)
    openCard = null
    explanation = null
    pendingRemoval = null
    store.applyEdit((scene) => removeResource(scene, resourceId))
    // It goes back to the tray as it was at the start of the level (ADR 0044).
    const gone = !store.getState().scene.resources.some((each) => each.id === resourceId)
    if (removed && gone) showMessage(backInTray(removed, store.getState().scene))
    else draw()
  }

  /**
   * Takes a cloud out of the sky, from its card's button or dropped on the tray (Simon,
   * 9 December 2026). One with the level's warning asks first, on its card; one that can't
   * go yet (a key still encrypting, a file system still mounted) drifts back and says why.
   */
  function takeOut(resourceId: string): void {
    const state = store.getState()
    const resource = state.scene.resources.find((each) => each.id === resourceId)
    if (!resource || state.phase === 'flying') return
    const blocker = removalBlocker(state.scene, resource)
    if (blocker) {
      playSound('drift-back')
      showMessage(blocker)
      return
    }
    // Some clouds carry a warning first (Level 1's load balancer and gateway).
    if (level.removalWarnings?.[resourceId]) {
      selectedKiteId = null
      selectedCrowdKite = null
      stationLogOpen = false
      advisorOpen = false
      if (!(openCard?.kind === 'resource' && openCard.id === resourceId)) {
        openCard = { kind: 'resource', id: resourceId }
        store.noteCardOpened(resourceId)
      }
      pendingRemoval = resourceId
      // Focus the safe choice: it also scrolls the warning into view.
      focusAfterDraw = 'card-remove-keep'
      playSound('hint')
      draw()
      return
    }
    removeNow(resourceId)
  }

  /**
   * The tray. Redrawn on its own while a cloud of the sky is dragged where it would take
   * it: lit, with what letting go does (ADR 0044).
   */
  function drawPalette(state: GameState, highlight: string | null = paletteHighlight(state)): void {
    const dragged =
      trayDrag.state === 'off'
        ? undefined
        : state.scene.resources.find((each) => each.id === trayDrag.resourceId)
    palette.classList.toggle('drop-open', dragged !== undefined)
    palette.classList.toggle('drop-over', dragged !== undefined && trayDrag.state === 'over')
    redraw(
      palette,
      ...renderPalette(
        state,
        highlight,
        (entry, event) => sky.beginPaletteDrag(entry, event),
        (entry, fromKeyboard) => {
          if (state.scene.resources.some((resource) => resource.id === entry.resource.id)) return
          // Enter or Space: the keyboard route places it in its default spot (the first valid
          // subnet for subnet-bound clouds). A mouse click is told to drag instead.
          if (fromKeyboard) place(entry, undefined)
          else
            showMessage(
              `Drag the ${nameOf(entry.resource.kind)} into the sky, and let go when the place it belongs lights up.`,
            )
        },
        dragged ? { resource: dragged, over: trayDrag.state === 'over' } : null,
      ),
    )
  }

  /** The tray card the narrator's step points at, if any. */
  function paletteHighlight(state: GameState): string | null {
    const step = state.level.narration[state.narrationIndex]
    const highlights = step?.highlight === undefined ? [] : [step.highlight].flat()
    return highlights.find((item) => item.startsWith('palette:')) ?? null
  }

  /** The objectives, stars and weather station. Redrawn on its own as the crowd's minutes pass. */
  function drawSidePanel(state: GameState): void {
    redraw(
      sidePanel,
      ...renderObjectives(
        state,
        (objectiveId) => {
          playSound('hint')
          store.revealHint(objectiveId)
        },
        (choice) => {
          openCard = null
          selectedKiteId = null
          stationLogOpen = false
          advisorOpen = false
          selectedCrowdKite = choice
          playSound('card-open')
          draw()
        },
        objectivesTicked,
        crowdMinute,
        openStationLog,
        openAdvisor,
        (id) => cardView.open(id),
      ),
    )
  }

  function draw(): void {
    const state = store.getState()
    // A pending removal belongs to the card it was asked on.
    if (pendingRemoval && !(openCard?.kind === 'resource' && openCard.id === pendingRemoval))
      pendingRemoval = null
    const step = state.level.narration[state.narrationIndex]
    const highlights = step?.highlight === undefined ? [] : [step.highlight].flat()
    // After a flight that fell short, flying again is not the next thing to do: the button
    // points itself out once a change would get through (readyToFly).
    const fellShort = flownWithoutAdvancing(state)
    const highlight =
      highlights.find(
        (item) => item.startsWith('palette:') || (item === 'button:fly' && !fellShort),
      ) ?? null
    const flying = state.phase === 'flying'

    sky.setHighlights(
      highlights.filter((item) => item.startsWith('resource:') || item.startsWith('subnet:')),
    )
    sky.setSelectedKite(selectedKiteId)

    redraw(
      topBar,
      h(
        'div',
        { class: 'level-title' },
        h('strong', { textContent: `Level ${level.id} · ${level.title}` }),
        h('span', { textContent: `${REGION_NAMES[level.region]} · ${level.region}` }),
      ),
      h(
        'div',
        { class: 'button-row' },
        flying
          ? button('Stop', () => store.finishRun(), 'fly', 'primary')
          : button(
              'Fly kites',
              fly,
              'fly',
              `primary${highlight === 'button:fly' || readyToFly(state) ? ' pointed-at' : ''}`,
            ),
        button('Undo', () => store.undo(), 'undo', 'quiet', flying || state.undoStack.length === 0),
        button('Redo', () => store.redo(), 'redo', 'quiet', flying || state.redoStack.length === 0),
        button('Reset level', () => store.reset(), 'reset', 'quiet', flying),
        button('Menu', navigation.toMenu, 'menu', 'quiet'),
      ),
    )

    drawPalette(state, highlight)
    drawSidePanel(state)
    // Professor Oktas can be asked on a step that waits for the sky to change; while the
    // kites fly, like the cards, he waits.
    if (professorOpenAt !== null && professorOpenAt !== step?.id) professorOpenAt = null
    if (advice !== null && (flying || advice.stepId !== step?.id)) advice = null
    const askable =
      step !== undefined &&
      (canAskProfessor(level, state.narrationIndex) || advice !== null) &&
      !flying
    // Past the last step he has nothing to be asked, but still speaks up.
    const professorOpen = advice !== null || (askable && professorOpenAt === step.id)
    redraw(
      narrator,
      ...renderNarrator(
        state,
        () => {
          playSound('click')
          store.acknowledgeNarration()
        },
        (cardId) => {
          cardView.open(cardId)
        },
        askable
          ? {
              open: professorOpen,
              toggle: () => {
                professorOpenAt = professorOpen ? null : step.id
                advice = null
                playSound('click')
                draw()
              },
            }
          : null,
        {
          verdictIn,
          onResults: () => {
            resultsOpen = true
            playSound('card-open')
            draw()
          },
        },
        onTour(tour),
      ),
    )

    // --- floating layer: one card at a time, plus small boxes -----------------
    const layout = layoutScene(state.scene, skyExtrasOf(level))
    const floating: (HTMLElement | null)[] = []

    // A Cloudling's last journey stays open to read after a change, marked as such, so the
    // player can keep following it while fixing what stopped it (Simon, Level 10).
    const showingRun = state.lastRun !== null && !flying
    const kiteRun = !showingRun
      ? undefined
      : selectedCrowdKite && state.lastRun?.crowd
        ? crowdKiteRun(level, state.lastRun.crowd, selectedCrowdKite)
        : state.lastRun?.kiteRuns.find((candidate) => candidate.kite.id === selectedKiteId)
    let card: HTMLElement | null = null
    let cardAnchorX = 640
    if (kiteRun) {
      card = renderTraceInspector(
        kiteRun,
        state.scene,
        () => {
          selectedKiteId = null
          selectedCrowdKite = null
          draw()
        },
        !state.lastRunIsCurrent,
        kiteRun.kite.id === level.pipeline?.sourceKiteId
          ? (state.lastRun?.pipeline?.frames ?? [])
          : [],
        (resourceId, focusKey, pulseKey) => {
          // From the step that was refused to the card that keeps the group, at its rules.
          selectedKiteId = null
          selectedCrowdKite = null
          stationLogOpen = false
          advisorOpen = false
          openCard = { kind: 'resource', id: resourceId }
          tracePulse = { cardId: resourceId, key: pulseKey }
          focusAfterDraw = focusKey
          playSound('card-open')
          draw()
        },
        level.logCards ? { entries: level.logCards, open: (id) => cardView.open(id) } : null,
      )
      cardAnchorX = 0 // the trace card always sits on the right, clear of the Cloudlings
    } else if (openCard && !flying) {
      card = renderConfigCard(openCard, state, {
        edit: (change) => store.applyEdit(change),
        close: () => {
          openCard = null
          tracePulse = null
          draw()
        },
        openFactCard: (id) => {
          cardView.open(id)
        },
        remove: takeOut,
        pendingRemoval,
        // The headings the current narrator step points at pulse until it is done, and
        // the group a trace sent the player to.
        pulse: [
          ...(level.narration[state.narrationIndex]?.pulse ?? []),
          ...(tracePulse && tracePulse.cardId === openCard.id ? [tracePulse.key] : []),
        ],
        confirmRemove: removeNow,
        cancelRemove: () => {
          pendingRemoval = null
          focusAfterDraw = 'card-remove'
          draw()
        },
      })
      const rect =
        openCard.kind === 'resource' ? layout.clouds[openCard.id] : layout.subnets[openCard.id]
      if (rect) cardAnchorX = centreOf(rect).x
    } else if (stationLogOpen && !flying) {
      card = renderStationLog(state, () => {
        stationLogOpen = false
        draw()
      })
      cardAnchorX = 1280 // the station is on the right: its log opens on the left
    } else if (advisorOpen && !flying) {
      card = renderAdvisorReport(
        state,
        () => {
          advisorOpen = false
          draw()
        },
        (id) => {
          cardView.open(id)
        },
      )
      cardAnchorX = 1280 // from the side panel, on the right: it opens on the left
    }
    if (card) {
      // Open the card on the opposite side from the thing it describes, so both stay visible.
      card.classList.add(cardAnchorX < 640 ? 'on-right' : 'on-left')
      floating.push(card)
    }

    const explained = explanation ? layout.clouds[explanation.resourceId] : undefined
    if (explanation && explained && !flying) {
      const box = h(
        'div',
        { class: 'explanation', attrs: { role: 'status' } },
        h('p', { textContent: explanation.text }),
        h('button', {
          type: 'button',
          class: 'close',
          textContent: '×',
          onclick: () => {
            explanation = null
            draw()
          },
          attrs: { 'aria-label': 'Close explanation', 'data-focus-key': 'explanation-close' },
        }),
      )
      // Beside the cloud, never on top of it, and never under an open card: to its right
      // if there is room, otherwise to its left, otherwise just below it.
      const boxWidth = 260
      const gap = 14
      const cardOnRight = card?.classList.contains('on-right') ?? false
      const cardOnLeft = card?.classList.contains('on-left') ?? false
      const free = { from: cardOnLeft ? 524 : 204, to: cardOnRight ? 756 : 1076 }
      const rightOfCloud = explained.x + explained.width + gap
      const leftOfCloud = explained.x - boxWidth - gap
      let left = rightOfCloud
      let top = Math.max(explained.y - 6, 50)
      if (rightOfCloud + boxWidth > free.to) {
        if (leftOfCloud >= free.from) left = leftOfCloud
        else {
          const centred = centreOf(explained).x - boxWidth / 2
          left = Math.min(Math.max(centred, free.from), free.to - boxWidth)
          top = explained.y + explained.height + gap
        }
      }
      box.style.left = `${Math.max(left, 204)}px`
      box.style.top = `${top}px`
      floating.push(box)
    }
    if (message)
      floating.push(h('div', { class: 'toast', textContent: message, attrs: { role: 'status' } }))
    // What he says follows the sky: build a part while it's open and it's in his list. A
    // click on the bubble closes it, and focus goes back to him.
    const professorWords = professorOpen ? (advice?.words ?? professorSays(state)) : null
    if (professorWords)
      floating.push(
        renderProfessorBubble(professorWords, () => {
          professorOpenAt = null
          advice = null
          draw()
          narrator.querySelector<HTMLElement>('[data-focus-key="professor"]')?.focus()
        }),
      )

    if (resultsOpen) {
      floating.push(
        renderResults(state, {
          keepBuilding: closeResults,
          nextLevel: navigation.toNextLevel,
          toMenu: navigation.toMenu,
          openCard: (id) => cardView.open(id),
        }),
      )
    }
    // The step points at the × itself (Level 1).
    if (highlights.includes('button:close'))
      for (const box of floating) box?.querySelector('button.close')?.classList.add('pointed-at')
    const resultsPlace = cardLayer.querySelector('.results')?.scrollTop ?? 0
    const logBefore = cardLayer.querySelector('.trace-card')
    if (logBefore && logPlace) logPlace.top = logBefore.scrollTop
    redraw(cardLayer, ...floating)
    const results = cardLayer.querySelector('.results')
    if (results) results.scrollTop = resultsPlace
    // A log over the Cloudling it follows stops above its head; and the Cloudling's bubble
    // keeps clear of the log.
    const speaker = populationAt(level, state.narrationIndex).find(
      (kite) => kite.id === selectedKiteId,
    )
    if (card && kiteRun && speaker) {
      const feet = cloudlingPosition(speaker.groundPosition)
      card.classList.toggle('above-speaker', standsUnderLog(feet, card.offsetLeft))
    }
    if (card && kiteRun) {
      const of = `${attempt}·${state.runCount}·${kiteRun.kite.id}`
      if (logPlace?.of !== of) logPlace = { of, top: scrollToTheStop(card) }
      card.scrollTop = logPlace.top
    } else logPlace = null
    sky.setOpenCard(
      card && {
        x: card.offsetLeft,
        y: card.offsetTop,
        width: card.offsetWidth,
        height: card.offsetHeight,
      },
    )
    if (focusAfterDraw) {
      cardLayer.querySelector<HTMLElement>(`[data-focus-key="${focusAfterDraw}"]`)?.focus()
      focusAfterDraw = null
    }
    drawTour(state)
    // Last: a step that waited for a window to be closed moves on, and all is drawn again.
    store.noteWindows({
      card: openCard && !flying ? openCard.id : null,
      note: placing || (explained !== undefined && !flying),
    })
  }

  const clearTickTimers = (): void => {
    for (const timer of tickTimers) window.clearTimeout(timer)
    tickTimers = []
  }

  const unsubscribe = store.subscribe(() => {
    const state = store.getState()
    if (state.attempt !== attempt) {
      attempt = state.attempt
      startAgain()
    }
    // The moment the kites land: tick the objectives one at a time, evenly and in
    // the level's order, then celebrate if the level is complete (ADR 0011).
    if (previousPhase === 'flying' && state.phase === 'landed' && state.lastRun) {
      const run = state.lastRun
      // Flight after flight with something wrong: Professor Oktas says where to look.
      const words = professorAdvises(state)
      if (words !== null) {
        advice = { words, stepId: level.narration[state.narrationIndex]?.id }
        if (active) playSound('card-open')
      }
      const stillShowing = () =>
        store.getState().lastRun === run && store.getState().phase === 'landed'
      clearTickTimers()
      objectivesTicked = 0
      objectiveTickTimes(level.objectives.length).forEach((at, index) => {
        const objective = level.objectives[index]
        const tick = () => {
          if (!stillShowing()) return
          objectivesTicked = index + 1
          const met = run.objectives.find((result) => result.id === objective?.id)?.met ?? false
          if (met && active) playSound('objective-ticked')
          draw()
        }
        // The first objective ticks as the last ending finishes, which is the landing itself;
        // the redraw at the end of this handler shows it.
        if (at === 0) {
          objectivesTicked = 1
          if (run.objectives.find((result) => result.id === objective?.id)?.met && active)
            playSound('objective-ticked')
        } else tickTimers.push(window.setTimeout(tick, at))
      })
      if (run.stars.works) recordLevelResult(level.id, run.starCount)
      // The verdict waits for the endings to play out (rain and data reaching the
      // Cloudlings, ADR 0009) and for every objective to tick (ADR 0011). The results never
      // open by themselves: Professor Oktas has the floor first, and his button opens them.
      verdictIn = false
      window.clearTimeout(verdictTimer)
      verdictTimer = window.setTimeout(() => {
        if (!stillShowing()) return
        verdictIn = true
        if (run.stars.works && earnedMore(state.completions) && active)
          playSound(soundOfCompletion(run.starCount))
        draw()
      }, VERDICT_MS)
    }
    if (state.phase !== 'landed') {
      window.clearTimeout(verdictTimer)
      verdictIn = true
      clearTickTimers()
      objectivesTicked = Number.POSITIVE_INFINITY
    }
    previousPhase = state.phase
    draw()
  })

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !active) return
    // Professor Oktas has the floor: Skip is there for whoever doesn't want the tour.
    if (onTour(tour) && tourScreen?.blocking) return
    if (cardView.openId) cardView.close()
    else if (resultsOpen) closeResults()
    else if (professorOpenAt || advice) {
      professorOpenAt = null
      advice = null
    } else if (openCard || selectedKiteId) {
      openCard = null
      selectedKiteId = null
      selectedCrowdKite = null
    } else explanation = null
    draw()
  }
  window.addEventListener('keydown', onKeyDown)

  draw()
  return {
    setActive(next) {
      active = next
      sky.setActive(next)
    },
    refresh() {
      draw()
    },
    inView() {
      tour = tourOpens(tour)
      draw()
    },
    destroy() {
      unsubscribe()
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(messageTimer)
      window.clearTimeout(verdictTimer)
      clearTickTimers()
      tourScreen?.destroy()
      sky.destroy()
    },
  }
}

/**
 * One kite from the crowd, ready for the trace inspector. The journey is the engine's
 * own (crowd.ts keeps one for a served kite and one for a timed-out kite on each
 * tick); this only gives it a Cloudling to belong to.
 */
function crowdKiteRun(
  level: Level,
  crowd: CrowdRecord,
  choice: CrowdKiteChoice,
): KiteRun | undefined {
  const tick = crowd.ticks[choice.tick]
  const result =
    choice.fate === 'timed-out'
      ? tick?.timedOut
      : choice.fate === 'stopped'
        ? tick?.stopped
        : tick?.served
  if (!tick || !result || !level.crowd) return undefined
  const kite: Kite = {
    id: 'crowd',
    kind: 'friendly',
    groundPosition: 0,
    ip: level.crowd.ip,
    destinationId: level.crowd.loadBalancerId,
    port: HTTPS_PORT,
    payload: 'clean',
    label: `one of ${tick.demand} kites in the crowd, minute ${tick.tick}`,
    says: level.population[0]?.says ?? 'I want to visit the website!',
    ...(level.crowd.backendCall ? { backendCall: level.crowd.backendCall } : {}),
  }
  return { kite, flow: kiteToFlow(kite, tick.tick), result }
}
