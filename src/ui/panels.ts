// The panels around the sky: palette tray, objectives, narrator, trace
// inspector, fact cards and the results card. Each function builds DOM from the
// current state; none of them holds state of its own.

import {
  clockAt,
  costOfScene,
  natDataCoins,
  NAT_CONNECTIONS_PER_COIN,
  type AdvisorCheck,
  type AdvisorStatus,
  crowdTimeline,
  excusedTick,
  type CrowdExcuse,
  type CrowdRecord,
  resourcesOfKind,
  securityGroupIdsOf,
  type TickRecord,
  expandAutoScalingGroups,
  failingStep,
  type Resource,
  type ResourceKind,
  type ResourceRef,
  type FrameRecord,
  type Scene,
  type TraceStep,
} from '../engine'
import {
  ART,
  artPicture,
  type ArtId,
  frameLabels,
  wellArchitectedShortfalls,
  bandOf,
  CHECK_LABELS,
  crowdLog,
  drawCloud,
  endingStanding,
  fleetSizes,
  GENUS_OF,
  lastWords,
  levelDone,
  logStretches,
  membersFailed,
  membersTimedOut,
  minuteLabel,
  narrationTextFor,
  listOf,
  OUTCOME_LABELS,
  playedTicks,
  portOfJourney,
  PROFESSOR_NAME,
  resultsToHand,
  spriteIdOf,
  spriteSize,
  settledFrom,
  traceTitles,
  pipelineLog,
  type GameState,
  type LogEntry,
  type PipelineLogEntry,
} from '../game'
import {
  cloudAtlasPage,
  crowdInForce,
  FACT_CARDS,
  inTray,
  landedLabel,
  REGION_NAMES,
  textSegments,
  trayEntries,
  type KiteRun,
  type Level,
  type PaletteEntry,
} from '../levels'
import explanations from '../../content/explanations.json'
import { button, h } from './dom'

/** Above the tidy-up notes, which cost no star (ADR 0041). */
const TIDY_HEADING = 'Tidy-up (no star lost):'

export const EXPLANATIONS: Record<string, { label: string; placement: string }> = explanations

// ---------------------------------------------------------------------------
// Palette tray
// ---------------------------------------------------------------------------

const BAND_HEADINGS = {
  low: 'Low – public',
  mid: 'Mid – private',
  high: 'High – account',
  vertical: 'Every altitude',
  regional: 'Outside the VPC – Regional',
  station: 'Weather station – CloudWatch',
  edge: 'Outside the VPC – global',
}

/** The part of a tray card's 72 × 40 icon that a cloud is drawn in. */
const ICON_AREA = { width: 64, height: 34 }

/**
 * How big a cloud is drawn on its tray card: its box in the sky, scaled to fit the icon
 * without stretching, so its picture keeps its shape (ADR 0050). The S3 tower stays tall
 * and thin, the load balancer wide and flat. A box flatter than 4:1 (the WAF net, the EFS
 * mist) is drawn 4:1, deeper than it is, or it would be a line.
 */
export function trayIconSize(box: { width: number; height: number }): {
  width: number
  height: number
} {
  const scale = Math.min(ICON_AREA.width / box.width, ICON_AREA.height / box.height)
  const width = box.width * scale
  return {
    width: Math.round(width),
    height: Math.round(Math.max(box.height * scale, width / 4)),
  }
}

/** The service-family icon: the family's cloud, small, as the sky draws it. */
function familyIcon(kind: ResourceKind): HTMLCanvasElement {
  const icon = h('canvas', {
    class: 'family-icon',
    width: 72,
    height: 40,
    attrs: { 'aria-hidden': 'true' },
  })
  const context = icon.getContext('2d')
  const { width, height } = trayIconSize(spriteSize(kind))
  const [x, y] = [Math.round((72 - width) / 2), Math.round((40 - height) / 2)]
  const look = { tint: ['#aecfeb'], sunlight: 0, opacity: 1 }
  if (context)
    drawCloud(context, GENUS_OF[kind], x, y, width, height, { ...look, art: spriteIdOf(kind) })
  // The EFS mist's filing cabinet stands in the middle of it, as in the sky (ADR 0051).
  if (context && kind === 'efs-file-system' && artPicture('construct.efs-cabinet')) {
    const cabinet = ART['construct.efs-cabinet']
    const scale = height / spriteSize(kind).height
    const [w, ht] = [Math.round(cabinet.width * scale), Math.round(cabinet.height * scale)]
    drawCloud(context, 'mist', Math.round(36 - w / 2), y + height - ht, w, ht, {
      ...look,
      art: 'construct.efs-cabinet',
    })
  }
  return icon
}

/**
 * A cloud as a sentence names it: "the NAT Gateway" when its name is its kind's label,
 * its name in quotes otherwise ("photo-bucket"), as Trusted Advisor's findings do.
 */
export function cloudName(resource: Resource): string {
  const label = EXPLANATIONS[resource.kind]?.label ?? resource.kind
  return resource.name === label ? `the ${label}` : `"${resource.name}"`
}

/** Said when a cloud has gone back to the tray (ADR 0044). */
export function backInTray(resource: Resource, after?: Scene): string {
  const name = cloudName(resource)
  const back = `${name[0]?.toUpperCase() ?? ''}${name.slice(1)} is back in the tray, with its settings from the start of the level.`
  // A group it wore that another group's rule names stays in the sky, rules and all, as on
  // AWS, which refuses to delete a referenced group (Level 1's alb-sg, which ec2-app-sg
  // names: ADR 0048).
  const kept = securityGroupIdsOf(resource).flatMap((id) => {
    const group = after?.securityGroups.find((each) => each.id === id)
    const naming = (after?.securityGroups ?? []).filter((each) =>
      [...each.inbound, ...each.outbound].some(
        (rule) => rule.peer.kind === 'security-group' && rule.peer.securityGroupId === id,
      ),
    )
    return group && naming.length > 0 ? [{ group, naming }] : []
  })
  return [
    back,
    ...kept.map(
      ({ group, naming }) =>
        `Its security group, ${group.name}, stays in the sky with its rules: ${
          naming.length === 1
            ? `a rule in ${naming[0]?.name ?? ''} names it`
            : `rules in ${listOf(naming.map((each) => each.name))} name it`
        }.`,
    ),
  ].join(' ')
}

/** Added to a cloud's placement note when it drifts back from a drag the tray would have taken. */
export const DRIFT_BACK_TIP = 'To take it out of the sky, let go over the tray.'

/**
 * The tray's note: none while it holds a cloud; otherwise whether the level has nothing
 * to add, or every cloud is in the sky.
 */
export function trayNote(level: Level, scene: Scene): string | null {
  if (inTray(level, scene).length > 0) return null
  return level.palette.length === 0
    ? 'Nothing to add in this level: everything you need is already in the sky.'
    : 'Every cloud is in the sky.'
}

