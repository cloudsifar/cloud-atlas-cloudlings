// Level 11, Rain on Demand (ADR 0027): played through the way a player plays it, with the
// game's own edits and flights, step by step. Kaito approves frames; the studio app
// uploads each to the frames bucket, and each needs a preview and an audit line.
//
// AWS behaviour behind the steps (tests/engine/pipeline.test.ts has the rules):
// - From a private subnet, an instance reaches S3 through a gateway endpoint on its route
//   table, with a role that allows the action:
//   https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
// - S3 sends each new object's event to one destination; overlapping notifications for
//   the same event are refused, so a fan-out needs SNS:
//   https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-filtering.html
// - Invoked directly, a failed event is retried twice and then discarded; a queue keeps
//   it: https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html
// - A CloudWatch alarm on a queue's depth can notify an SNS topic:
//   https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import {
  addRoleStatement,
  addSecurityGroupRule,
  connect,
  notificationProblem,
  placeFromPalette,
  removeResource,
  setAlarm,
  setFunctionTrigger,
  setInstanceRole,
  setRoute,
  setSubscribed,
} from '../../src/game/edits'
import { hasRegionColumn, layoutScene, REGION_COLUMN, SKY, vpcRectFor } from '../../src/game/layout'
import { createStore, type Store } from '../../src/game/store'
import { FACT_CARDS, LEVELS, nightAt, runLevel } from '../../src/levels'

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
const fly = (store: Store) => {
  const run = store.startRun()
  store.finishRun()
  return run
}
type Run = ReturnType<Store['startRun']>
const frames = (run: Run) => run.pipeline?.frames ?? []
const recorded = (run: Run) =>
  frames(run).filter((frame) => frame.recordedAt['frame-previews'] !== undefined).length
const lost = (run: Run) => frames(run).filter((frame) => frame.lostBy.length > 0).length
const kaitoStop = (run: Run) =>
  run.kiteRuns
    .find((each) => each.kite.id === 'kaito')
    ?.result.trace.find((step) => step.result === 'fail')

