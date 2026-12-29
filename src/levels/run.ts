// runLevel: fly every kite in a level against a scene and score the result.
// Pure: the same level and scene always give the same LevelRun.

import {
  advisorUsage,
  trustedAdvisor,
  type AdvisorCheck,
  type AdvisorUsage,
  crowdTimeline,
  evaluateFlow,
  type RouteOffers,
  expandAutoScalingGroups,
  sharedFolderReachable,
  simulateAudience,
  simulateCrowd,
  simulatePipeline,
  type AudienceRecord,
  type CrowdRecord,
  type NightSchedule,
  type PipelineRecord,
  evaluateObjectives,
  evaluatePredicate,
  scoreScene,
  tidyUpNotes,
  type FileLedger,
  type FrameRecord,
  type Finding,
  type Flow,
  type FlowResult,
  type ObjectiveResult,
  type Scene,
  type TidyNote,
} from '../engine'
import type { Kite, KiteTurn, Level, NarrationFigure } from './schema'

export type KiteRun = { kite: Kite; flow: Flow; result: FlowResult }

export type Stars = {
  /** ★ It works: every objective met. */
  works: boolean
  /** ★ Least privilege: nothing opens more than the level needs. */
  leastPrivilege: boolean
  /** ★ Well architected: the level's own criterion. */
  wellArchitected: boolean
}

export type LevelRun = {
  kiteRuns: KiteRun[]
  /** The crowd simulation, for levels that have a crowd; otherwise null. */
  crowd: CrowdRecord | null
  /** The night's pipeline, for levels that have one (Level 11); otherwise null. */
  pipeline: PipelineRecord | null
  /** The preview's viewers over the crowd's run, for levels that have them (Level 12). */
  audience: AudienceRecord | null
  /** What the flight measured: what each NAT Gateway carried, and each instance's CPU. */
  usage: AdvisorUsage
  /** Trusted Advisor's report on the flight, for levels that have it (Level 4); otherwise null. */
  advisor: AdvisorCheck[] | null
  objectives: ObjectiveResult[]
  /** What stands between the player and the least-privilege star. */
  findings: Finding[]
  /** Rules that only repeat another: worth tidying, but they cost no star (ADR 0041). */
  notes: TidyNote[]
  stars: Stars
  starCount: number
}

/** `sequence` is the kite's place in the run; the load balancer uses it to take turns. */
export function kiteToFlow(kite: Kite, sequence: number): Flow {
  return {
    id: kite.id,
    source: { kind: 'internet', ip: kite.ip },
    destination: { kind: 'resource', id: kite.destinationId },
    port: kite.port,
    payload: kite.payload,
    intent: kite.kind === 'hostile' ? 'hostile' : 'legitimate',
    action: kite.action,
    backendCall: kite.backendCall,
    rate: kite.rate,
    sequence,
    ...(kite.address === undefined ? {} : { address: kite.address }),
    ...(kite.object === undefined ? {} : { object: kite.object }),
    ...(kite.method === undefined ? {} : { method: kite.method }),
    ...(kite.file ? { file: kite.file } : {}),
    ...(kite.signedIn ? { signedIn: true } : {}),
    ...(kite.kind === 'operator' ? { shell: kite.via ? { jumpHostId: kite.via } : {} } : {}),
  }
}

/**
 * The Cloudlings as they stand when the narrator is at `narrationIndex`: a kite with
 * `moves` has moved once the narrator has reached that step. Past the last step, every
 * move has happened.
 */