export function renderPalette(
  state: GameState,
  highlight: string | null,
  onDragStart: (entry: PaletteEntry, event: PointerEvent) => void,
  /** `fromKeyboard` is true for Enter or Space, false for a mouse or touch click. */
  onActivate: (entry: PaletteEntry, fromKeyboard: boolean) => void,
  /** A cloud of the sky dragged where the tray would take it: what letting go does. */
  takingOut: { resource: Resource; over: boolean } | null = null,
): HTMLElement[] {
  const available = inTray(state.level, state.scene)
  const parts: HTMLElement[] = [h('h2', { textContent: 'Clouds' })]
  // While a cloud of the sky is carried over, the banner says what letting go does instead.
  const note = takingOut ? null : trayNote(state.level, state.scene)
  if (note) parts.push(h('p', { class: 'note', textContent: note }))
  if (takingOut)
    parts.push(
      h(
        'div',
        { class: `tray-drop${takingOut.over ? ' over' : ''}`, attrs: { 'aria-hidden': 'true' } },
        h('strong', { textContent: 'Let go here' }),
        h('span', {
          textContent: `to put ${cloudName(takingOut.resource)} back in the tray. Its settings go back to how they were at the start of the level.`,
        }),
      ),
    )
  for (const band of ['edge', 'low', 'mid', 'high', 'vertical', 'regional', 'station'] as const) {
    const entries = available.filter((entry) => bandOf(entry.resource) === band)
    if (entries.length === 0) continue
    parts.push(h('h3', { textContent: BAND_HEADINGS[band] }))
    for (const entry of entries) {
      const id = entry.resource.id
      const card = h(
        'button',
        {
          type: 'button',
          // A long tray (Level 11 has eight clouds) uses smaller cards, so it fits unscrolled.
          class: `specimen${available.length > 5 ? ' compact' : ''}${highlight === `palette:${id}` ? ' pointed-at' : ''}`,
          disabled: state.phase === 'flying',
          attrs: {
            'data-focus-key': `palette-${id}`,
            'data-palette-id': id,
            title: 'Drag into the sky and let go where it lights up, or press Enter to place',
          },
        },
        familyIcon(entry.resource.kind),
        h('span', {
          class: 'specimen-name',
          // A bastion host is an EC2 instance, but the tray names it for what it is for.
          textContent:
            entry.resource.kind === 'ec2-instance' && entry.resource.publicAddress
              ? entry.resource.name
              : (EXPLANATIONS[entry.resource.kind]?.label ?? entry.resource.name),
        }),
        // Two of a kind in the tray (Level 11's roles and queues, Level 5's two servers
        // once taken out): say which is which.
        ...(trayEntries(state.level).filter((each) => each.resource.kind === entry.resource.kind)
          .length > 1 || bandOf(entry.resource) === 'regional'
          ? [h('span', { class: 'specimen-id', textContent: entry.resource.name })]
          : []),
      )
      card.onpointerdown = (event) => onDragStart(entry, event)
      // Enter or Space places the cloud in its default spot: the keyboard route. A mouse
      // click does not, since the player is meant to find where the cloud goes (ADR 0007).
      // A click from the keyboard has no pointer behind it, so its `detail` is 0.
      card.onclick = (event) => onActivate(entry, event.detail === 0)
      parts.push(card)
    }
  }
  return parts
}

// ---------------------------------------------------------------------------
// Objectives, stars and hints
// ---------------------------------------------------------------------------

/** Which crowd kite's journey to open in the trace inspector: one from a given tick. */
export type CrowdKiteChoice = { tick: number; fate: 'served' | 'timed-out' | 'stopped' }

/**
 * The objectives, stars and running cost. `ticked` is how many objectives have ticked
 * since the kites landed: they tick one at a time, in the level's order, and the stars
 * wait until all of them have (ADR 0011).
 */
export function renderObjectives(
  state: GameState,
  onHint: (objectiveId: string) => void,
  onFollowCrowdKite: (choice: CrowdKiteChoice) => void = () => {},
  ticked: number = Number.POSITIVE_INFINITY,
  /** In a crowd level, the minute the flying crowd has reached (ADR 0012). */
  crowdMinute: number | null = null,
  /** Opens the weather station's log, every event of the last flight. */
  onOpenStationLog: () => void = () => {},
  /** Opens Trusted Advisor's report on the last flight (Level 4). */
  onOpenAdvisor: () => void = () => {},
): HTMLElement[] {
  const { level, lastRun, lastRunIsCurrent } = state
  const judged = lastRun !== null && lastRunIsCurrent && state.phase !== 'flying'
  const allTicked = ticked >= level.objectives.length
  const parts: HTMLElement[] = [h('h2', { textContent: 'Objectives' })]

  const list = h('ul', { class: 'objectives' })
  for (const [index, objective] of level.objectives.entries()) {
    const met =
      judged &&
      index < ticked &&
      (lastRun?.objectives.find((result) => result.id === objective.id)?.met ?? false)
    const tier = state.hintTiers[objective.id] ?? 0
    const hint = level.hints.find((candidate) => candidate.objectiveId === objective.id)
    const item = h(
      'li',
      { class: met ? 'met' : '' },
      h('span', { class: 'tick', textContent: met ? '☑' : '☐', attrs: { 'aria-hidden': 'true' } }),
      h('span', { textContent: objective.text }),
      h('span', { class: 'visually-hidden', textContent: met ? ' (met)' : ' (not met yet)' }),
    )
    if (hint) {
      const tiers = [hint.nudge, hint.pointer.text, hint.nearAnswer]
      for (let shown = 0; shown < tier; shown++)
        item.append(h('p', { class: 'hint', textContent: tiers[shown] ?? '' }))
      // While the objectives are still ticking, one not yet reached offers no hint: it may
      // be about to tick.
      const waitingToTick = judged && index >= ticked
      if (tier < 3 && !met && !waitingToTick) {
        item.append(
          button(
            tier === 0 ? 'Hint' : 'Another hint',
            () => onHint(objective.id),
            `hint-${objective.id}`,
            'link',
          ),
        )
      }
    }
    list.append(item)
  }
  parts.push(list)
  if (!judged)
    parts.push(
      h('p', {
        class: 'note',
        textContent:
          state.phase === 'flying' ? 'Kites are flying…' : 'Fly the kites to test your sky.',
      }),
    )

  // Running cost, for levels whose goals mention it. Coins are not prices, and say so.
  const usesCost = [
    ...level.objectives.map((objective) => objective.predicate),
    ...level.stars.wellArchitected.predicates,
  ].some((predicate) => predicate.kind === 'cost-at-most')
  if (usesCost) {
    const cost = costOfScene(state.scene)
    parts.push(
      h('h2', { textContent: 'Running cost' }),
      h('p', { class: 'cost-total', textContent: `${cost.total} coins` }),
      h(
        'ul',
        { class: 'cost-lines' },
        ...cost.lines.map((line) => h('li', { textContent: `${line.name}: ${line.coins}` })),
      ),
    )
    // A NAT Gateway is charged by the GB as well as by the hour (Level 4): what the last
    // flight's data cost, beside the hourly figure rather than in it.
    const carried = lastRun
      ? Object.values(lastRun.usage.natCarried).reduce((sum, count) => sum + count, 0)
      : 0
    if (lastRun && carried > 0 && state.phase !== 'flying') {
      const what = level.crowd?.backendCall?.action === 's3:Write' ? 'uploads' : 'connections'
      parts.push(
        h('p', {
          class: 'cost-data',
          textContent: `And for data: the NAT Gateway carried ${carried} ${what} in your last flight, ${natDataCoins(carried)} coins at a coin for every ${NAT_CONNECTIONS_PER_COIN}.`,
        }),
      )
    }
    parts.push(
      h('p', {
        class: 'note',
        textContent: 'Coins are illustrative units for comparing choices, not real AWS prices.',
      }),
    )
  }

  // The weather station: CloudWatch's view of the crowd, for levels that have one.
  if (level.crowd)
    parts.push(
      ...renderWeatherStation(state, judged, onFollowCrowdKite, crowdMinute, onOpenStationLog),
    )
  if (level.trustedAdvisor) parts.push(...renderAdvisorSection(state, onOpenAdvisor))

  parts.push(h('h2', { textContent: 'Stars' }))
  const stars = judged && allTicked ? lastRun?.stars : undefined
  const starRow = (earned: boolean | undefined, text: string) =>
    h(
      'li',
      { class: earned ? 'met' : '' },
      h('span', {
        class: 'tick',
        textContent: earned ? '★' : '☆',
        attrs: { 'aria-hidden': 'true' },
      }),
      h('span', { textContent: text }),
    )
  parts.push(
    h(
      'ul',
      { class: 'objectives' },
      starRow(stars?.works, 'It works: every objective met'),
      starRow(stars?.leastPrivilege, 'Least privilege: nothing opens more than it needs'),
      starRow(stars?.wellArchitected, `Well architected: ${level.stars.wellArchitected.text}`),
    ),
  )
  if (judged && stars?.works && lastRun && lastRun.findings.length > 0) {
    parts.push(h('p', { class: 'note', textContent: 'For the least-privilege star:' }))
    parts.push(
      h(
        'ul',
        { class: 'findings' },
        ...lastRun.findings.map((finding) => h('li', { textContent: finding.message })),
      ),
    )
  }
  // What the well-architected star still needs, where the game can tell (ADR 0034).
  const shortfalls =
    judged && stars?.works && lastRun ? wellArchitectedShortfalls(level, state.scene, lastRun) : []
  if (shortfalls.length > 0) {
    parts.push(h('p', { class: 'note', textContent: 'For the well-architected star:' }))
    parts.push(
      h(
        'ul',
        { class: 'findings' },
        ...shortfalls.map((reason) => h('li', { textContent: reason })),
      ),
    )
  }
  // Rules that only repeat another: worth tidying, but no star depends on them (ADR 0041).
  if (judged && lastRun && lastRun.notes.length > 0) {
    parts.push(h('p', { class: 'note', textContent: TIDY_HEADING }))
    parts.push(
      h(
        'ul',
        { class: 'findings tidy' },
        ...lastRun.notes.map((note) => h('li', { textContent: note.message })),
      ),
    )
  }
  return parts
}

