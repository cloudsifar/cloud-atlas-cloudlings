// Level 11, Rain on Demand (ADR 0027, rebuilt in ADR 0030): played through the way a
// player plays it, with the game's own edits and flights, step by step. Kaito approves the
// animators' frames; the studio app uploads each to the frames bucket. Each needs a
// thumbnail in the second bucket and a row in the producer's frame log. Tonight, 480
// frames from 22:00 to 6:00, the thumbnail function breaks for 15 minutes at 2:00, and
// frame 312 can never be processed (ADR 0033).
//
// AWS behaviour behind the steps (tests/engine/pipeline.test.ts and deadLetters.test.ts
// have the rules):
// - From a private subnet, an instance reaches S3 through a gateway endpoint on its route
//   table, with a role that allows the action:
//   https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
// - S3 sends each new object's event to one destination; overlapping notifications for
//   the same event are refused, so a fan-out needs SNS, one SQS queue per job:
//   https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-filtering.html
//   https://docs.aws.amazon.com/sns/latest/dg/sns-sqs-as-subscriber.html
// - Invoked directly, a failed event is retried twice and then discarded; a queue keeps
//   it: https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html
// - A thumbnail function saves to a second bucket:
//   https://docs.aws.amazon.com/lambda/latest/dg/with-s3-tutorial.html
// - A redrive policy moves a message to a dead-letter queue after maxReceiveCount
//   receives; AWS recommends at least 5 for a queue Lambda reads:
//   https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html
//   https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html
// - A CloudWatch alarm on a queue's depth can notify an SNS topic:
//   https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html

import { describe, expect, it } from 'vitest'
import { clockAt, type Scene } from '../../src/engine'
import {
  addRoleStatement,
  addSecurityGroupRule,
  connect,
  placeFromPalette,
  removeResource,
  setAlarm,
  setBucketNotification,
  setFunctionOutputBucket,
  setInstanceRole,
  setQueueRedrive,
  setRoute,
  setSubscribed,
} from '../../src/game/edits'
import {
  hasRegionColumn,
  layoutScene,
  REGION_COLUMN,
  SKY,
  spriteIdFor,
  vpcRectFor,
  type Rect,
} from '../../src/game/layout'
import { createStore, narrationTextFor, type Store } from '../../src/game/store'
import {
  FACT_CARDS,
  LEVELS,
  narrationFigures,
  nightAt,
  runLevel,
  withFigures,
} from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.slug === 'rain-on-demand')
if (!level) throw new Error('Level 11 is missing')
const level10 = LEVELS.find((candidate) => candidate.slug === 'shared-ground')
if (!level10) throw new Error('Level 10 is missing')

const entry = (id: string) => {
  const found = level.palette.find((candidate) => candidate.resource.id === id)
  if (!found) throw new Error(`no "${id}" in the tray`)
  return found
}
const stepId = (store: Store) => level.narration[store.getState().narrationIndex]?.id
const stepIndex = (id: string) => level.narration.findIndex((step) => step.id === id)
const fly = (store: Store) => {
  const run = store.startRun()
  store.finishRun()
  return run
}
/** Reads the narrator's reading steps, which move on with "Next". */
const read = (store: Store, ...ids: string[]) => {
  for (const id of ids) {
    expect(stepId(store)).toBe(id)
    store.acknowledgeNarration()
  }
}
type Run = ReturnType<Store['startRun']>
const frames = (run: Run) => run.pipeline?.frames ?? []
const thumbnails = (run: Run) =>
  frames(run).filter((frame) => frame.storedAt['thumbnails-bucket'] !== undefined).length
const logged = (run: Run) =>
  frames(run).filter((frame) => frame.recordedAt['frame-log-table'] !== undefined).length
const setAside = (run: Run) =>
  frames(run)
    .filter((frame) => frame.deadLetteredAt['thumbnail-dlq'] !== undefined)
    .map((frame) => frame.label.replace('scene 4, ', ''))
const kaitoStop = (run: Run) =>
  run.kiteRuns
    .find((each) => each.kite.id === 'kaito')
    ?.result.trace.find((step) => step.result === 'fail')
const met = (run: Run) =>
  run.objectives.filter((objective) => objective.met).map((objective) => objective.id)

