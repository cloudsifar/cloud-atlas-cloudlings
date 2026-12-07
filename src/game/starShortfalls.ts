import {
  clockAt,
  costOfScene,
  evaluatePredicate,
  findResourceOfKind,
  fleetCostOfRun,
  resourcesOfKind,
  type CrowdRecord,
  type PipelineRecord,
  type Predicate,
  type Scene,
} from '../engine'
import type { Level, LevelRun } from '../levels'
import { frameLabels } from './frameLabels'

/**
 * Why the well-architected star wasn't earned, part by part, where the game can tell
 * (ADR 0034). The results screen and the objectives panel show these under the star, as
 * they show the least-privilege findings. Simon, 3 December 2026: Level 11's star was
 * withheld with every frame where it belonged, and nothing said that the alarm was what
 * was missing.
 *
 * A part the game can't explain yet adds nothing; the star's own text still says what it
 * asks for.
 */
export function wellArchitectedShortfalls(level: Level, scene: Scene, run: LevelRun): string[] {
  if (!run.stars.works || run.stars.wellArchitected) return []
  return level.stars.wellArchitected.predicates.flatMap((predicate) =>
    evaluatePredicate(scene, run.kiteRuns, predicate, run.crowd, run.pipeline)
      ? []
      : explain(scene, predicate, run.pipeline, run.crowd),
  )
}

function explain(
  scene: Scene,
  predicate: Predicate,
  pipeline: PipelineRecord | null,
  crowd: CrowdRecord | null = null,
): string[] {
  const nameOf = (id: string) => scene.resources.find((each) => each.id === id)?.name ?? id
  switch (predicate.kind) {
    case 'pipeline-dead-lettered': {
      const dlq = nameOf(predicate.queueId)
      if (!findResourceOfKind(scene, 'sqs-queue', predicate.queueId))
        return [`There is no ${dlq} yet: drag it in, and redrive the queue to it.`]
      const uploaded = pipeline?.frames.filter((frame) => frame.uploaded) ?? []
      const missing = uploaded.filter(
        (frame) => frame.corrupt && frame.deadLetteredAt[predicate.queueId] === undefined,
      )
      const extra = uploaded.filter(
        (frame) => !frame.corrupt && frame.deadLetteredAt[predicate.queueId] !== undefined,
      )
      return [
        ...(missing.length > 0
          ? [
              `${frameLabels(missing)} can never be processed, but never reached ${dlq}: give its queue a redrive policy to ${dlq}.`,
            ]
          : []),
        ...(extra.length > 0
          ? [
              `${dlq} also holds ${frameLabels(extra)}, which the failure only delayed: raise maxReceiveCount, so a good frame is still being tried when the function recovers.`,
            ]
          : []),
      ]
    }
    case 'alarm-warned-of-dead-letters': {
      const dlq = nameOf(predicate.queueId)
      const alarms = resourcesOfKind(scene, 'cloudwatch-alarm')
      const readTopics = resourcesOfKind(scene, 'sns-topic')
        .filter((topic) => (topic.subscribedPeople ?? []).length > 0)
        .map((topic) => topic.name)
      const aTopicPeopleRead =
        readTopics.length > 0 ? readTopics.join(' or ') : 'a topic that people subscribe to'
      if (alarms.length === 0)
        return [`No alarm watches ${dlq}: drag one in, and set it to watch ${dlq}.`]
      const watching = alarms.filter((alarm) => alarm.queueId === predicate.queueId)
      if (watching.length === 0)
        return alarms.map(
          (alarm) =>
            `${alarm.name} watches ${alarm.queueId === null ? 'nothing' : nameOf(alarm.queueId)}, not ${dlq}: on its card, set it to watch ${dlq}.`,
        )
      return watching.flatMap((alarm) => {
        if (alarm.topicId === null)
          return [
            `${alarm.name} watches ${dlq} but publishes to nobody: on its card, publish to ${aTopicPeopleRead}.`,
          ]
        const topic = findResourceOfKind(scene, 'sns-topic', alarm.topicId)
        if (!topic || (topic.subscribedPeople ?? []).length === 0)
          return [
            `${alarm.name} publishes to ${nameOf(alarm.topicId)}, which no person reads: on its card, publish to ${aTopicPeopleRead}.`,
          ]
        const deepest = Math.max(
          0,
          ...(pipeline?.ticks ?? []).map((tick) => tick.depths[predicate.queueId] ?? 0),
        )
        if (!(pipeline?.ticks ?? []).some((tick) => tick.rang.includes(alarm.id)))
          return [
            deepest === 0
              ? `${alarm.name} never rang: nothing reached ${dlq} last night.`
              : `${alarm.name} never rang: ${dlq} held at most ${deepest} ${deepest === 1 ? 'message' : 'messages'} last night, below its threshold of ${alarm.threshold}. A threshold of 1 rings for the first.`,
          ]
        return []
      })
    }
    // Level 4: the hourly bill, and where it goes.
    case 'cost-at-most': {
      const cost = costOfScene(scene)
      const dearest = cost.lines
        .slice(0, 3)
        .map((line) => `${line.name} (${line.coins})`)
        .join(', ')
      return [
        `The sky costs ${cost.total} coins an hour, over the budget of ${predicate.coins}. The dearest: ${dearest}.`,
      ]
    }
    // Level 12's night: the fleet's bill, and selling through the Spot reclaim.
    case 'crowd-fleet-cost-at-most': {
      if (!crowd) return []
      const cost = fleetCostOfRun(scene, crowd)
      const spot = resourcesOfKind(scene, 'auto-scaling-group').some(
        (group) => group.purchase?.spotAboveBase === true,
      )
      return [
        `The night's instances cost ${cost.coins} coins (${cost.onDemandHours} On-Demand instance-hours, ${cost.spotHours} Spot), over the budget of ${predicate.coins}.${spot ? ' Buy fewer On-Demand Instances: a smaller base, Spot above it.' : ' On the fleet’s card, keep an On-Demand base for the steady load and buy Spot above it for the rush: about a third of the price.'}`,
      ]
    }
    case 'crowd-sold-through-spot-reclaim': {
      if (!crowd) return []
      const reclaim = crowd.ticks.filter((tick) => tick.spotUnavailable)
      const first = reclaim[0]
      if (!first) return []
      const idle = reclaim.filter((tick) => tick.delivered === 0).length
      return [
        `When AWS took back the Spot Instances at ${crowd.startsAt ? clockAt(crowd.startsAt, first.tick) : `minute ${first.tick}`}, no seats sold for ${idle} minute${idle === 1 ? '' : 's'}: every instance was Spot. Keep an On-Demand base, which AWS never takes back.`,
      ]
    }
    default:
      return []
  }
}