// ---------------------------------------------------------------------------
// Weather station: CloudWatch's view of a crowd
// ---------------------------------------------------------------------------

/** Each cloud's name by id, so CloudWatch's log can name the database. */
function resourceNames(state: GameState): Record<string, string> {
  return Object.fromEntries(state.scene.resources.map((resource) => [resource.id, resource.name]))
}

/** The scaling policy's CPU target, if a group in the scene has one. */
function targetPercent(state: GameState): number | null {
  const group = resourcesOfKind(state.scene, 'auto-scaling-group').find(
    (candidate) => candidate.scaling !== null,
  )
  return group?.scaling?.targetCpuPercent ?? null
}

/** CloudWatch's log as a list: what changed, minute by minute (crowdPlayback.ts, crowdLog). */
function logList(entries: LogEntry[], record: CrowdRecord): HTMLElement {
  return h(
    'ol',
    { class: 'cloudwatch-log' },
    ...entries.map((entry) =>
      h(
        'li',
        { class: `log-${entry.kind}` },
        h('span', { class: 'log-minute', textContent: minuteLabel(record, entry.minute) }),
        h('span', { textContent: entry.text }),
      ),
    ),
  )
}

/** The CPU a crowd's flight measured: one figure if it never moved, else lowest to highest. */
function cpuRange(crowd: CrowdRecord): string {
  const readings = crowd.ticks.map((tick) => tick.cpuPercent)
  const lowest = Math.min(...readings)
  const highest = Math.max(...readings)
  return lowest === highest ? `${lowest}%` : `${lowest}% to ${highest}%`
}

