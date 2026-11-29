// runLevel: fly every kite in a level against a scene and score the result.
// Pure: the same level and scene always give the same LevelRun.

import {
  crowdTimeline,
  evaluateFlow,
  expandAutoScalingGroups,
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
    ...(kite.kind === 'operator' ? { shell: kite.via ? { jumpHostId: kite.via } : {} } : {}),
  }
}

/**
 * The Cloudlings as they stand when the narrator is at `narrationIndex`: a kite with
 * `moves` has moved once the narrator has reached that step. Past the last step, every
 * move has happened.
 */
export function populationAt(level: Level, narrationIndex: number): Kite[] {
  return level.population.map((kite) => {
    if (!kite.moves) return kite
    const step = level.narration.findIndex((candidate) => candidate.id === kite.moves?.atStep)
    if (step < 0 || narrationIndex < step) return kite
    const { ip, groundPosition, says, label } = kite.moves
    return {
      ...kite,
      ip,
      ...(groundPosition === undefined ? {} : { groundPosition }),
      ...(says === undefined ? {} : { says }),
      ...(label === undefined ? {} : { label }),
    }
  })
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
  // One ledger for the whole run, so a kite can fetch what an earlier kite saved.
  const files: FileLedger = new Map()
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
  const findings = scoreScene(expandAutoScalingGroups(scene), kiteRuns, level.lockedIds)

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