export function populationAt(level: Level, narrationIndex: number): Kite[] {
  const reached = (atStep: string) => {
    const step = level.narration.findIndex((candidate) => candidate.id === atStep)
    return step >= 0 && narrationIndex >= step
  }
  return level.population
    .filter((kite) => kite.appearsAt === undefined || reached(kite.appearsAt))
    .map((kite) => {
      let now = kite
      if (kite.moves && reached(kite.moves.atStep)) {
        const { ip, groundPosition, says, label } = kite.moves
        now = {
          ...now,
          ip,
          ...(groundPosition === undefined ? {} : { groundPosition }),
          ...(says === undefined ? {} : { says }),
          ...(label === undefined ? {} : { label }),
        }
      }
      for (const turn of kite.then ?? []) {
        if (reached(turn.atStep)) now = takeTurn(now, turn)
      }
      if (kite.changes && reached(kite.changes.atStep)) {
        const { file, label, says, saysAfter, labelAfter } = kite.changes
        now = {
          ...now,
          ...(file === undefined ? {} : { file }),
          ...(label === undefined ? {} : { label }),
          ...(says === undefined ? {} : { says }),
          ...(saysAfter === undefined ? {} : { saysAfter }),
          ...(labelAfter === undefined ? {} : { labelAfter }),
        }
      }
      return now
    })
}

/** The kite after one of its turns: each field given replaces its own, null takes it away. */
function takeTurn(kite: Kite, turn: KiteTurn): Kite {
  const next: Record<string, unknown> = { ...kite }
  for (const [field, value] of Object.entries(turn)) {
    if (field === 'atStep' || value === undefined) continue
    if (value === null) delete next[field]
    else next[field] = value
  }
  return next as Kite
}

/**
 * Whether a named Cloudling stands in the crowd: a friendly one whose journey is the
 * crowd's, to its address or straight to its load balancer. Its uploads and bookings are
 * among the crowd's; any other named Cloudling (a red one) stands apart.
 */
export function inCrowd(kite: Kite, crowd: NonNullable<Level['crowd']>): boolean {
  if (kite.kind === 'hostile') return false
  return crowd.address
    ? kite.destinationId === crowd.address.zoneId && kite.address === crowd.address.name
    : kite.destinationId === crowd.loadBalancerId
}

/**
 * Whether flights play the crowd, its events and the audience when the narrator is at
 * `narrationIndex`: from the level's `crowdFrom` step on, or always when it has none.
 */
export function crowdInForce(level: Level, narrationIndex: number): boolean {
  if (level.crowdFrom === undefined) return true
  const step = level.narration.findIndex((candidate) => candidate.id === level.crowdFrom)
  return step >= 0 && narrationIndex >= step
}

/**
 * A kite's label in its trace. A trace is always of a flight that has landed, so the
 * label may say how it went (`labelAfter`, Level 10).
 */
export function landedLabel(kite: Kite, outcome: FlowResult['outcome']): string {
  if (!kite.labelAfter) return kite.label
  return gotThrough(outcome) ? kite.labelAfter.delivered : (kite.labelAfter.failed ?? kite.label)
}

/**
 * Whether a kite got where it was going: delivered, or, for a red kite, a breach. Its
 * words and label after the flight follow this (`saysAfter.delivered`, `labelAfter`).
 */
export function gotThrough(outcome: FlowResult['outcome']): boolean {
  return outcome === 'delivered' || outcome === 'breach'
}

/**
 * The files already saved when the narrator is at `narrationIndex` (Level 10). Once a
 * Cloudling has moved on to its next job (`changes`), its earlier jobs have happened: they
 * are flown once against the level's starting sky, and whatever they saved is where it
 * was saved. With no job changed yet, nothing has been saved.
 */
export function filesSavedBefore(level: Level, narrationIndex: number): FileLedger {
  const steps = level.population
    .map((kite) =>
      kite.changes
        ? level.narration.findIndex((candidate) => candidate.id === kite.changes?.atStep)
        : -1,
    )
    .filter((step) => step >= 0 && step <= narrationIndex)
  const files: FileLedger = new Map()
  if (steps.length === 0) return files
  const before = Math.min(...steps) - 1
  populationAt(level, before).forEach((kite, index) => {
    if (kite.file) evaluateFlow(level.initialScene, kiteToFlow(kite, index), files)
  })
  return files
}

/**
 * Before the flight, each server set to copy its disk into the file system it mounts does
 * so, if its NFS connection opens (Level 10). The copy is made afresh for every flight
 * from what is on the disks, so taking the setting away takes the copies away too.
 */