function renderWeatherStation(
  state: GameState,
  judged: boolean,
  onFollowCrowdKite: (choice: CrowdKiteChoice) => void,
  minute: number | null,
  onOpenStationLog: () => void,
): HTMLElement[] {
  const { level, lastRun } = state
  // Level 11's station has no panel of its own: its log opens from the sky, or from here.
  if (level.pipeline && !level.crowd)
    return lastRun?.pipeline && state.phase !== 'flying'
      ? [
          h('h2', { textContent: 'Weather station' }),
          button(
            'CloudWatch log: every event of the night',
            onOpenStationLog,
            'open-station-log',
            'link',
          ),
        ]
      : []
  if (!level.crowd) return []
  const parts: HTMLElement[] = [h('h2', { textContent: 'Weather station' })]
  const target = targetPercent(state)

  // While the crowd flies: CloudWatch's log, a line for each change, as it happens.
  if (state.phase === 'flying' && state.lastRunIsCurrent && lastRun?.crowd) {
    const entries = crowdLog(lastRun.crowd, target, resourceNames(state)).filter(
      (entry) => entry.minute <= (minute ?? -1),
    )
    parts.push(
      h('p', { class: 'note', textContent: 'CloudWatch, minute by minute:' }),
      logList(entries.slice(-8), lastRun.crowd),
    )
    return parts
  }

  const crowd = judged ? lastRun?.crowd : null
  if (!crowd) {
    const sizes = crowdTimeline(level.crowd, level.events).map((moment) => moment.kites)
    const steady = sizes.every((size) => size === sizes[0])
    // A night with a clock (Level 12): when it runs, and that it comes later.
    const startsAt = level.crowd.startsAt
    if (startsAt !== undefined) {
      parts.push(
        h('p', {
          class: 'note',
          textContent: `Tonight, ${startsAt} to ${clockAt(startsAt, level.crowd.ticks)}: from ${sizes[0] ?? 0} Cloudlings booking at a time to ${Math.max(...sizes)} in the rush. Each keeps one kite up. ${level.crowdFrom !== undefined && !crowdInForce(level, state.narrationIndex) ? 'The night comes later: these flights are the named Cloudlings alone.' : "Fly the kites and watch CloudWatch's readout, bottom right."}`,
        }),
      )
      return parts
    }
    parts.push(
      h('p', {
        class: 'note',
        textContent: steady
          ? `${sizes[0] ?? 0} Cloudlings each keep one kite up, all day. Fly the kites and watch the sky, and CloudWatch's dial, bottom right.`
          : `A crowd is coming: from ${sizes[0] ?? 0} Cloudlings to ${Math.max(...sizes)}, in groups, then home again. Each keeps one kite up. Fly the kites and watch CloudWatch's dial, bottom right.`,
      }),
    )
    return parts
  }

  // After the run: what happened, in Cloudlings and instances rather than kite counts.
  const peak = Math.max(1, ...crowd.ticks.map((tick) => tick.demand))
  const blocked = crowd.ticks.every((tick) => tick.blocked === tick.demand && tick.demand > 0)
  const timedOutMembers = membersTimedOut(crowd)
  const failedMembers = membersFailed(crowd)
  const failedIn = (tick: TickRecord) => tick.dropped + tick.blocked
  // Failures only while a database failed over: the part no architecture avoids.
  const onlyInFailover =
    crowd.ticks.some((tick) => failedIn(tick) > 0) &&
    crowd.ticks.every(
      (tick) =>
        failedIn(tick) === 0 ||
        tick.databases.some((database) => database.status === 'failing-over'),
    )
  const worst = crowd.ticks.reduce((best, tick) => (failedIn(tick) > failedIn(best) ? tick : best))
  // A night with a clock (Level 12): kites lost only while something was recovering are
  // said so, in the order the night had them, as the objective judges them (excusedTick).
  const failedZone = crowd.ticks.find((tick) => tick.failedZones.length > 0)
  const excuses: [CrowdExcuse, string][] = [
    ['spot-reclaim', 'the Spot reclaim'],
    ['zone-recovery', `zone ${failedZone?.failedZones.join(' and ') ?? ''}'s failure`],
    ['database-failover', 'the database failover'],
  ]
  const listed = (words: string[]) =>
    words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '')
  const lostTicks = crowd.ticks.filter((tick) => failedIn(tick) > 0)
  const recovering = excuses.filter(([excuse]) =>
    lostTicks.some((tick) => excusedTick(crowd, tick, excuse)),
  )
  const onlyWhileRecovering =
    crowd.startsAt !== undefined &&
    lostTicks.length > 0 &&
    lostTicks.every((tick) => excuses.some(([excuse]) => excusedTick(crowd, tick, excuse)))
  parts.push(
    h('p', {
      class: 'cost-total',
      textContent: blocked
        ? 'No kite could get through'
        : failedMembers === 0
          ? crowd.startsAt
            ? 'Every kite answered, all night: a seat, or the back-soon page'
            : 'Every kite answered, all day'
          : onlyWhileRecovering
            ? `Every kite answered, but for ${listed(recovering.map(([, words]) => words))}`
            : onlyInFailover
              ? 'Every kite answered, except while the database failed over'
              : failedMembers === timedOutMembers
                ? `${timedOutMembers} of ${peak} Cloudlings timed out`
                : `${failedMembers} of ${peak} Cloudlings had a kite fail`,
    }),
  )
  const played = playedTicks(crowd)
  if (played < crowd.ticks.length) {
    // The day settled with nothing answered, so the run stopped early (playedTicks).
    parts.push(
      h('p', {
        class: 'note',
        textContent: `From minute ${settledFrom(crowd)} nothing changed and no kite was answered, so the run stopped after minute ${played - 1}. The rest of the day, to minute ${crowd.ticks.length - 1}, would have gone the same way.`,
      }),
    )
  }
  if (!blocked && failedIn(worst) > 0) {
    // Why the worst minute's kites failed, in the order the engine judged them.
    const database = worst.databases.find((candidate) => candidate.status !== 'available')
    const noRoom = worst.capacity > 0 ? Math.max(0, worst.demand - worst.capacity) : 0
    const reason =
      worst.targetsInService === 0
        ? 'no healthy targets'
        : worst.spotUnavailable && noRoom > 0
          ? `the Spot Instances taken back: room for ${worst.capacity}`
          : database?.status === 'failing-over'
            ? 'the database was failing over'
            : database?.status === 'unavailable'
              ? 'the database was down'
              : worst.blocked > 0
                ? 'some were turned away: see the trace'
                : noRoom > 0
                  ? `room for ${worst.capacity}`
                  : 'see the trace'
    parts.push(
      h('p', {
        class: 'note',
        textContent: `Worst minute: ${minuteLabel(crowd, worst.tick)}, when ${failedIn(worst)} of ${worst.demand} kites failed (${reason}).`,
      }),
    )
  }
  const storm = crowd.ticks.find((tick) => tick.failedZones.length > 0)
  parts.push(
    h('p', {
      class: 'note',
      textContent: storm
        ? `AZ ${storm.failedZones.join(' and ')} failed at ${crowd.startsAt ? clockAt(crowd.startsAt, storm.tick) : `minute ${storm.tick}`}. Healthy instances: ${fleetSizes(crowd).join(' → ')}.`
        : crowd.ticks.every((tick) => tick.demand === crowd.ticks[0]?.demand)
          ? // A steady crowd (Level 4): no "before" to speak of, the same load all day.
            `Instances serving: ${fleetSizes(crowd).join(' → ')}. CPU: ${cpuRange(crowd)} all day.`
          : `Instances serving: ${fleetSizes(crowd).join(' → ')}. Before the crowd, CPU was ${crowd.ticks[0]?.cpuPercent ?? 0}%.`,
    }),
  )
  if (storm) {
    // Whether each group could replace what it lost: only in a zone that is still up.
    for (const fleet of crowd.ticks.at(-1)?.fleets ?? []) {
      const name =
        state.scene.resources.find((resource) => resource.id === fleet.groupId)?.name ?? 'The group'
      const replacements = crowd.ticks.reduce(
        (sum, tick) =>
          sum + (tick.fleets.find((each) => each.groupId === fleet.groupId)?.replaced ?? 0),
        0,
      )
      const stranded = fleet.zones.a.failed + fleet.zones.b.failed
      if (replacements > 0) {
        parts.push(
          h('p', {
            class: 'note',
            textContent: `${name} launched ${replacements} replacement${replacements === 1 ? '' : 's'} in the zone that was still up.`,
          }),
        )
      } else if (stranded > 0) {
        parts.push(
          h('p', {
            class: 'note',
            textContent: `${name} had no subnet in another zone, so it had nowhere to launch replacements.`,
          }),
        )
      }
    }
  }
  const lastDatabase = crowd.ticks.at(-1)?.databases[0]
  if (lastDatabase) {
    const failoverMinutes = crowd.ticks.filter((tick) =>
      tick.databases.some((database) => database.status === 'failing-over'),
    ).length
    const name =
      state.scene.resources.find((resource) => resource.id === lastDatabase.databaseId)?.name ??
      'The database'
    parts.push(
      h('p', {
        class: 'note',
        textContent:
          lastDatabase.status === 'unavailable'
            ? `${name} went down with its zone: it had no standby.`
            : failoverMinutes > 0
              ? `${name} failed over to AZ ${lastDatabase.primaryZone} in ${failoverMinutes} minutes.`
              : `${name} answered all day, from AZ ${lastDatabase.primaryZone}.`,
      }),
    )
  }

  // One bar per minute: solid for kites answered, hatched for kites that were not.
  parts.push(
    h(
      'div',
      {
        class: 'crowd-chart',
        attrs: {
          role: 'img',
          'aria-label': `Kites each minute, ${crowd.ticks.length} minutes; hatched parts of a bar were not answered`,
        },
      },
      ...crowd.ticks.map((tick) => {
        const failed = tick.dropped + tick.blocked
        return h(
          'div',
          {
            class: 'crowd-bar',
            title: `Minute ${tick.tick}: ${tick.delivered} answered, ${failed} not, room for ${tick.capacity}`,
          },
          h('div', {
            class: 'not-delivered',
            attrs: { style: `height:${(failed / peak) * 48}px` },
          }),
          h('div', {
            class: 'delivered',
            attrs: { style: `height:${(tick.delivered / peak) * 48}px` },
          }),
        )
      }),
    ),
  )

  // Open the journey of one kite from the crowd: the engine kept one for each fate.
  const busiest = (fits: (tick: TickRecord) => boolean, by: (tick: TickRecord) => number) =>
    crowd.ticks
      .filter(fits)
      .reduce<TickRecord | null>(
        (best, tick) => (best === null || by(tick) > by(best) ? tick : best),
        null,
      )
  const timedOut = busiest(
    (tick) => tick.timedOut !== null,
    (tick) => tick.dropped,
  )
  const served = busiest(
    (tick) => tick.demand > 0,
    (tick) => tick.demand,
  )
  // A kite that reached a target but was turned away after it, or got no answer from
  // the database: the first minute it happened, when the cause is easiest to see.
  const stopped = crowd.ticks.find((tick) => tick.stopped !== null) ?? null
  // A minute with nothing healthy behind the load balancer: it fails open and tries a
  // target anyway, and the kite's journey shows why that target never answers.
  const unserved =
    crowd.ticks.find(
      (tick) => tick.capacity === 0 && tick.demand > 0 && tick.served.outcome === 'dropped',
    ) ?? null
  const follow = h('div', { class: 'follow-buttons' })
  if (unserved) {
    follow.append(
      button(
        'Follow a kite with no healthy instance to answer it',
        () => onFollowCrowdKite({ tick: unserved.tick, fate: 'served' }),
        'follow-unserved',
        'link',
      ),
    )
  }
  if (stopped) {
    follow.append(
      button(
        stopped.stopped?.outcome === 'blocked'
          ? 'Follow a kite that was turned away'
          : 'Follow a kite that got no answer',
        () => onFollowCrowdKite({ tick: stopped.tick, fate: 'stopped' }),
        'follow-stopped',
        'link',
      ),
    )
  }
  if (timedOut) {
    follow.append(
      button(
        'Follow a kite that timed out',
        () => onFollowCrowdKite({ tick: timedOut.tick, fate: 'timed-out' }),
        'follow-timed-out',
        'link',
      ),
    )
  }
  if (served) {
    follow.append(
      button(
        served.served.outcome === 'delivered'
          ? 'Follow a kite that got through'
          : 'Follow a kite that was stopped',
        () => onFollowCrowdKite({ tick: served.tick, fate: 'served' }),
        'follow-served',
        'link',
      ),
    )
  }
  parts.push(follow)

  // Every event, in its own card: click the weather station in the sky, or here.
  parts.push(
    button(
      'CloudWatch log: every event of the flight',
      onOpenStationLog,
      'open-station-log',
      'link',
    ),
  )
  return parts
}

/**
 * The weather station's log: every event of the last flight, however small, in time
 * order, with the minutes in which nothing changed left out and a run of identical
 * minutes shown once (Simon, Level 12). Opened by clicking the weather station.
 */