describe('Level 11 played through', () => {
  it('starts from Level 10’s solved studio, a week on, with the old disks retired', () => {
    const solved = level10.referenceSolution
    const start = level.initialScene
    expect(start.securityGroups).toEqual(solved.securityGroups)
    expect(start.subnets).toEqual(solved.subnets)
    expect(start.resources.some((resource) => resource.kind === 'ebs-volume')).toBe(false)
    for (const id of ['alb', 'asset-a', 'asset-b', 'studio-files', 'studio-artists'])
      expect(start.resources.some((resource) => resource.id === id)).toBe(true)
    const alb = start.resources.find((resource) => resource.id === 'alb')
    expect(alb?.kind === 'load-balancer' && alb.signInUserPoolId).toBe('studio-artists')
  })

  it('builds the upload path, the fan-out, and learns what a queue is for', () => {
    const store = createStore(level)
    const edit = (change: (scene: Scene) => Scene) => store.applyEdit(change)

    // Step 1: the frames never leave the studio. The artists' shared folder still works.
    expect(stepId(store)).toBe('brief')
    let run = fly(store)
    expect(run.kiteRuns.map((each) => [each.kite.id, each.result.outcome])).toEqual([
      ['green-1', 'delivered'],
      ['green-3', 'delivered'],
      ['kaito', 'blocked'],
    ])
    expect(kaitoStop(run)?.check).toBe('security-group')
    expect(frames(run).every((frame) => !frame.uploaded)).toBe(true)
    expect(stepId(store)).toBe('upload')

    // Step 2, the path to S3: a rule out, a route, a role. Each fix moves the stop on.
    // Level 10 narrowed the servers' outbound rules to NFS, so S3 traffic needs its own:
    // HTTPS to the S3 prefix list, as AWS recommends.
    expect(kaitoStop(run)?.explanation).toContain('A role decides whether Amazon S3 accepts')
    edit((scene) =>
      addSecurityGroupRule(scene, 'sg-app', 'outbound', {
        ports: 'https',
        peer: { kind: 'prefix-list', service: 's3' },
      }),
    )
    run = fly(store)
    expect(kaitoStop(run)?.check).toBe('route')
    edit((scene) =>
      setRoute(scene, 'rt-private', {
        destination: 's3',
        target: { kind: 'gateway-endpoint', service: 's3' },
      }),
    )
    run = fly(store)
    expect(kaitoStop(run)?.check).toBe('iam')
    edit((scene) => placeFromPalette(scene, entry('studio-app-role')))
    edit((scene) =>
      addRoleStatement(scene, 'studio-app-role', {
        effect: 'allow',
        actions: ['s3:Write'],
        resource: 'studio-frames',
      }),
    )
    // The role on one server only: the frames the load balancer sends to the other fail.
    edit((scene) => setInstanceRole(scene, 'asset-a', 'studio-app-role'))
    run = fly(store)
    expect(frames(run).map((frame) => frame.uploaded)).toEqual([true, true, false, false])
    expect(stepId(store)).toBe('upload')
    const connected = connect(store.getState().scene, 'studio-app-role', 'asset-b')
    expect(connected.ok).toBe(true)
    if (connected.ok) edit(() => connected.scene)
    run = fly(store)
    expect(frames(run).every((frame) => frame.uploaded)).toBe(true)
    // Uploaded, but nothing hears about them.
    expect(frames(run)[0]?.trace[0]?.explanation).toContain('nothing hears about it')
    expect(stepId(store)).toBe('pipeline')

    // Step 3, the pipeline. The obvious wiring: the function straight on the topic.
    for (const id of [
      'frame-approved',
      'audit-queue',
      'make-preview',
      'frame-previews',
      'preview-role',
    ])
      edit((scene) => placeFromPalette(scene, entry(id)))
    const wire = (from: string, to: string) => {
      const result = connect(store.getState().scene, from, to)
      expect(result.ok, `${from} → ${to}`).toBe(true)
      if (result.ok) edit(() => result.scene)
    }
    wire('studio-frames', 'frame-approved')
    // A second notification for the same events is refused, as S3 refuses it.
    const second = connect(store.getState().scene, 'studio-frames', 'audit-queue')
    expect(second.ok).toBe(false)
    expect(second.ok ? '' : second.reason).toContain('let it fan out')
    wire('frame-approved', 'audit-queue')
    wire('frame-approved', 'make-preview')
    wire('make-preview', 'frame-previews')
    wire('preview-role', 'make-preview')
    run = fly(store)
    // No permissions yet: the function can't read the frame. Direct invocation retries.
    expect(recorded(run)).toBe(0)
    expect(frames(run)[0]?.trace.find((step) => step.result === 'fail')?.explanation).toContain(
      's3:Read',
    )
    edit((scene) =>
      addRoleStatement(scene, 'preview-role', {
        effect: 'allow',
        actions: ['s3:Read'],
        resource: 'studio-frames',
      }),
    )
    edit((scene) =>
      addRoleStatement(scene, 'preview-role', {
        effect: 'allow',
        actions: ['dynamodb:Write'],
        resource: 'frame-previews',
      }),
    )
    run = fly(store)
    // A calm evening: straight from the topic, every frame gets its preview.
    expect(recorded(run)).toBe(4)
    expect(frames(run).every((frame) => frame.waitingIn.includes('audit-queue'))).toBe(true)
    expect(stepId(store)).toBe('night')
    expect(store.getState().lastRunIsCurrent).toBe(false)

    // Step 4, the night: the renderer goes down, and the directly invoked events are lost.
    run = fly(store)
    expect(frames(run)).toHaveLength(30)
    // Frames arriving from minute 5 to 9 have all three tries inside the failure; with a
    // concurrency of 4, a few retries are throttled to a later minute and survive.
    expect(lost(run)).toBe(8)
    const lostFrame = frames(run).find((frame) => frame.lostBy.length > 0)
    expect(
      lostFrame?.trace.filter((step) => step.ruleRef?.startsWith('function error')),
    ).toHaveLength(3)
    expect(lostFrame?.trace.some((step) => step.ruleRef === 'discarded after 2 retries')).toBe(true)
    expect(stepId(store)).toBe('night')

    // The fix: a queue between the topic and the function.
    edit((scene) => placeFromPalette(scene, entry('previews-queue')))
    edit((scene) => setSubscribed(scene, 'frame-approved', 'make-preview', false))
    wire('frame-approved', 'previews-queue')
    wire('previews-queue', 'make-preview')
    run = fly(store)
    // The function's role may not poll the queue yet: the messages wait, none lost.
    expect(recorded(run)).toBe(0)
    expect(lost(run)).toBe(0)
    edit((scene) =>
      addRoleStatement(scene, 'preview-role', {
        effect: 'allow',
        actions: ['sqs:Receive'],
        resource: 'previews-queue',
      }),
    )
    run = fly(store)
    expect(recorded(run)).toBe(30)
    expect(lost(run)).toBe(0)
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: false })
    expect(stepId(store)).toBe('wrap')

    // The third star: an alarm on the previews queue that tells the night shift. One on
    // the audit queue rings all evening and is not what the star asks for.
    edit((scene) => placeFromPalette(scene, entry('previews-backlog')))
    edit((scene) =>
      setAlarm(scene, 'previews-backlog', { queueId: 'audit-queue', topicId: 'night-shift' }),
    )
    run = fly(store)
    expect(run.stars.wellArchitected).toBe(false)
    wire('previews-backlog', 'previews-queue')
    run = fly(store)
    expect(
      run.pipeline?.ticks.filter((tick) => tick.rang.length > 0).map((tick) => tick.tick),
    ).toEqual([9])
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: true })
    expect(store.getState().phase).toBe('landed')
  })

  it('reaches the reference solution’s three stars, and the brief’s ★3 is part of ★2', () => {
    const run = runLevel(level, level.referenceSolution)
    expect(run.starCount).toBe(3)
    // The brief's ★3: the role holds only what the night used. Anything more is a finding.
    const wider = structuredClone(level.referenceSolution)
    const role = wider.resources.find((resource) => resource.id === 'preview-role')
    if (role?.kind === 'iam-role')
      role.statements.push({
        effect: 'allow',
        actions: ['dynamodb:Read'],
        resource: 'frame-previews',
      })
    expect(runLevel(level, wider).findings.map((finding) => finding.message)).toEqual([
      'Role "preview-role" allows dynamodb:Read, which the application never uses.',
    ])
  })

  it('reaches S3 with HTTPS to anywhere too, but AWS recommends the S3 prefix list', () => {
    // Instances reaching S3 through a gateway endpoint need an outbound rule; AWS
    // recommends it name the S3 prefix list, whose ranges AWS keeps up to date:
    // https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
    // https://repost.aws/knowledge-center/connect-s3-vpc-endpoint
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
      'Security group "ec2-app-sg" sends to anywhere on the internet, but only ever to Amazon S3: name Amazon S3\'s prefix list instead, which AWS keeps up to date.',
    ])
  })

  it('keeps the night going after the narrator’s night step, and the evening before it', () => {
    const night = level.narration.findIndex((step) => step.id === 'night')
    expect(nightAt(level, night - 1)?.failures).toEqual([])
    expect(nightAt(level, night)?.failures).toHaveLength(1)
    expect(nightAt(level, level.narration.length)?.ticks).toBe(30)
  })

  it('removing a queue takes its subscription and trigger with it', () => {
    const scene = removeResource(level.referenceSolution, 'previews-queue')
    const topic = scene.resources.find((resource) => resource.id === 'frame-approved')
    const fn = scene.resources.find((resource) => resource.id === 'make-preview')
    expect(topic?.kind === 'sns-topic' && topic.subscriptionIds).toEqual(['audit-queue'])
    expect(fn?.kind === 'lambda-function' && fn.triggerQueueId).toBeUndefined()
    const alarm = scene.resources.find((resource) => resource.id === 'previews-backlog')
    expect(alarm?.kind === 'cloudwatch-alarm' && alarm.queueId).toBeNull()
    expect(notificationProblem(scene, 'studio-frames', 'frame-approved')).toBeNull()
    expect(setFunctionTrigger(scene, 'make-preview', null)).toEqual(scene)
  })

  it('draws the new clouds in their own column outside the VPC', () => {
    const scene = level.referenceSolution
    expect(hasRegionColumn(scene)).toBe(true)
    const vpc = vpcRectFor(scene)
    expect(vpc.x + vpc.width).toBeLessThan(REGION_COLUMN.x)
    expect(REGION_COLUMN.x + REGION_COLUMN.width).toBeLessThan(SKY.s3Column.x)
    const layout = layoutScene(scene)
    for (const id of [
      'frame-approved',
      'night-shift',
      'previews-queue',
      'audit-queue',
      'make-preview',
      'frame-previews',
    ]) {
      const rect = layout.clouds[id]
      expect(rect, id).toBeDefined()
      if (!rect) continue
      expect(rect.x).toBeGreaterThanOrEqual(REGION_COLUMN.x)
      expect(rect.x + rect.width).toBeLessThanOrEqual(REGION_COLUMN.x + REGION_COLUMN.width)
    }
    // Levels without the new services keep the full-width VPC.
    expect(vpcRectFor(level10.referenceSolution)).toEqual(SKY.vpc)
  })

  it('has a fact card for every new service and concept it teaches', () => {
    for (const id of level.factCards) expect(FACT_CARDS[id], id).toBeDefined()
  })
})
