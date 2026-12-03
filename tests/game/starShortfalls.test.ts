// Why Level 11's well-architected star was withheld, part by part (ADR 0034). Simon,
// 3 December 2026: every frame was where it belonged, one in the dead-letter queue and
// 479 in the thumbnails bucket, and the star was withheld with nothing to say why. The
// star also asks for an alarm on the dead-letter queue that rings and tells people.
//
// AWS behaviour behind the messages:
// - A CloudWatch alarm on ApproximateNumberOfMessagesVisible goes to ALARM when the
//   metric reaches its threshold, and its action publishes to an SNS topic:
//   https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/set-cloudwatch-alarms-for-metrics.html
//   https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html
// - A redrive policy's maxReceiveCount moves a message to the dead-letter queue:
//   https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import { wellArchitectedShortfalls } from '../../src/game/starShortfalls'
import { LEVELS, runLevel } from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.slug === 'rain-on-demand')!

/** The reference solution, changed; its run as the level ends; and what the star lacks. */
function withChange(change: (scene: Scene) => void) {
  const scene = structuredClone(level.referenceSolution)
  change(scene)
  const run = runLevel(level, scene)
  return { run, shortfalls: wellArchitectedShortfalls(level, scene, run) }
}
const alarm = (scene: Scene) => {
  const found = scene.resources.find((each) => each.id === 'dead-letter-alarm')
  if (found?.kind !== 'cloudwatch-alarm') throw new Error('no alarm')
  return found
}
const queue = (scene: Scene) => {
  const found = scene.resources.find((each) => each.id === 'thumbnail-queue')
  if (found?.kind !== 'sqs-queue' || !found.redrive) throw new Error('no redrive')
  return found.redrive
}

describe('what the well-architected star still needs', () => {
  it('says nothing when the star is earned', () => {
    const { run, shortfalls } = withChange(() => undefined)
    expect(run.stars.wellArchitected).toBe(true)
    expect(shortfalls).toEqual([])
  })

  it('says when the alarm watches the wrong queue', () => {
    const { run, shortfalls } = withChange((scene) => {
      alarm(scene).queueId = 'thumbnail-queue'
    })
    expect(run.stars.works).toBe(true)
    expect(run.stars.wellArchitected).toBe(false)
    expect(shortfalls).toEqual([
      'dead-letter-alarm watches thumbnail-queue, not thumbnail-dlq: on its card, set it to watch thumbnail-dlq.',
    ])
  })

  it('says when the alarm watches nothing', () => {
    const { shortfalls } = withChange((scene) => {
      alarm(scene).queueId = null
    })
    expect(shortfalls).toEqual([
      'dead-letter-alarm watches nothing, not thumbnail-dlq: on its card, set it to watch thumbnail-dlq.',
    ])
  })

  it('says when the alarm publishes to nobody, or to a topic no person reads', () => {
    expect(
      withChange((scene) => {
        alarm(scene).topicId = null
      }).shortfalls,
    ).toEqual([
      'dead-letter-alarm watches thumbnail-dlq but publishes to nobody: on its card, publish to night-shift-topic.',
    ])
    expect(
      withChange((scene) => {
        alarm(scene).topicId = 'uploads-topic'
      }).shortfalls,
    ).toEqual([
      'dead-letter-alarm publishes to uploads-topic, which no person reads: on its card, publish to night-shift-topic.',
    ])
  })

  it('says when the threshold is above what the dead-letter queue reached', () => {
    // One message is set aside all night; a threshold of 2 never rings.
    const { shortfalls } = withChange((scene) => {
      alarm(scene).threshold = 2
    })
    expect(shortfalls).toEqual([
      'dead-letter-alarm never rang: thumbnail-dlq held at most 1 message last night, below its threshold of 2. A threshold of 1 rings for the first.',
    ])
  })

  it('says when there is no alarm at all', () => {
    const { shortfalls } = withChange((scene) => {
      scene.resources = scene.resources.filter((each) => each.kind !== 'cloudwatch-alarm')
    })
    expect(shortfalls).toEqual([
      'No alarm watches thumbnail-dlq: drag one in, and set it to watch thumbnail-dlq.',
    ])
  })

  it('names the good frames set aside when maxReceiveCount is too low', () => {
    const { run, shortfalls } = withChange((scene) => {
      queue(scene).maxReceiveCount = 3
    })
    expect(run.stars.works).toBe(true)
    expect(shortfalls).toEqual([
      'thumbnail-dlq also holds scene 4, frames 241–245, which the failure only delayed: raise maxReceiveCount, so a good frame is still being tried when the function recovers.',
    ])
  })

  it('says nothing while the level itself isn’t done', () => {
    // Without a redrive policy frame 312 is never accounted for: no first star, so the
    // other two aren't judged yet, and the objectives say what's missing instead.
    const { run, shortfalls } = withChange((scene) => {
      const found = scene.resources.find((each) => each.id === 'thumbnail-queue')
      if (found?.kind === 'sqs-queue') delete found.redrive
    })
    expect(run.stars.works).toBe(false)
    expect(shortfalls).toEqual([])
  })
})