export function renderStationLog(state: GameState, onClose: () => void): HTMLElement {
  const { level, lastRun } = state
  const crowd = lastRun?.crowd
  const pipeline = lastRun?.pipeline
  const record = crowd ?? pipeline ?? null
  const entries: (LogEntry | PipelineLogEntry)[] = crowd
    ? crowdLog(crowd, targetPercent(state), resourceNames(state))
    : pipeline
      ? pipelineLog(pipeline, state.scene)
      : []
  const label = (minute: number) => (record ? minuteLabel(record, minute) : `${minute}′`)
  const body = h('ol', { class: 'cloudwatch-log station-log' })
  for (const stretch of logStretches(entries)) {
    const when =
      stretch.from === stretch.to
        ? label(stretch.from)
        : `${label(stretch.from)}–${label(stretch.to)}`
    body.append(
      h(
        'li',
        { class: 'log-stretch' },
        h('span', { class: 'log-minute', textContent: when }),
        h(
          'div',
          { class: 'log-lines' },
          stretch.from === stretch.to
            ? null
            : h('p', {
                class: 'note',
                textContent: `Every minute, ${stretch.to - stretch.from + 1} minutes in a row:`,
              }),
          ...stretch.entries.map((entry) =>
            h('p', { class: `log-${entry.kind}`, textContent: entry.text }),
          ),
        ),
      ),
    )
  }
  const empty = !lastRun
    ? 'Fly the kites: CloudWatch logs every event of the flight here.'
    : !record
      ? level.crowdFrom
        ? 'This flight had no crowd: the log begins with the night.'
        : 'This flight left nothing in CloudWatch’s log.'
      : null
  return h(
    'div',
    {
      class: 'config-card station-log-card',
      attrs: { role: 'dialog', 'aria-label': 'CloudWatch log' },
    },
    h(
      'header',
      { class: 'card-header' },
      h(
        'div',
        null,
        h('h3', { textContent: 'CloudWatch log' }),
        h('p', {
          class: 'subtitle',
          textContent:
            'Every event of your last flight, in time order. Quiet minutes are left out.',
        }),
      ),
      h('button', {
        type: 'button',
        class: 'close',
        textContent: '×',
        onclick: onClose,
        attrs: { 'aria-label': 'Close', 'data-focus-key': 'card-close' },
      }),
    ),
    lastRun && !state.lastRunIsCurrent && record
      ? h('p', {
          class: 'note stale-trace',
          textContent:
            'This is from your last flight. Things have changed since, so fly again to see what happens now.',
        })
      : null,
    empty ? h('p', { class: 'note', textContent: empty }) : body,
  )
}

// ---------------------------------------------------------------------------
// Trusted Advisor (Level 4)
// ---------------------------------------------------------------------------

/** A check's status in words, and a mark that differs in shape as well as colour. */
const ADVISOR_STATUS: Record<AdvisorStatus, { mark: string; words: string }> = {
  green: { mark: '✔', words: 'no problem detected' },
  yellow: { mark: '▲', words: 'investigation recommended' },
  red: { mark: '■', words: 'action recommended' },
}

const ADVISOR_CATEGORY: Record<AdvisorCheck['category'], string> = {
  'cost-optimization': 'Cost optimization',
  'fault-tolerance': 'Fault tolerance',
  security: 'Security',
}

/** The report the side panel shows: from the last flight, or none before one. */
function advisorReport(state: GameState): AdvisorCheck[] | null {
  return state.phase === 'flying' ? null : (state.lastRun?.advisor ?? null)
}

function advisorStatus(status: AdvisorStatus): HTMLElement {
  const { mark, words } = ADVISOR_STATUS[status]
  return h(
    'span',
    { class: `advisor-status advisor-${status}` },
    h('span', { class: 'advisor-mark', textContent: mark, attrs: { 'aria-hidden': 'true' } }),
    h('span', { class: 'visually-hidden', textContent: `${status}: ${words}. ` }),
  )
}

function renderAdvisorSection(state: GameState, onOpen: () => void): HTMLElement[] {
  const report = advisorReport(state)
  const parts: HTMLElement[] = [h('h2', { textContent: 'Trusted Advisor' })]
  if (!report) {
    parts.push(
      h('p', {
        class: 'note',
        textContent:
          state.phase === 'flying'
            ? 'Trusted Advisor checks the sky once the kites land.'
            : 'Trusted Advisor checks the sky after each flight: cost, fault tolerance and security.',
      }),
    )
    return parts
  }
  parts.push(
    h(
      'ul',
      { class: 'advisor-checks' },
      ...report.map((check) =>
        h('li', null, advisorStatus(check.status), h('span', { textContent: check.name })),
      ),
    ),
  )
  if (!state.lastRunIsCurrent)
    parts.push(
      h('p', {
        class: 'note',
        textContent: 'From your last flight: fly again to check the sky as it is now.',
      }),
    )
  parts.push(button('Open the report: what each check found', onOpen, 'open-advisor', 'link'))
  return parts
}

/**
 * What the report advises for a check that isn't green: AWS's recommended action, and what
 * this level offers of it, when the level says (Simon, Level 4: two checks named Auto
 * Scaling, which the level doesn't have). Null for a green check: nothing to do.
 */
export function advisorAdvice(
  level: Level,
  check: AdvisorCheck,
): { action: string; inThisLevel: string | null } | null {
  if (check.status === 'green') return null
  return { action: check.action, inThisLevel: level.advisorNotes?.[check.id] ?? null }
}

/** Trusted Advisor's report on the last flight: each check, what it found, what to do. */
export function renderAdvisorReport(
  state: GameState,
  onClose: () => void,
  onOpenCard: (factCardId: string) => void,
): HTMLElement {
  const report = advisorReport(state) ?? []
  const checks = h('ol', { class: 'advisor-report' })
  for (const check of report) {
    const advice = advisorAdvice(state.level, check)
    checks.append(
      h(
        'li',
        { class: `advisor-${check.status}` },
        h('h4', null, advisorStatus(check.status), h('span', { textContent: check.name })),
        h('p', {
          class: 'subtitle',
          textContent: `${ADVISOR_CATEGORY[check.category]} · ${ADVISOR_STATUS[check.status].words}`,
        }),
        ...(check.findings.length === 0
          ? [h('p', { class: 'note', textContent: 'Nothing here for it to check.' })]
          : check.findings.map((finding) =>
              h('p', {
                class: `advisor-finding advisor-${finding.status}`,
                textContent: finding.text,
              }),
            )),
        advice
          ? h('p', { class: 'advisor-action', textContent: `Recommended action: ${advice.action}` })
          : null,
        advice?.inThisLevel
          ? h(
              'p',
              { class: 'advisor-in-level' },
              h('strong', { textContent: 'In this level:' }),
              ` ${advice.inThisLevel}`,
            )
          : null,
      ),
    )
  }
  return h(
    'div',
    {
      class: 'config-card advisor-card',
      attrs: { role: 'dialog', 'aria-label': 'Trusted Advisor' },
    },
    h(
      'header',
      { class: 'card-header' },
      h(
        'div',
        null,
        h('h3', { textContent: 'Trusted Advisor' }),
        h('p', {
          class: 'subtitle',
          textContent: 'Four of its checks, run on your last flight.',
        }),
      ),
      h('button', {
        type: 'button',
        class: 'close',
        textContent: '×',
        onclick: onClose,
        attrs: { 'aria-label': 'Close', 'data-focus-key': 'card-close' },
      }),
    ),
    !state.lastRunIsCurrent && report.length > 0
      ? h('p', {
          class: 'note stale-trace',
          textContent:
            'This is from your last flight. Things have changed since, so fly again to see what Trusted Advisor finds now.',
        })
      : null,
    report.length === 0
      ? h('p', {
          class: 'note',
          textContent: 'Fly the kites: Trusted Advisor reports after each flight.',
        })
      : checks,
    h(
      'p',
      { class: 'note' },
      'Red: action recommended. Yellow: investigation recommended. Green: no problem detected. ',
      button(
        'What is Trusted Advisor?',
        () => onOpenCard('trusted-advisor'),
        'advisor-fact-card',
        'inline-link',
      ),
    ),
  )
}

// ---------------------------------------------------------------------------
// Narrator
// ---------------------------------------------------------------------------

/**
 * Narration text, with any `[phrase](card:id)` links drawn as links that open the
 * fact card: the longer explanation, one click away (ADR 0011).
 */
function narrationText(text: string, onOpenCard: (factCardId: string) => void): HTMLElement {
  const paragraph = h('p', null)
  for (const segment of textSegments(text)) {
    const cardId = segment.factCardId
    if (cardId === undefined) paragraph.append(segment.text)
    else
      paragraph.append(
        button(segment.text, () => onOpenCard(cardId), `narration-card-${cardId}`, 'inline-link'),
      )
  }
  return paragraph
}

/**
 * Professor Oktas beside the narrator's words. On a step that waits for the player to
 * change the sky he is a button: clicking him opens what he says about the step, and
 * clicking again closes it (ADR 0047). Elsewhere he is only his picture.
 */