function copyDisksAcross(scene: Scene, files: FileLedger): void {
  for (const instance of scene.resources) {
    if (instance.kind !== 'ec2-instance' || !instance.copiesDiskToSharedFolder) continue
    const folder = instance.sharedFolderId
    const disk = scene.resources.find(
      (resource) => resource.kind === 'ebs-volume' && resource.instanceId === instance.id,
    )
    if (folder === undefined || !disk || !sharedFolderReachable(scene, instance)) continue
    const copied = new Set([...(files.get(folder) ?? []), ...(files.get(disk.id) ?? [])])
    files.set(folder, copied)
  }
}

/**
 * What the level lets the player build towards S3, so a route failure suggests only those:
 * the gateway endpoint if the route table card offers it, a NAT gateway if the tray does.
 */
function routeOffers(level: Level): RouteOffers {
  return {
    s3GatewayEndpoint: (level.gatewayEndpoints ?? []).includes('s3'),
    natGateway: level.palette.some((item) => item.resource.kind === 'nat-gateway'),
  }
}

/**
 * `narrationIndex` says where the narrator is, which decides where any moving Cloudling
 * stands (`populationAt`). Leave it out for the level as it ends: every move made.
 */
export function runLevel(
  level: Level,
  scene: Scene,
  narrationIndex = level.narration.length,
): LevelRun {
  // One ledger for the whole run, so a kite can fetch what an earlier kite saved. It starts
  // with what the Cloudlings' earlier jobs saved, and the copies the servers make.
  const files = filesSavedBefore(level, narrationIndex)
  copyDisksAcross(scene, files)
  const population = populationAt(level, narrationIndex)
  const playsCrowd = crowdInForce(level, narrationIndex)
  // A kite with a minute flies then, through the sky as the crowd's run has left it
  // (Level 6's Felix, just after the storm; ADR 0046). The rest fly through the sky as
  // built, before anything happens.
  const timed = (kite: Kite) =>
    level.crowd !== undefined && playsCrowd && kite.atMinute !== undefined
  const staticRuns = population.map((kite, index) => {
    const flow = kiteToFlow(kite, index)
    return timed(kite)
      ? null
      : { kite, flow, result: evaluateFlow(scene, flow, files, routeOffers(level)) }
  })
  const flights = population.flatMap((kite, index) =>
    timed(kite)
      ? [
          {
            index,
            tick: kite.atMinute ?? 0,
            fly: (live: Scene) =>
              evaluateFlow(live, kiteToFlow(kite, index), files, routeOffers(level)),
          },
        ]
      : [],
  )
  // The crowd steps through the level's timeline: its usual size, changed by its events.
  const crowd =
    level.crowd && playsCrowd
      ? simulateCrowd(scene, level.crowd, crowdTimeline(level.crowd, level.events), flights)
      : null
  const kiteRuns = population.map((kite, index) => {
    const known = staticRuns[index]
    if (known) return known
    const flow = kiteToFlow(kite, index)
    // A minute the run never reached: the sky as built, as for any other kite.
    const flown = crowd?.flights?.[flights.findIndex((flight) => flight.index === index)]
    return { kite, flow, result: flown ?? evaluateFlow(scene, flow, files, routeOffers(level)) }
  })
  const pipeline = runPipeline(level, scene, narrationIndex, files)
  // The viewers watch over the same minutes as the crowd (or one minute, with no crowd).
  const audience =
    level.audience && playsCrowd
      ? simulateAudience(level.audience, level.crowd?.ticks ?? 1, (flow) =>
          evaluateFlow(scene, flow, files, routeOffers(level)),
        )
      : null
  const usage = advisorUsage(scene, kiteRuns, crowd)
  const advisor = level.trustedAdvisor ? trustedAdvisor(scene, usage) : null
  const objectives = evaluateObjectives(scene, kiteRuns, level.objectives, crowd, pipeline)
  // Least privilege is judged on the instances that exist, including a group's.
  const findings = scoreScene(expandAutoScalingGroups(scene), kiteRuns, level.lockedIds, {
    judgeOutbound: level.judgeOutboundRules === true,
    pipelineMatches: pipeline?.matches ?? [],
  })
  const notes = tidyUpNotes(scene, level.lockedIds, findings)

  // The second and third stars are only meaningful on a scene that works.
  const works = objectives.every((objective) => objective.met)
  const stars: Stars = {
    works,
    leastPrivilege: works && findings.length === 0,
    wellArchitected:
      works &&
      level.stars.wellArchitected.predicates.every((predicate) =>
        evaluatePredicate(scene, kiteRuns, predicate, crowd, pipeline),
      ),
  }
  return {
    kiteRuns,
    crowd,
    pipeline,
    audience,
    usage,
    advisor,
    objectives,
    findings,
    notes,
    stars,
    starCount: Number(stars.works) + Number(stars.leastPrivilege) + Number(stars.wellArchitected),
  }
}

