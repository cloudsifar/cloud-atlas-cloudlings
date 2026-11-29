// runLevel: fly every kite in a level against a scene and score the result.
// Pure: the same level and scene always give the same LevelRun.

import {
  crowdTimeline,
  evaluateFlow,
  expandAutoScalingGroups,
  sharedFolderReachable,
  simulateCrowd,
  type CrowdRecord,
  evaluateObjectives,
  evaluatePredicate,
  scoreScene,
  type FileLedger,
  type Finding,
  type Flow,
  type FlowResult,
  type ObjectiveResult,
  type Scene,
} from '../engine'
import type { Kite, Level } from './schema'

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
  objectives: ObjectiveResult[]
  /** What stands between the player and the least-privilege star. */
  findings: Finding[]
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
  const kiteRuns = populationAt(level, narrationIndex).map((kite, index) => {
    const flow = kiteToFlow(kite, index)
    return { kite, flow, result: evaluateFlow(scene, flow, files) }
  })
  // The crowd steps through the level's timeline: its usual size, changed by its events.
  const crowd = level.crowd
    ? simulateCrowd(scene, level.crowd, crowdTimeline(level.crowd, level.events))
    : null
  const objectives = evaluateObjectives(scene, kiteRuns, level.objectives, crowd)
  // Least privilege is judged on the instances that exist, including a group's.
  const findings = scoreScene(expandAutoScalingGroups(scene), kiteRuns, level.lockedIds, {
    judgeOutbound: level.judgeOutboundRules === true,
  })

  // The second and third stars are only meaningful on a scene that works.
  const works = objectives.every((objective) => objective.met)
  const stars: Stars = {
    works,
    leastPrivilege: works && findings.length === 0,
    wellArchitected:
      works &&
      level.stars.wellArchitected.predicates.every((predicate) =>
        evaluatePredicate(scene, kiteRuns, predicate, crowd),
      ),
  }
  return {
    kiteRuns,
    crowd,
    objectives,
    findings,
    stars,
    starCount: Number(stars.works) + Number(stars.leastPrivilege) + Number(stars.wellArchitected),
  }
}