function professorPortrait(
  professor: ProfessorControl | null,
  pose: ProfessorPose = 'idle',
  away = false,
): HTMLElement {
  // Out on his tour (ADR 0072): his place is kept, so the words don't move when he is back.
  if (away) return h('div', { class: 'narrator-portrait away', attrs: { 'aria-hidden': 'true' } })
  if (!professor)
    return h('div', { class: `narrator-portrait ${pose}`, attrs: { 'aria-hidden': 'true' } })
  return h('button', {
    type: 'button',
    class: `narrator-portrait ${pose} askable${professor.open ? ' open' : ''}`,
    onclick: professor.toggle,
    title: professor.open ? `Close what ${PROFESSOR_NAME} says` : `Ask ${PROFESSOR_NAME}`,
    attrs: {
      'aria-label': `Ask ${PROFESSOR_NAME} what is left to do in this step`,
      'aria-expanded': String(professor.open),
      'data-focus-key': 'professor',
    },
  })
}

/**
 * How Professor Oktas stands (ADR 0067): delighted once the level is done; pointing up at
 * the sky while it's the player's turn, on a step that waits for a change or a flight; else
 * a finger raised, explaining, on a step there is only to read.
 */
export type ProfessorPose = 'idle' | 'pointing' | 'pleased'

export function professorPose(level: Level, narrationIndex: number): ProfessorPose {
  const step = level.narration[narrationIndex]
  // Nothing to be pleased about while he tells what an attack left behind (Level 7).
  if (step?.ifGotIn) return 'idle'
  if (levelDone(level, narrationIndex)) return 'pleased'
  return step && step.advanceWhen.kind !== 'acknowledged' ? 'pointing' : 'idle'
}

/** Whether Professor Oktas can be asked on this step, and whether his bubble is open. */
export type ProfessorControl = { open: boolean; toggle: () => void }

/**
 * What Professor Oktas says, in a speech bubble above him (ADR 0047). It has no close
 * button: a click anywhere on it closes it, as a click on him does (Simon, 10 December
 * 2026), and so does Escape.
 */
export function renderProfessorBubble(words: string, close: () => void): HTMLElement {
  return h(
    'div',
    { class: 'professor-bubble', onclick: close, attrs: { role: 'status' } },
    h('p', { class: 'professor-name', textContent: PROFESSOR_NAME }),
    h('p', { class: 'professor-words', textContent: words }),
  )
}

/**
 * How far through the narrator's steps the player is. Not in Level 1, where they learn the game
 * and are told each thing to do: numbers begin at Level 2 (Simon, 29 December 2026; ADR 0072).
 */
export function stepCount(level: Level, narrationIndex: number): string | null {
  if (level.tour) return null
  const steps = level.narration.length
  return `Step ${Math.min(narrationIndex + 1, steps)} of ${steps}`
}

/** The level's end, for the narrator: is the last flight's verdict in, and the results. */
export type Ending = { verdictIn: boolean; onResults: () => void }

export function renderNarrator(
  state: GameState,
  onNext: () => void,
  onOpenCard: (factCardId: string) => void,
  professor: ProfessorControl | null = null,
  ending: Ending = { verdictIn: true, onResults: () => {} },
  /** He is on his tour of the screen, large, and not down here as well. */
  away = false,
): HTMLElement[] {
  const { level, narrationIndex } = state
  const step = level.narration[narrationIndex]
  // Once the level is complete he has words of his own, for every flight (ADR 0070).
  const last = lastWords(state, ending.verdictIn)
  const words = last?.words ?? narrationTextFor(state) ?? level.concept
  const results = resultsToHand(state, ending.verdictIn)
  const { stars, note } = endingStanding(state)
  return [
    professorPortrait(
      step ? professor : null,
      last?.pose ?? professorPose(level, narrationIndex),
      away,
    ),
    h(
      'div',
      { class: 'narrator-text', attrs: { 'aria-live': 'polite' } },
      // The step's own words, or its "not yet" words after a flight that fell short.
      narrationText(words, onOpenCard),
      // At the end the stars stand by the button instead, and leave the room to his words.
      (last && results) || stepCount(level, narrationIndex) === null
        ? null
        : h('p', { class: 'step-count', textContent: stepCount(level, narrationIndex) ?? '' }),
    ),
    ...(!last && step?.advanceWhen.kind === 'acknowledged'
      ? [button('Next', onNext, 'narrator-next', 'primary')]
      : []),
    ...(results
      ? [
          h(
            'div',
            { class: 'ending' },
            h('span', { textContent: `Level complete ${stars}` }),
            button('See results', ending.onResults, 'narrator-results', 'primary'),
            h('span', { textContent: note }),
          ),
        ]
      : []),
  ]
}

// ---------------------------------------------------------------------------
// Trace inspector: the main learning tool
// ---------------------------------------------------------------------------

const LEG_HEADINGS: Record<TraceStep['leg'], string> = {
  request: 'The request',
  'backend-request': 'The application calls another service',
  'backend-response': 'That service replies',
  response: 'The response',
  event: 'After the bucket: the frame’s events',
  'sign-in-request': 'The load balancer asks Cognito who signed in',
  'sign-in-response': 'Cognito answers',
}

/** The operator's session runs over the SSM Agent's own connection (Level 9). */
const SESSION_LEG_HEADINGS: Record<TraceStep['leg'], string> = {
  ...LEG_HEADINGS,
  'backend-request': "The SSM Agent's own connection, out to Systems Manager",
  'backend-response': 'Systems Manager replies, and the session opens',
}

function describeRef(scene: Scene, ref: ResourceRef): string {
  switch (ref.kind) {
    case 'ground':
      return 'Ground'
    case 'vpc':
      return 'VPC border'
    case 'subnet':
      return scene.subnets.find((subnet) => subnet.id === ref.id)?.name ?? 'Subnet'
    case 'resource':
      // Looked up with Auto Scaling groups expanded, so "asg#2" has a name.
      return (
        expandAutoScalingGroups(scene).resources.find((resource) => resource.id === ref.id)?.name ??
        'Resource'
      )
  }
}

export function renderTraceInspector(
  kiteRun: KiteRun,
  scene: Scene,
  onClose: () => void,
  /** The flight was before the latest change: shown, with a note (Simon, Level 10). */
  stale = false,
  /** Level 11: the frames this Cloudling's approvals uploaded, and what became of each. */
  frames: FrameRecord[] = [],
  /**
   * Opens the card that keeps a refusing security group, at the group's rules: the
   * card's id, the field to focus (which scrolls it into view), and the heading to pulse.
   */
  openCard?: (resourceId: string, focusKey: string, pulseKey: string) => void,
): HTMLElement {
  const { kite, result } = kiteRun
  const steps = [...result.trace, ...(result.responseTrace ?? [])]
  const failed = failingStep(result)
  const good =
    kite.kind === 'hostile'
      ? result.outcome === 'blocked' || result.outcome === 'dropped'
      : result.outcome === 'delivered'

  const body = h('ol', { class: 'trace' })
  const headings = kite.kind === 'operator' ? SESSION_LEG_HEADINGS : LEG_HEADINGS
  let previousLeg: TraceStep['leg'] | null = null
  steps.forEach((step, index) => {
    if (step.leg !== previousLeg) {
      // After the load balancer has asked Cognito who signed in, the request carries on.
      const heading =
        step.leg === 'request' && previousLeg === 'sign-in-response'
          ? 'Signed in: the request goes on'
          : headings[step.leg]
      body.append(h('li', { class: 'leg-heading', textContent: heading }))
      previousLeg = step.leg
    }
    const passed = step.result === 'pass'
    // A red kite stopped by a check is the defence working, not a fault to fix (ADR 0009).
    const blocked = !passed && kite.kind === 'hostile'
    body.append(
      h(
        'li',
        { class: `trace-step ${passed ? 'pass' : blocked ? 'blocked' : 'fail'}` },
        h('span', { class: 'step-number', textContent: String(index + 1) }),
        h('span', {
          class: 'step-mark',
          textContent: passed ? '✓ pass' : blocked ? '⛨ blocked here' : '✗ stopped here',
        }),
        h('strong', {
          textContent: `${CHECK_LABELS[step.check]} · ${describeRef(scene, step.at)}`,
        }),
        step.ruleRef ? h('span', { class: 'rule-ref', textContent: step.ruleRef }) : null,
        h('p', { textContent: step.explanation }),
        // Where the refusing groups are kept: their names need not match the card (Simon,
        // Level 12: "bookings-app-sg" was on bookings-fleet's card). Not for a red kite.
        !passed && !blocked ? whereGroupsAreKept(step, scene, openCard) : null,
      ),
    )
  })

  const titles = traceTitles(kite, landedLabel(kite, result.outcome), portOfJourney(kiteRun, scene))
  return h(
    'div',
    { class: 'config-card trace-card', attrs: { role: 'dialog', 'aria-label': 'Kite journey' } },
    h(
      'header',
      { class: 'card-header' },
      h(
        'div',
        null,
        h('h3', { textContent: titles.heading }),
        h('p', { class: 'subtitle', textContent: titles.subtitle }),
      ),
      h('button', {
        type: 'button',
        class: 'close',
        textContent: '×',
        onclick: onClose,
        attrs: { 'aria-label': 'Close', 'data-focus-key': 'card-close' },
      }),
    ),
    stale
      ? h('p', {
          class: 'note stale-trace',
          textContent:
            'This is from your last flight. Things have changed since, so fly again to see what happens now.',
        })
      : null,
    h(
      'p',
      { class: `outcome ${good ? 'good' : 'bad'}` },
      // Turned away by a check; timed out (nothing answered) at one.
      `${OUTCOME_LABELS[result.outcome]}${failed ? ` ${result.outcome === 'dropped' ? 'at' : 'by'} ${CHECK_LABELS[failed.check]}` : ''}. `,
      kite.kind === 'hostile'
        ? good
          ? 'The attacker was stopped: that is what you want.'
          : 'The attacker got through.'
        : kite.kind === 'operator'
          ? good
            ? 'The admin has a shell.'
            : 'The admin could not get in: something needs fixing.'
          : good
            ? 'The visitor was served.'
            : result.outcome === 'dropped'
              ? 'The visitor got no answer: something needs fixing.'
              : 'A visitor was turned away: something needs fixing.',
    ),
    // The frames first: for the approving Cloudling they are the point; the approval's
    // own journey follows.
    frames.length > 0 ? framesSection(frames, scene) : null,
    frames.length > 0 ? h('h4', { textContent: 'The approval, step by step' }) : null,
    body,
  )
}