/**
 * The figures a narrator step may quote from a flight (`NARRATION_FIGURES`), as the
 * words read: thousands with commas, terabytes to one decimal place.
 */
export function narrationFigures(run: LevelRun): Record<NarrationFigure, string> {
  const ticks = run.crowd?.ticks ?? []
  const failedAt = ticks.findIndex((tick) => tick.appDown)
  const beforeFailure = failedAt < 0 ? ticks : ticks.slice(0, failedAt)
  const sold = beforeFailure.reduce((sum, tick) => sum + tick.delivered, 0)
  const backSoon = ticks.reduce((sum, tick) => sum + tick.backSoon, 0)
  const audience = run.audience
  const served = audience?.results.filter((each) => each.result.outcome === 'delivered').length ?? 0
  const count = (value: number) => value.toLocaleString('en-GB')
  const frames = run.pipeline?.frames ?? []
  const having = (what: (frame: FrameRecord) => Record<string, number>) =>
    frames.filter((frame) => Object.keys(what(frame)).length > 0)
  const setAside = having((frame) => frame.deadLetteredAt)
  return {
    'frames-logged': count(having((frame) => frame.recordedAt).length),
    'thumbnails-saved': count(having((frame) => frame.storedAt).length),
    'frames-set-aside':
      setAside.length === 1
        ? (setAside[0]!.label.split(', ').at(-1) ?? '1 frame')
        : `${count(setAside.length)} frames`,
    'seats-sold': count(sold),
    'back-soon-visitors': count(backSoon),
    'preview-views': count(audience?.delivered ?? 0),
    'edge-terabytes': (audience?.terabytes ?? 0).toFixed(1),
    'requests-per-file': count(
      served > 0 ? Math.round((audience?.originRequests ?? 0) / served) : 0,
    ),
  }
}

/** Narration text with its figures (`{seats-sold}`) filled in from a flight. */
export function withFigures(
  text: string,
  figures: Partial<Record<NarrationFigure, string>>,
): string {
  return text.replace(
    /\{([a-z-]+)\}/g,
    (whole, name: string) => figures[name as NarrationFigure] ?? whole,
  )
}

/** The night in force when the narrator is at `narrationIndex` (Level 11). */
export function nightAt(level: Level, narrationIndex: number): NightSchedule | undefined {
  if (!level.pipeline) return undefined
  let night: NightSchedule | undefined
  for (const candidate of level.pipeline.nights) {
    const step = level.narration.findIndex((each) => each.id === candidate.fromStep)
    if (step >= 0 && narrationIndex >= step) night = candidate
  }
  return night
}

/**
 * Plays the night through the pipeline. Each frame is one upload by the approving
 * Cloudling, taking its own turn at the load balancer, so a server that can't reach the
 * bucket loses the frames sent to it.
 */
function runPipeline(
  level: Level,
  scene: Scene,
  narrationIndex: number,
  files: FileLedger,
): PipelineRecord | null {
  const night = nightAt(level, narrationIndex)
  const source = level.population.find((kite) => kite.id === level.pipeline?.sourceKiteId)
  const bucketId = source?.backendCall?.destinationId
  if (!night || !source || !bucketId) return null
  const count = night.uploads.reduce((sum, batch) => sum + batch.count, 0)
  const uploads = Array.from({ length: count }, (_, index) =>
    evaluateFlow(scene, kiteToFlow(source, index), files, routeOffers(level)),
  )
  return simulatePipeline(scene, bucketId, night, uploads)
}