describe('Level 11 played through', () => {
  it('starts from Level 10’s solved studio, a week on, with the frame log already built', () => {
    const solved = level10.referenceSolution
    const start = level.initialScene
    expect(start.securityGroups).toEqual(solved.securityGroups)
    expect(start.subnets).toEqual(solved.subnets)
    expect(start.resources.some((resource) => resource.kind === 'ebs-volume')).toBe(false)
    for (const id of ['alb', 'asset-a', 'asset-b', 'studio-files', 'studio-artists'])
      expect(start.resources.some((resource) => resource.id === id)).toBe(true)
    // The producer's frame log: built by the studio's ops team, and locked.
    for (const id of [
      'frame-log-queue',
      'frame-log-function',
      'frame-log-table',
      'frame-log-role',
    ]) {
      expect(
        start.resources.some((resource) => resource.id === id),
        id,
      ).toBe(true)
      expect(level.lockedIds, id).toContain(id)
    }
    const logFunction = start.resources.find((resource) => resource.id === 'frame-log-function')
    expect(logFunction?.kind === 'lambda-function' && logFunction.readsObject).toBe(false)
  })

  it('reads the story, builds the upload path, the thumbnails, the fan-out and the dead-letter queue', () => {
    const store = createStore(level)
    const edit = (change: (scene: Scene) => Scene) => store.applyEdit(change)
    const wire = (from: string, to: string) => {
      const result = connect(store.getState().scene, from, to)
      expect(result.ok, `${from} → ${to}`).toBe(true)
      if (result.ok) edit(() => result.scene)
    }

    // The story first: three steps of reading, each moved on with Next.
    read(store, 'welcome', 'two-jobs', 'unattended')
    expect(stepId(store)).toBe('first-flight')
    let run = fly(store)
    expect(run.kiteRuns.map((each) => [each.kite.id, each.result.outcome])).toEqual([
      ['green-1', 'delivered'],
      ['green-3', 'delivered'],
      ['kaito', 'blocked'],
    ])
    expect(kaitoStop(run)?.check).toBe('security-group')
    expect(stepId(store)).toBe('upload')
    // Nothing flown in this step yet: its own words, saying what to build.
    expect(narrationTextFor(store.getState())).toBe(level.narration[stepIndex('upload')]?.text)

    // The path to S3: a rule out, a route, a role. Each fix moves the stop on.
    expect(kaitoStop(run)?.explanation).toContain('A role decides whether Amazon S3 accepts')
    edit((scene) =>
      addSecurityGroupRule(scene, 'sg-app', 'outbound', {
        ports: 'https',
        peer: { kind: 'prefix-list', service: 's3' },
      }),
    )
    run = fly(store)
    expect(kaitoStop(run)?.check).toBe('route')
    // A flight in this step that fell short: the narrator says where to look.
    expect(narrationTextFor(store.getState())).toBe(level.narration[stepIndex('upload')]?.notYet)
    expect(kaitoStop(run)?.explanation).toContain('Add the S3 gateway endpoint to this route table')
    expect(kaitoStop(run)?.explanation).not.toContain('NAT')
    edit((scene) =>
      setRoute(scene, 'rt-private', {
        destination: 's3',
        target: { kind: 'gateway-endpoint', service: 's3' },
      }),
    )
    run = fly(store)
    expect(kaitoStop(run)?.check).toBe('iam')
    edit((scene) => placeFromPalette(scene, entry('ec2-app-role')))
    edit((scene) =>
      addRoleStatement(scene, 'ec2-app-role', {
        effect: 'allow',
        actions: ['s3:Write'],
        resource: 'animation-frames-bucket',
      }),
    )
    // The role on one server only: the frames the load balancer sends to the other fail.
    edit((scene) => setInstanceRole(scene, 'asset-a', 'ec2-app-role'))
    run = fly(store)
    expect(frames(run).map((frame) => frame.uploaded)).toEqual([true, true, false, false])
    wire('ec2-app-role', 'asset-b')
    run = fly(store)
    expect(frames(run).every((frame) => frame.uploaded)).toBe(true)
    expect(frames(run)[0]?.trace[0]?.explanation).toContain('nothing hears about it')
    expect(narrationTextFor(store.getState())).toBe(level.narration[stepIndex('s3-events')]?.text)

    // S3 events, Lambda, retries, queues, why a second bucket, and the chain end to end.
    read(store, 's3-events', 'lambda', 'retries', 'queues', 'second-bucket', 'thumbnail-chain')
    expect(stepId(store)).toBe('thumbnail-place')

    // The thumbnails, one link at a time (Simon, 3 December 2026): each build step moves
    // on by itself when its link is in.
    for (const id of ['thumbnails-bucket', 'thumbnail-queue', 'thumbnail-function'])
      edit((scene) => placeFromPalette(scene, entry(id)))
    expect(stepId(store)).toBe('thumbnail-event')
    // The bucket tells the queue: thumbnail-queue, not the frame log's.
    wire('animation-frames-bucket', 'thumbnail-queue')
    expect(stepId(store)).toBe('thumbnail-poll')
    // The function polls the queue; it still has nowhere to save.
    wire('thumbnail-queue', 'thumbnail-function')
    expect(stepId(store)).toBe('thumbnail-poll')
    edit((scene) => placeFromPalette(scene, entry('thumbnail-role')))
    wire('thumbnail-role', 'thumbnail-function')
    edit((scene) =>
      addRoleStatement(scene, 'thumbnail-role', {
        effect: 'allow',
        actions: ['sqs:Receive'],
        resource: 'thumbnail-queue',
      }),
    )
    edit((scene) =>
      addRoleStatement(scene, 'thumbnail-role', {
        effect: 'allow',
        actions: ['s3:Read'],
        resource: 'animation-frames-bucket',
      }),
    )
    run = fly(store)
    // Nowhere to save: the explanation says a file goes in a bucket, a record in a table,
    // rather than reading as if either would do.
    expect(
      frames(run)[0]?.trace.find((step) => step.ruleRef === 'nowhere to save')?.explanation,
    ).toContain('saves a file, such as a thumbnail, to an S3 bucket')
    // Saving into the frames bucket would trigger the function on its own output.
    wire('thumbnail-function', 'animation-frames-bucket')
    expect(stepId(store)).toBe('thumbnail-poll')
    run = fly(store)
    expect(thumbnails(run)).toBe(0)
    expect(frames(run)[0]?.trace.find((step) => step.ruleRef === 'recursive loop')).toBeDefined()
    // To the second bucket: but the role may not write there yet.
    wire('thumbnail-function', 'thumbnails-bucket')
    expect(stepId(store)).toBe('thumbnail-role')
    run = fly(store)
    expect(stepId(store)).toBe('thumbnail-role')
    expect(thumbnails(run)).toBe(0)
    expect(frames(run)[0]?.trace.find((step) => step.result === 'fail')?.explanation).toContain(
      'add s3:Write on "thumbnails-bucket" to the role',
    )
    edit((scene) =>
      addRoleStatement(scene, 'thumbnail-role', {
        effect: 'allow',
        actions: ['s3:Write'],
        resource: 'thumbnails-bucket',
      }),
    )
    expect(stepId(store)).toBe('thumbnails')
    run = fly(store)
    expect(thumbnails(run)).toBe(4)
    expect(logged(run)).toBe(0)

    // The frame log needs the same events: the bucket can't send them twice.
    read(store, 'frame-log', 'fan-out')
    expect(stepId(store)).toBe('fan-out-build')
    edit((scene) => placeFromPalette(scene, entry('uploads-topic')))
    const second = connect(store.getState().scene, 'animation-frames-bucket', 'uploads-topic')
    expect(second.ok).toBe(false)
    expect(second.ok ? '' : second.reason).toContain('let it fan out')
    edit((scene) => setBucketNotification(scene, 'animation-frames-bucket', 'uploads-topic'))
    // For a moment the thumbnail queue hears nothing, but the narrator stays at the
    // fan-out: it never goes back past a step the player read or flew (ADR 0032).
    expect(stepId(store)).toBe('fan-out-build')
    wire('uploads-topic', 'thumbnail-queue')
    wire('uploads-topic', 'frame-log-queue')
    run = fly(store)
    expect(thumbnails(run)).toBe(4)
    expect(logged(run)).toBe(4)

    // The night: the outage, and frame 312.
    read(store, 'night')
    expect(stepId(store)).toBe('night-flight')
    expect(store.getState().lastRunIsCurrent).toBe(false)
    run = fly(store)
    expect(frames(run)).toHaveLength(480)
    // The queue rode out the outage: nothing lost, every frame but 312 has its thumbnail.
    expect(thumbnails(run)).toBe(479)
    expect(logged(run)).toBe(480)
    expect(frames(run).some((frame) => frame.lost)).toBe(false)
    // Frame 312 goes round all night, and is still in the queue in the morning.
    const stuck = frames(run)[311]
    expect(stuck?.corrupt).toBe(true)
    expect(stuck?.waitingIn).toContain('thumbnail-queue')
    expect(met(run)).not.toContain('accounted')
    expect(run.stars.works).toBe(false)
    expect(stepId(store)).toBe('stuck')

    // The dead-letter queue, and the count that is the lesson.
    read(store, 'stuck', 'dead-letters', 'max-receives')
    expect(stepId(store)).toBe('dead-letter-build')
    edit((scene) => placeFromPalette(scene, entry('thumbnail-dlq')))
    // A drag from queue to queue asks for the count on the card, rather than guessing one.
    const dragged = connect(store.getState().scene, 'thumbnail-queue', 'thumbnail-dlq')
    expect(dragged.ok ? '' : dragged.reason).toContain('choose its redrive policy')
    // Too low: frames the outage only delayed are set aside with frame 312. The queue hides
    // a failed message for 5 minutes, so the first five frames of the 15-minute outage are
    // received 3 times before the function recovers.
    edit((scene) =>
      setQueueRedrive(scene, 'thumbnail-queue', {
        deadLetterQueueId: 'thumbnail-dlq',
        maxReceiveCount: 3,
      }),
    )
    run = fly(store)
    expect(setAside(run)).toEqual([
      'frame 241',
      'frame 242',
      'frame 243',
      'frame 244',
      'frame 245',
      'frame 312',
    ])
    // Every frame is accounted for, so the level is done; the star wants better.
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: false })
    expect(stepId(store)).toBe('morning')
    // AWS's recommended minimum: only frame 312 is set aside.
    edit((scene) =>
      setQueueRedrive(scene, 'thumbnail-queue', {
        deadLetterQueueId: 'thumbnail-dlq',
        maxReceiveCount: 5,
      }),
    )
    run = fly(store)
    expect(setAside(run)).toEqual(['frame 312'])
    expect(thumbnails(run)).toBe(479)
    expect(run.stars.wellArchitected).toBe(false)
    // And the night shift should hear about it.
    edit((scene) => placeFromPalette(scene, entry('dead-letter-alarm')))
    wire('dead-letter-alarm', 'thumbnail-dlq')
    wire('dead-letter-alarm', 'night-shift-topic')
    run = fly(store)
    expect(run.pipeline?.ticks.filter((tick) => tick.rang.length > 0)).toHaveLength(1)
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: true })
  })

  it('reaches the reference solution’s three stars, and judges the thumbnail role', () => {
    const run = runLevel(level, level.referenceSolution)
    expect(run.starCount).toBe(3)
    const wider = structuredClone(level.referenceSolution)
    const role = wider.resources.find((resource) => resource.id === 'thumbnail-role')
    if (role?.kind === 'iam-role')
      role.statements.push({
        effect: 'allow',
        actions: ['s3:Write'],
        resource: 'animation-frames-bucket',
      })
    expect(runLevel(level, wider).findings.map((finding) => finding.message)).toEqual([
      'Role "thumbnail-role" allows s3:Write on "animation-frames-bucket", which the application never uses.',
    ])
  })

  it('earns the star at 5 or 10 receives, not at 1 or 3', () => {
    const at = (maxReceiveCount: number) =>
      runLevel(
        level,
        setQueueRedrive(level.referenceSolution, 'thumbnail-queue', {
          deadLetterQueueId: 'thumbnail-dlq',
          maxReceiveCount,
        }),
      )
    for (const count of [1, 3]) {
      expect(at(count).stars.works, `${count}`).toBe(true)
      expect(at(count).stars.wellArchitected, `${count}`).toBe(false)
    }
    for (const count of [5, 10]) expect(at(count).stars.wellArchitected, `${count}`).toBe(true)
  })

  it('can’t be finished on the evening: only the night shows nothing is lost while the function is down', () => {
    const evening = runLevel(level, level.referenceSolution, stepIndex('fan-out-build'))
    expect(evening.pipeline?.frames).toHaveLength(4)
    expect(met(evening)).not.toContain('none-lost')
    expect(evening.stars.works).toBe(false)
    const night = runLevel(level, level.referenceSolution, stepIndex('night'))
    expect(night.pipeline?.frames).toHaveLength(480)
    expect(night.stars.works).toBe(true)
  })

  it('needs the dead-letter queue to account for every frame', () => {
    const scene = setQueueRedrive(level.referenceSolution, 'thumbnail-queue', null)
    const run = runLevel(level, scene)
    expect(met(run)).not.toContain('accounted')
    expect(met(run)).toContain('none-lost')
    expect(run.stars.works).toBe(false)
  })

  it('loses frames when the function takes its events straight from the topic', () => {
    // Without the queue, Lambda's two retries (a minute, then two) don't outlast the
    // 15-minute outage: every frame that arrived from 2:00 to 2:11 is gone.
    const direct = structuredClone(level.referenceSolution)
    const topic = direct.resources.find((resource) => resource.id === 'uploads-topic')
    if (topic?.kind === 'sns-topic')
      topic.subscriptionIds = ['frame-log-queue', 'thumbnail-function']
    const fn = direct.resources.find((resource) => resource.id === 'thumbnail-function')
    if (fn?.kind === 'lambda-function') delete fn.triggerQueueId
    const run = runLevel(level, direct)
    const lostFrames = run.pipeline?.frames.filter((frame) => frame.lost) ?? []
    // Twelve from the outage, and frame 312, which no retry can help.
    expect(lostFrames.map((frame) => frame.label)).toEqual([
      ...Array.from({ length: 12 }, (_, index) => `scene 4, frame ${241 + index}`),
      'scene 4, frame 312',
    ])
    expect(lostFrames[0]?.trace.some((step) => step.ruleRef === 'discarded after 2 retries')).toBe(
      true,
    )
    expect(met(run)).not.toContain('none-lost')
  })

  it('loses no frame when the function is subscribed directly as well as through its queue', () => {
    const scene = setSubscribed(
      level.referenceSolution,
      'uploads-topic',
      'thumbnail-function',
      true,
    )
    const run = runLevel(level, scene)
    expect(run.pipeline?.frames.some((frame) => frame.lostBy.length > 0)).toBe(true)
    expect(run.pipeline?.frames.every((frame) => !frame.lost)).toBe(true)
    expect(run.objectives.every((objective) => objective.met)).toBe(true)
  })

  it('tells frame 312’s story: the broken file, the dead-letter queue, the redrive', () => {
    const run = runLevel(level, level.referenceSolution)
    const story = run.pipeline?.frames[311]?.trace ?? []
    const refs = story.map((step) => step.ruleRef ?? '')
    // It reaches the bucket at 03:11, and fails every 5 minutes until its fifth receive.
    expect(refs).toContain("can't process the object (03:11)")
    const moved = story.find((step) => step.ruleRef?.startsWith('moved to the dead-letter queue'))
    expect(moved?.ruleRef).toBe('moved to the dead-letter queue (03:31)')
    expect(moved?.explanation).toContain('Received 5 times without being processed')
    expect(moved?.explanation).toContain('(maxReceiveCount 5)')
    expect(
      story.find((step) => step.ruleRef === 'kept in the dead-letter queue')?.explanation,
    ).toBe(
      'The message waits in the dead-letter queue "thumbnail-dlq" for the producer, each morning. Fix what made it fail, then redrive it to its source queue, and it is processed again.',
    )
  })

  it('tells a frame caught by the outage when it comes back, by the clock', () => {
    // Frame 241 reaches the bucket at 2:00, as the update breaks the function. The queue
    // hides it 5 minutes after each failed try: received at 2:00, 2:05 and 2:10, done at 2:15.
    const run = runLevel(level, level.referenceSolution)
    const story = run.pipeline?.frames[240]?.trace ?? []
    const refs = story.map((step) => step.ruleRef)
    for (const ref of [
      'function error (02:00)',
      'back in the queue',
      'received again (02:15)',
      'saved (02:15)',
    ])
      expect(refs, ref).toContain(ref)
    expect(story.find((step) => step.ruleRef === 'back in the queue')?.explanation).toContain(
      "after the queue's visibility timeout, 5 minutes",
    )
    expect(story.find((step) => step.ruleRef === 'received again (02:15)')?.explanation).toBe(
      'The Lambda function "thumbnail-function" received the message again at 02:15, after 3 failed tries.',
    )
  })

  it('says the numbers the night shows', () => {
    // The narrator's numbers are checked against the engine, so a change to the night
    // can't leave the story saying something else (Simon, 3 December 2026).
    const text = (id: string) => level.narration.find((step) => step.id === id)?.text ?? ''
    const night = nightAt(level, stepIndex('night'))
    const run = runLevel(level, level.referenceSolution)
    const frames = run.pipeline?.frames ?? []
    expect(text('night')).toContain(`${frames.length} frames, 20 seconds of film`)
    expect(frames.length / 24).toBe(20)
    const outage = night?.failures[0]
    expect(outage && outage.toTick - outage.fromTick).toBe(15)
    expect(text('night')).toContain('for 15 minutes')
    expect(outage && clockAt(night?.startsAt, outage.fromTick)).toBe('02:00')
    expect(text('night')).toContain('At 2:00')
    expect(night?.corruptFrames).toEqual([312])
    expect(text('stuck')).toContain('held those 15 frames')
    // Straight from the topic, 12 frames are lost: half a second of film.
    const direct = structuredClone(level.referenceSolution)
    const topic = direct.resources.find((resource) => resource.id === 'uploads-topic')
    if (topic?.kind === 'sns-topic')
      topic.subscriptionIds = ['frame-log-queue', 'thumbnail-function']
    const fn = direct.resources.find((resource) => resource.id === 'thumbnail-function')
    if (fn?.kind === 'lambda-function') delete fn.triggerQueueId
    // Of the outage's frames (frame 312 is lost too, but no retry would help it).
    const lost =
      runLevel(level, direct).pipeline?.frames.filter((frame) => frame.lost && !frame.corrupt) ?? []
    expect(lost.every((frame) => frame.arrivedAt >= 240 && frame.arrivedAt < 255)).toBe(true)
    expect(text('stuck')).toContain(`given up on ${lost.length} of them`)
    expect(lost.length / 24).toBe(0.5)
    expect(text('stuck')).toContain('half a second of film')
    // A frame caught at the outage's start is received 3 times before the function recovers.
    const caught = frames[240]?.trace.find((step) => step.ruleRef?.startsWith('received again'))
    expect(caught?.explanation).toContain('after 3 failed tries')
    expect(text('max-receives')).toContain('received 3 times before the function recovers')
    expect(text('max-receives')).toContain('5 minutes on these queues')
    // The morning check.
    const stored = frames.filter((frame) => frame.storedAt['thumbnails-bucket'] !== undefined)
    expect(withFigures(text('morning'), narrationFigures(run))).toContain(
      `${frames.length} rows in the frame log, ${stored.length} thumbnails, and frame 312 set aside`,
    )
  })

  it('counts the player’s own night in the morning, not the best one', () => {
    // After 3 receives instead of 5, five good frames caught by the outage are set aside
    // too. He used to announce 479 thumbnails and one frame all the same (29 December 2026).
    const hasty = structuredClone(level.referenceSolution)
    const queue = hasty.resources.find((resource) => resource.id === 'thumbnail-queue')
    if (queue?.kind !== 'sqs-queue' || !queue.redrive) throw new Error('no redrive')
    queue.redrive.maxReceiveCount = 3
    const run = runLevel(level, hasty)
    expect(run.stars.works).toBe(true)
    const morning = level.narration.at(-1)!.text
    expect(withFigures(morning, narrationFigures(run))).toContain(
      '480 rows in the frame log, 474 thumbnails, and 6 frames set aside',
    )
  })

  it('names each service in the trace, and sends the player to the execution role', () => {
    const scene = structuredClone(level.referenceSolution)
    const role = scene.resources.find((resource) => resource.id === 'thumbnail-role')
    if (role?.kind === 'iam-role')
      role.statements = role.statements.filter((each) => !each.actions.includes('s3:Read'))
    const failed = runLevel(level, scene).pipeline?.frames[0]?.trace.find(
      (step) => step.result === 'fail',
    )
    expect(failed?.explanation).toBe(
      'The execution role "thumbnail-role" of the Lambda function "thumbnail-function" does not allow s3:Read on the S3 bucket "animation-frames-bucket". IAM denies anything that is not explicitly allowed: add s3:Read on "animation-frames-bucket" to the role.',
    )
  })

  it('tells the player, before the last build, what the alarm and the locked topic are for', () => {
    const build = level.narration.find((step) => step.id === 'dead-letter-build')
    expect(build?.text).toContain(
      'dead-letter-alarm and configure it on its card: watch thumbnail-dlq, threshold 1',
    )
    // Not "drag from it": the connector handle is taught where dragging is first met (Simon).
    expect(build?.text).not.toContain('drag from')
    expect(build?.text).toContain('night-shift-topic, the locked topic that texts the night shift')
    expect(build?.text).toContain('Fly the kites.')
    // Every reading step moves on with Next; every flight step says to fly.
    for (const step of level.narration)
      if (step.advanceWhen.kind === 'run-finished') expect(step.text, step.id).toMatch(/fly/i)
  })

  it('says something is still in the way after a flight with the endpoint and role but no rule out', () => {
    // Simon, 3 December 2026: step 5 names the gateway endpoint and the role; with both in,
    // the app servers' security group still refuses HTTPS out to S3. The narrator says
    // something else is in the way and sends the player to Kaito's kite, whose log names
    // the stop and the change.
    const store = createStore(level)
    read(store, 'welcome', 'two-jobs', 'unattended')
    fly(store)
    expect(stepId(store)).toBe('upload')
    const edit = (change: (scene: Scene) => Scene) => store.applyEdit(change)
    edit((scene) =>
      setRoute(scene, 'rt-private', {
        destination: 's3',
        target: { kind: 'gateway-endpoint', service: 's3' },
      }),
    )
    edit((scene) => placeFromPalette(scene, entry('ec2-app-role')))
    edit((scene) =>
      addRoleStatement(scene, 'ec2-app-role', {
        effect: 'allow',
        actions: ['s3:Write'],
        resource: 'animation-frames-bucket',
      }),
    )
    edit((scene) => setInstanceRole(scene, 'asset-a', 'ec2-app-role'))
    edit((scene) => setInstanceRole(scene, 'asset-b', 'ec2-app-role'))
    expect(narrationTextFor(store.getState())).toBe(level.narration[stepIndex('upload')]?.text)

    const run = fly(store)
    expect(stepId(store)).toBe('upload')
    const words = narrationTextFor(store.getState())
    expect(words).toBe(level.narration[stepIndex('upload')]?.notYet)
    expect(words).toContain("Click Kaito's kite")
    expect(words).toMatch(/\bfly\b/)
    // The kite's log names the stop and the change.
    expect(kaitoStop(run)?.check).toBe('security-group')
    expect(kaitoStop(run)?.explanation).toContain(
      'has no outbound rule allowing HTTPS 443 to Amazon S3',
    )
    expect(kaitoStop(run)?.explanation).toContain("Amazon S3's prefix list")
    // An edit after the flight keeps the words until the next flight shows otherwise.
    edit((scene) =>
      addSecurityGroupRule(scene, 'sg-app', 'outbound', {
        ports: 'https',
        peer: { kind: 'prefix-list', service: 's3' },
      }),
    )
    expect(narrationTextFor(store.getState())).toBe(level.narration[stepIndex('upload')]?.notYet)
    fly(store)
    expect(stepId(store)).toBe('s3-events')
  })

  it('reaches S3 with HTTPS to anywhere too, but AWS recommends the S3 prefix list', () => {
    const reference = level.referenceSolution.securityGroups.find((group) => group.id === 'sg-app')
    expect(reference?.outbound).toContainEqual({
      ports: 'https',
      peer: { kind: 'prefix-list', service: 's3' },
    })
    const anywhere = structuredClone(level.referenceSolution)
    for (const group of anywhere.securityGroups)
      for (const rule of group.outbound)
        if (rule.peer.kind === 'prefix-list') rule.peer = { kind: 'anywhere' }
    const run = runLevel(level, anywhere)
    expect(run.stars.works).toBe(true)
    expect(run.stars.leastPrivilege).toBe(false)
    expect(run.findings.map((finding) => finding.message)).toEqual([
      'Security group "ec2-app-sg" sends HTTPS 443 to anywhere on the internet, but only ever to Amazon S3: name Amazon S3\'s prefix list instead, which AWS keeps up to date.',
    ])
  })

  it('keeps the evening before the narrator’s night step, and the night after it', () => {
    expect(nightAt(level, 0)?.uploads.reduce((sum, batch) => sum + batch.count, 0)).toBe(4)
    expect(nightAt(level, stepIndex('night'))?.corruptFrames).toEqual([312])
    expect(nightAt(level, stepIndex('night'))?.startsAt).toBe('22:00')
  })

  it('removing the dead-letter queue takes the redrive policy with it', () => {
    const scene = removeResource(level.referenceSolution, 'thumbnail-dlq')
    const queue = scene.resources.find((resource) => resource.id === 'thumbnail-queue')
    expect(queue?.kind === 'sqs-queue' && queue.redrive).toBeUndefined()
    const alarm = scene.resources.find((resource) => resource.id === 'dead-letter-alarm')
    expect(alarm?.kind === 'cloudwatch-alarm' && alarm.queueId).toBeNull()
    const noThumbnails = removeResource(level.referenceSolution, 'thumbnails-bucket')
    expect(setFunctionOutputBucket(noThumbnails, 'thumbnail-function', null)).toEqual(noThumbnails)
  })

  it('stacks the two buckets in the S3 column, and fits the Regional column', () => {
    const scene = level.referenceSolution
    expect(hasRegionColumn(scene)).toBe(true)
    const vpc = vpcRectFor(scene)
    expect(vpc.x + vpc.width).toBeLessThan(REGION_COLUMN.x)
    const layout = layoutScene(scene)
    const inside = (rect: Rect | undefined, area: Rect) =>
      rect !== undefined &&
      rect.x >= area.x &&
      rect.y >= area.y &&
      rect.x + rect.width <= area.x + area.width &&
      rect.y + rect.height <= area.y + area.height
    const overlap = (a: Rect, b: Rect) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    // Two buckets, one above the other, each drawn with the paired art.
    const frames = layout.clouds['animation-frames-bucket']
    const thumbs = layout.clouds['thumbnails-bucket']
    expect(inside(frames, SKY.s3Column)).toBe(true)
    expect(inside(thumbs, SKY.s3Column)).toBe(true)
    if (frames && thumbs) {
      expect(frames.y + frames.height).toBeLessThanOrEqual(thumbs.y)
      expect(overlap(frames, thumbs)).toBe(false)
    }
    for (const id of ['animation-frames-bucket', 'thumbnails-bucket']) {
      const bucket = scene.resources.find((resource) => resource.id === id)
      if (bucket) expect(spriteIdFor(bucket, scene)).toBe('cloud.cumulonimbus.s3-bucket-pair')
    }
    // One bucket alone keeps the tall cumulonimbus (Level 10 has its own).
    const lone = level10.referenceSolution.resources.find(
      (resource) => resource.kind === 's3-bucket',
    )
    if (lone)
      expect(spriteIdFor(lone, level10.referenceSolution)).toBe('cloud.cumulonimbus.s3-bucket')
    // Every Regional cloud inside the column, none on top of another; the dead-letter queue
    // in the bottom row with the table, where things are kept.
    const regional = [
      'night-shift-topic',
      'uploads-topic',
      'frame-log-queue',
      'thumbnail-queue',
      'frame-log-function',
      'thumbnail-function',
      'frame-log-table',
      'thumbnail-dlq',
    ]
    const rects = regional.map((id) => layout.clouds[id])
    regional.forEach((id, index) => expect(inside(rects[index], REGION_COLUMN), id).toBe(true))
    for (let a = 0; a < rects.length; a++)
      for (let b = a + 1; b < rects.length; b++) {
        const first = rects[a]
        const second = rects[b]
        if (first && second)
          expect(overlap(first, second), `${regional[a]} / ${regional[b]}`).toBe(false)
      }
    const middle = (rect: Rect | undefined) => (rect ? rect.y + rect.height / 2 : NaN)
    expect(middle(layout.clouds['thumbnail-dlq'])).toBe(middle(layout.clouds['frame-log-table']))
    // Levels without the new services keep the full-width VPC.
    expect(vpcRectFor(level10.referenceSolution)).toEqual(SKY.vpc)
  })

  it('has a fact card for every service and concept it teaches', () => {
    for (const id of level.factCards) expect(FACT_CARDS[id], id).toBeDefined()
  })

  it('locks the night shift’s topic: an alarm reaches it, the player can’t change it', () => {
    expect(level.lockedIds).toContain('night-shift-topic')
    const scene = setAlarm(level.referenceSolution, 'dead-letter-alarm', { topicId: null })
    expect(runLevel(level, scene).stars.wellArchitected).toBe(false)
  })
})