/** How much of the step before the stop is left in view above it: there is more to read up there. */
const STEP_BEFORE_STOP = 30

/**
 * How far to scroll a newly opened log, so that the step that stopped the kite is in view
 * under the heading: on Level 10 it can be the fifteenth, and the log opened at the first
 * (29 December 2026). Nought when nothing stopped it, or it can be seen already.
 */
export function scrollToTheStop(card: HTMLElement): number {
  const stop = card.querySelector<HTMLElement>('.trace-step.fail, .trace-step.blocked')
  if (!stop || stop.offsetTop + stop.offsetHeight <= card.clientHeight) return 0
  const heading = card.querySelector<HTMLElement>('.card-header')?.offsetHeight ?? 0
  return Math.max(0, stop.offsetTop - heading - STEP_BEFORE_STOP)
}

/** Where the security groups that refused a step are kept, and how to get there. */
export type GroupsHome = {
  /** The card: the resource the step happened at (an Auto Scaling group's, for "fleet#2"). */
  cardId: string
  cardName: string
  /** The refusing groups' names, quoted. */
  groupNames: string[]
  /** The first group's field for a new rule in the refused direction (configCards.ts). */
  focusKey: string
  /** Its heading, to pulse (configCards.ts, `attention`). */
  pulseKey: string
}

/** For a step refused by security groups: the card that keeps them. */
export function refusedGroupsHome(step: TraceStep, scene: Scene): GroupsHome | null {
  const refused = step.refusedBy
  if (!refused || refused.securityGroupIds.length === 0 || step.at.kind !== 'resource') return null
  const cardId = step.at.id.split('#')[0] ?? step.at.id
  const wearer = scene.resources.find((resource) => resource.id === cardId)
  if (!wearer) return null
  const first = refused.securityGroupIds[0]!
  return {
    cardId,
    cardName: wearer.name,
    groupNames: refused.securityGroupIds.map(
      (id) => `"${scene.securityGroups.find((group) => group.id === id)?.name ?? id}"`,
    ),
    focusKey: `${first}-${refused.direction}-port`,
    pulseKey: `security-group:${first}`,
  }
}

function whereGroupsAreKept(
  step: TraceStep,
  scene: Scene,
  openCard?: (resourceId: string, focusKey: string, pulseKey: string) => void,
): HTMLElement | null {
  const home = refusedGroupsHome(step, scene)
  if (!home) return null
  const names = home.groupNames
  return h(
    'p',
    { class: 'note kept-on' },
    names.length === 1
      ? `Security group ${names[0]} is on ${home.cardName}'s card. `
      : `Security groups ${names.slice(0, -1).join(', ')} and ${names.at(-1)} are on ${home.cardName}'s card. `,
    openCard
      ? button(
          `Open ${home.cardName}'s card`,
          () => openCard(home.cardId, home.focusKey, home.pulseKey),
          'open-kept-on',
          'link',
        )
      : null,
  )
}

/**
 * Level 11: what became of the frames, grouped by how each ended, with one frame's whole
 * story open to read in each group. The kite is one approval; each frame is an upload.
 */
function framesSection(frames: FrameRecord[], scene: Scene): HTMLElement {
  // Each frame once, by how its night ended (ADR 0030): the worst outcome first.
  const readQueues = new Set(
    resourcesOfKind(scene, 'lambda-function').flatMap((fn) => fn.triggerQueueId ?? []),
  )
  const savesResults = resourcesOfKind(scene, 'lambda-function').some(
    (fn) => fn.outputBucketId !== undefined,
  )
  const setAside = (frame: FrameRecord) => Object.keys(frame.deadLetteredAt).length > 0
  const done = (frame: FrameRecord) =>
    Object.keys(savesResults ? frame.storedAt : frame.recordedAt).length > 0
  const statusOf = (frame: FrameRecord) =>
    !frame.uploaded
      ? 'never'
      : frame.lost
        ? 'lost'
        : setAside(frame)
          ? frame.corrupt
            ? 'set aside'
            : 'set aside too soon'
          : done(frame)
            ? 'done'
            : frame.waitingIn.some((queueId) => readQueues.has(queueId))
              ? 'waiting'
              : 'unprocessed'
  const groups: { title: string; good: boolean; members: FrameRecord[] }[] = [
    { status: 'never', title: 'Never reached the bucket', good: false },
    { status: 'lost', title: 'Lost after the function’s retries', good: false },
    {
      status: 'set aside too soon',
      title: 'Set aside in the dead-letter queue, though a later try would have worked',
      good: false,
    },
    { status: 'waiting', title: 'Still waiting in a queue when the night ended', good: false },
    { status: 'unprocessed', title: 'Uploaded, but never processed', good: false },
    {
      status: 'set aside',
      title: 'Set aside in the dead-letter queue: it can never be processed',
      good: true,
    },
    { status: 'done', title: savesResults ? 'Thumbnail saved' : 'Recorded', good: true },
  ].map(({ status, title, good }) => ({
    title,
    good,
    members: frames.filter((frame) => statusOf(frame) === status),
  }))
  // The producer's morning check: what each table, output bucket and dead-letter queue
  // holds, side by side, so every gap shows.
  const deadLetterIds = new Set(
    resourcesOfKind(scene, 'sqs-queue').flatMap((queue) => queue.redrive?.deadLetterQueueId ?? []),
  )
  const tally = [
    ...resourcesOfKind(scene, 'dynamodb-table').map((table) => ({
      name: table.name,
      count: frames.filter((frame) => frame.recordedAt[table.id] !== undefined).length,
    })),
    ...resourcesOfKind(scene, 's3-bucket')
      .filter((bucket) =>
        resourcesOfKind(scene, 'lambda-function').some((fn) => fn.outputBucketId === bucket.id),
      )
      .map((bucket) => ({
        name: bucket.name,
        count: frames.filter((frame) => frame.storedAt[bucket.id] !== undefined).length,
      })),
    ...[...deadLetterIds].map((id) => ({
      name: scene.resources.find((each) => each.id === id)?.name ?? id,
      count: frames.filter((frame) => frame.deadLetteredAt[id] !== undefined).length,
    })),
  ]
  // "scene 4, frames 1–311 and 313–480" (frameLabels): a gap shows.
  const labels = frameLabels
  return h(
    'section',
    { class: 'frames' },
    h('h4', { textContent: `The frames: ${frames.length} approved` }),
    ...(tally.length > 0
      ? [
          h('p', {
            class: 'note morning-check',
            textContent: `The morning check: ${tally.map((each) => `${each.name} ${each.count}`).join(' · ')}.`,
          }),
        ]
      : []),
    ...groups
      .filter((group) => group.members.length > 0)
      .map((group) => {
        const example = group.members[0]
        const steps = example
          ? example.uploaded
            ? example.trace
            : example.upload.trace.filter((step) => step.result === 'fail')
          : []
        return h(
          'details',
          { class: `frame-group ${group.good ? 'good' : 'bad'}` },
          h('summary', {
            textContent: `${group.title}: ${group.members.length} (${labels(group.members)})`,
          }),
          h('p', { class: 'note', textContent: `${example?.label ?? ''}, step by step:` }),
          h(
            'ol',
            { class: 'trace' },
            ...steps.map((step, index) =>
              h(
                'li',
                { class: `trace-step ${step.result === 'pass' ? 'pass' : 'fail'}` },
                h('span', { class: 'step-number', textContent: String(index + 1) }),
                h('span', {
                  class: 'step-mark',
                  textContent: step.result === 'pass' ? '✓ pass' : '✗ stopped here',
                }),
                h('strong', {
                  textContent: `${CHECK_LABELS[step.check]} · ${describeRef(scene, step.at)}`,
                }),
                step.ruleRef ? h('span', { class: 'rule-ref', textContent: step.ruleRef }) : null,
                h('p', { textContent: step.explanation }),
              ),
            ),
          ),
        )
      }),
  )
}

// ---------------------------------------------------------------------------
// Fact cards and results
// ---------------------------------------------------------------------------

/** Cards about something with no cloud of its own, shown with the picture nearest it. */
const FACT_CARD_ART: Partial<Record<string, ArtId>> = {
  // The mist alone is a long thin strip at this size; its cabinet says "files".
  'efs-file-system': 'construct.efs-cabinet',
  'dead-letter-queue': 'cloud.nimbostratus.sqs-queue',
  cloudwatch: 'station.body',
}

/**
 * The picture beside a fact card's title (Simon, 16 December 2026): the cloud the card is
 * about, or the one nearest it; none for an idea with no picture of its own (a VPC, a
 * subnet, a concept).
 */
export function factCardArt(id: string): ArtId | null {
  const named = FACT_CARD_ART[id]
  if (named) return named
  return id in GENUS_OF ? spriteIdOf(id as ResourceKind) : null
}

/**
 * A fact card's picture, 20 pixels tall (no wider than 90), drawn as the tray draws its
 * clouds: in the mid band's blue, with any emblem in its own colours. The weather station
 * keeps its own colours, as it does in the sky.
 */
function factCardPicture(art: ArtId): HTMLCanvasElement {
  const box = ART[art]
  const height = Math.min(20, (90 * box.height) / box.width)
  const width = (height * box.width) / box.height
  const canvas = h('canvas', {
    class: 'fact-picture',
    width: Math.round(width * 2),
    height: Math.round(height * 2),
    attrs: { 'aria-hidden': 'true' },
  })
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const context = canvas.getContext('2d')
  const tint = art.startsWith('station.') ? '#ffffff' : '#aecfeb'
  if (context)
    drawCloud(context, 'mist', 0, 0, canvas.width, canvas.height, {
      tint: [tint],
      sunlight: 0,
      opacity: 1,
      art,
    })
  return canvas
}

export function renderFactCard(id: string, onClose: () => void): HTMLElement | null {
  const card = FACT_CARDS[id]
  if (!card) return null
  const atlasPage = cloudAtlasPage(card)
  const art = factCardArt(id)
  const picture = art && artPicture(art) ? factCardPicture(art) : null
  return h(
    'div',
    { class: 'modal', attrs: { role: 'dialog', 'aria-label': card.title } },
    h(
      'div',
      { class: 'fact-card' },
      h(
        'h3',
        { class: picture ? 'with-picture' : '' },
        h(
          'span',
          null,
          // The name Professor Oktas gives them (ADR 0072).
          h('span', { class: 'fact-kind', textContent: 'Cloudspotter card' }),
          card.title,
        ),
        picture,
      ),
      h('p', { textContent: card.body }),
      card.points && card.points.length > 0
        ? h(
            'ul',
            { class: 'fact-points' },
            ...card.points.map((text) => h('li', { textContent: text })),
          )
        : null,
      card.simplifications.length > 0 ? h('h4', { textContent: 'Simplified in this game' }) : null,
      card.simplifications.length > 0
        ? h('ul', null, ...card.simplifications.map((text) => h('li', { textContent: text })))
        : null,
      h('h4', { textContent: 'In the AWS docs' }),
      h(
        'ul',
        { class: 'aws-docs' },
        ...card.awsDocs.map((page) =>
          h(
            'li',
            null,
            h('a', { href: page.url, textContent: page.title, target: '_blank', rel: 'noopener' }),
          ),
        ),
      ),
      atlasPage === undefined
        ? null
        : h('p', { class: 'atlas-ref', textContent: `Read more in Cloud Atlas, p. ${atlasPage}` }),
      button('Close', onClose, 'fact-close', 'primary'),
    ),
  )
}

export function renderResults(
  state: GameState,
  actions: { keepBuilding(): void; nextLevel: (() => void) | null; toMenu(): void },
): HTMLElement | null {
  // The last flight that completed the level, though the sky may have changed since.
  if (!state.completed) return null
  const { run, scene } = state.completed
  const star = (earned: boolean, label: string) =>
    h(
      'li',
      { class: earned ? 'met' : '' },
      h('span', {
        class: 'big-star',
        textContent: earned ? '★' : '☆',
        attrs: { 'aria-hidden': 'true' },
      }),
      h('span', { textContent: `${label}${earned ? '' : ' (not yet)'}` }),
    )
  return h(
    'div',
    { class: 'modal', attrs: { role: 'dialog', 'aria-label': 'Level complete' } },
    h(
      'div',
      { class: 'fact-card results' },
      h('h3', { textContent: `Level ${state.level.id} complete: ${state.level.title}` }),
      h('p', {
        class: 'subtitle',
        textContent: `${REGION_NAMES[state.level.region]} · ${state.level.region}`,
      }),
      h(
        'ul',
        { class: 'stars' },
        star(run.stars.works, 'It works'),
        star(run.stars.leastPrivilege, 'Least privilege'),
        star(
          run.stars.wellArchitected,
          `Well architected: ${state.level.stars.wellArchitected.text}`,
        ),
      ),
      run.findings.length > 0
        ? h(
            'ul',
            { class: 'findings' },
            ...run.findings.map((finding) => h('li', { textContent: finding.message })),
          )
        : null,
      // Why the well-architected star wasn't earned, where the game can tell (ADR 0034).
      ...(() => {
        const shortfalls = wellArchitectedShortfalls(state.level, scene, run)
        return shortfalls.length > 0
          ? [
              h('p', { class: 'note', textContent: 'For the well-architected star:' }),
              h(
                'ul',
                { class: 'findings' },
                ...shortfalls.map((reason) => h('li', { textContent: reason })),
              ),
            ]
          : []
      })(),
      ...(run.notes.length > 0
        ? [
            h('p', { class: 'note', textContent: TIDY_HEADING }),
            h(
              'ul',
              { class: 'findings tidy' },
              ...run.notes.map((note) => h('li', { textContent: note.message })),
            ),
          ]
        : []),
      h('h4', { class: 'learned', textContent: 'What you learned' }),
      h('p', { textContent: state.level.concept }),
      ...state.level.factCards.map((id) => {
        const card = FACT_CARDS[id]
        return card
          ? h(
              'details',
              null,
              h('summary', { textContent: card.title }),
              h('p', { textContent: card.body }),
            )
          : null
      }),
      h(
        'div',
        { class: 'button-row' },
        button('Keep building', actions.keepBuilding, 'results-keep', 'quiet'),
        button('Level select', actions.toMenu, 'results-menu', 'quiet'),
        actions.nextLevel
          ? button('Next level', actions.nextLevel, 'results-next', 'primary')
          : null,
      ),
    ),
  )
}
