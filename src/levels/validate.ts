// validateLevel: checks an unknown value (parsed JSON) against the Level type,
// then checks the cross-references a type cannot express.
//
// Returns a list of human-readable errors; an empty list means the level is valid.
// Every message starts with the JSON path of the problem.

import {
  ADVISOR_CHECK_IDS,
  cidrContains,
  crowdTimeline,
  surgeWindow,
  validateScene,
  type CrowdSurge,
  type ResourceKind,
  type Scene,
} from '../engine'
import { textSegments } from './markup'
import { goalParts, MAX_DONE_LENGTH, MAX_POINTER_LENGTH } from './professor'
import {
  MAX_CROWD,
  FRAME_FIGURES,
  GAME_WINDOWS,
  NARRATION_FIGURES,
  PROFESSOR_TONES,
  PULSE_SECTIONS,
  REGION_CODES,
  TOUR_LIGHTS,
  TOUR_POSES,
  type Level,
  type TourStop,
} from './schema'

type JsonObject = Record<string, unknown>

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The fields every resource of a kind must have, with the `typeof` each must be. */
const RESOURCE_FIELDS: Record<ResourceKind, Record<string, 'string' | 'boolean' | 'object'>> = {
  'internet-gateway': {},
  'nat-gateway': { subnetId: 'string' },
  'load-balancer': {
    scheme: 'string',
    subnetIds: 'object',
    securityGroupIds: 'object',
    listener: 'string',
    targetIds: 'object',
  },
  'auto-scaling-group': {
    subnetIds: 'object',
    securityGroupIds: 'object',
    size: 'string',
    scaling: 'object',
  },
  'waf-web-acl': { defaultAction: 'string', rules: 'object' },
  'session-manager': {},
  'ebs-volume': { instanceId: 'string' },
  'efs-file-system': { mountTargets: 'object' },
  'rds-database': {
    engine: 'string',
    subnetIds: 'object',
    securityGroupIds: 'object',
    primarySubnetId: 'string',
    multiAz: 'boolean',
    status: 'string',
    encryption: 'object',
  },
  'ec2-instance': {
    subnetId: 'string',
    securityGroupIds: 'object',
    size: 'string',
    healthy: 'boolean',
  },
  's3-bucket': {
    blockPublicAccess: 'boolean',
    policy: 'object',
    dataClass: 'string',
    encryption: 'object',
  },
  'iam-role': { statements: 'object' },
  'kms-key': {},
  'cognito-user-pool': {},
  'sns-topic': { subscriptionIds: 'object' },
  'sqs-queue': {},
  'lambda-function': {},
  'dynamodb-table': {},
  'cloudwatch-alarm': {},
  'route53-zone': { name: 'string', records: 'object' },
  'cloudfront-distribution': { originAccessControl: 'boolean' },
}

/** Cloudlings must use the address ranges reserved for documentation (RFC 5737). */
const DOCUMENTATION_RANGES = ['192.0.2.0/24', '198.51.100.0/24', '203.0.113.0/24']

function checkSceneShape(value: unknown, path: string, errors: string[]): value is Scene {
  if (!isObject(value)) {
    errors.push(`${path}: expected a scene object`)
    return false
  }
  const before = errors.length
  if (!isObject(value.vpc) || typeof value.vpc.cidr !== 'string')
    errors.push(`${path}.vpc: expected { cidr }`)
  for (const list of ['subnets', 'routeTables', 'networkAcls', 'securityGroups', 'resources']) {
    const items = value[list]
    if (!Array.isArray(items)) {
      errors.push(`${path}.${list}: expected a list`)
      continue
    }
    items.forEach((item, index) => {
      if (!isObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string') {
        errors.push(`${path}.${list}[${index}]: expected an object with "id" and "name"`)
      }
    })
  }
  if (errors.length > before) return false
  ;(value.resources as JsonObject[]).forEach((resource, index) => {
    const fields = RESOURCE_FIELDS[resource.kind as ResourceKind]
    if (!fields) {
      errors.push(
        `${path}.resources[${index}].kind: "${String(resource.kind)}" is not a resource kind`,
      )
      return
    }
    for (const [field, type] of Object.entries(fields)) {
      if (typeof resource[field] !== type) {
        errors.push(
          `${path}.resources[${index}].${field}: expected ${type === 'object' ? 'a list or object' : `a ${type}`}`,
        )
      }
    }
  })
  return errors.length === before
}

export function validateLevel(value: unknown, knownFactCardIds: string[]): string[] {
  const errors: string[] = []
  if (!isObject(value)) return ['level: expected an object']

  // --- shape ---------------------------------------------------------------
  const expectType = (field: string, type: 'string' | 'number') => {
    if (typeof value[field] !== type) errors.push(`${field}: expected a ${type}`)
  }
  expectType('id', 'number')
  for (const field of ['slug', 'title', 'concept']) expectType(field, 'string')
  if (value.judgeOutboundRules !== undefined && typeof value.judgeOutboundRules !== 'boolean')
    errors.push('judgeOutboundRules: expected true or false')
  if (!['full', 'hints', 'minimal'].includes(value.guidance as string)) {
    errors.push('guidance: expected "full", "hints" or "minimal"')
  }
  if (!(PROFESSOR_TONES as readonly string[]).includes(value.professor as string)) {
    errors.push('professor: expected "tells", "points" or "asks"')
  }
  if (!(REGION_CODES as readonly string[]).includes(value.region as string)) {
    errors.push(`region: expected one of ${REGION_CODES.join(', ')}`)
  }
  if (value.azs !== 1 && value.azs !== 2) errors.push('azs: expected 1 or 2')
  for (const list of [
    'narration',
    'lockedIds',
    'palette',
    'population',
    'events',
    'objectives',
    'hints',
    'factCards',
  ]) {
    if (!Array.isArray(value[list])) errors.push(`${list}: expected a list`)
  }
  const starsOk =
    isObject(value.stars) &&
    isObject(value.stars.wellArchitected) &&
    typeof value.stars.wellArchitected.text === 'string' &&
    typeof value.stars.wellArchitected.hint === 'string' &&
    typeof value.stars.wellArchitected.earned === 'string' &&
    Array.isArray(value.stars.wellArchitected.predicates)
  if (!starsOk) errors.push('stars.wellArchitected: expected { text, predicates, hint, earned }')
  const initialOk = checkSceneShape(value.initialScene, 'initialScene', errors)
  const referenceOk = checkSceneShape(value.referenceSolution, 'referenceSolution', errors)
  if (errors.length > 0 || !initialOk || !referenceOk) return errors

  // From here on the shape is right, so the value can be read as a Level.
  const level = value as unknown as Level

  // --- cross-references ------------------------------------------------------
  for (const problem of validateScene(level.initialScene)) {
    if (problem.severity === 'broken-reference') errors.push(`initialScene: ${problem.message}`)
  }
  // The reference solution must be a sound architecture, not merely well-formed data.
  for (const problem of validateScene(level.referenceSolution)) {
    errors.push(`referenceSolution: ${problem.message}`)
  }
  // A checkpoint is a scene the player reaches on the way, so it must be sound too, and
  // belong to a step that waits for a flight.
  for (const [stepId, scene] of Object.entries(level.narrationCheckpoints ?? {})) {
    const step = level.narration.find((candidate) => candidate.id === stepId)
    if (step?.advanceWhen.kind !== 'run-finished')
      errors.push(
        `narrationCheckpoints.${stepId}: expected the id of a step that waits for a flight`,
      )
    for (const problem of validateScene(scene)) {
      errors.push(`narrationCheckpoints.${stepId}: ${problem.message}`)
    }
  }

  const idsIn = (scene: Scene) =>
    new Set(
      [
        ...scene.resources,
        ...scene.securityGroups,
        ...scene.routeTables,
        ...scene.networkAcls,
        ...scene.subnets,
      ].map((item) => item.id),
    )
  const initialIds = idsIn(level.initialScene)
  const paletteIds = new Set(level.palette.map((entry) => entry.resource.id))
  const paletteGroupIds = new Set(
    level.palette.flatMap((entry) => (entry.securityGroups ?? []).map((group) => group.id)),
  )

  level.lockedIds.forEach((id, index) => {
    if (!initialIds.has(id)) errors.push(`lockedIds[${index}]: "${id}" is not in the initial scene`)
  })
  level.palette.forEach((entry, index) => {
    if (initialIds.has(entry.resource.id)) {
      errors.push(`palette[${index}]: "${entry.resource.id}" is already in the initial scene`)
    }
  })
  for (const id of level.resizableIds ?? []) {
    const resource = level.initialScene.resources.find((candidate) => candidate.id === id)
    if (resource?.kind !== 'ec2-instance')
      errors.push(`resizableIds: "${id}" is not an EC2 instance in the initial scene`)
    if (level.lockedIds.includes(id)) errors.push(`resizableIds: "${id}" is locked`)
  }
  if (level.trustedAdvisor && !level.crowd)
    errors.push('trustedAdvisor: needs a crowd, whose CPU its utilization check reads')
  for (const [id, text] of Object.entries(level.advisorNotes ?? {})) {
    if (!level.trustedAdvisor)
      errors.push(`advisorNotes.${id}: the level has no Trusted Advisor to show it`)
    if (!(ADVISOR_CHECK_IDS as readonly string[]).includes(id))
      errors.push(`advisorNotes.${id}: "${id}" is not a Trusted Advisor check`)
    if (typeof text !== 'string' || text.trim() === '') {
      errors.push(`advisorNotes.${id}: expected the note's text`)
    } else if (text[0] !== text[0]?.toLowerCase()) {
      errors.push(`advisorNotes.${id}: starts in lower case, after "In this level:"`)
    }
  }
  // A removable cloud of the starting sky goes back to the tray once taken out (ADR 0044),
  // so it must be in that sky, and not in the palette too: the tray would hold it twice.
  for (const id of level.removableIds ?? []) {
    if (!level.initialScene.resources.some((resource) => resource.id === id))
      errors.push(`removableIds: "${id}" is not a cloud in the initial scene`)
    else if (paletteIds.has(id))
      errors.push(`removableIds: "${id}" is in the palette too, so the tray would hold it twice`)
  }
  for (const [id, text] of Object.entries(level.removalWarnings ?? {})) {
    if (!paletteIds.has(id) && !(level.removableIds ?? []).includes(id)) {
      errors.push(`removalWarnings.${id}: "${id}" is not a cloud the player can remove`)
    }
    if (typeof text !== 'string' || text.trim() === '') {
      errors.push(`removalWarnings.${id}: expected the warning's text`)
    }
  }

  // The solution must be reachable: built only from the initial scene plus the palette.
  for (const resource of level.referenceSolution.resources) {
    if (!initialIds.has(resource.id) && !paletteIds.has(resource.id)) {
      errors.push(
        `referenceSolution: "${resource.id}" is neither in the initial scene nor in the palette`,
      )
    }
  }
  for (const group of level.referenceSolution.securityGroups) {
    if (!initialIds.has(group.id) && !paletteGroupIds.has(group.id)) {
      errors.push(
        `referenceSolution: security group "${group.id}" is neither in the initial scene nor in the palette`,
      )
    }
  }
  // ...and must leave locked things exactly as they were.
  const find = (scene: Scene, id: string) =>
    [...scene.resources, ...scene.securityGroups, ...scene.routeTables, ...scene.networkAcls].find(
      (item) => item.id === id,
    )
  for (const id of level.lockedIds) {
    if (
      JSON.stringify(find(level.initialScene, id)) !==
      JSON.stringify(find(level.referenceSolution, id))
    ) {
      errors.push(`referenceSolution: "${id}" is locked but differs from the initial scene`)
    }
  }

  const solutionIds = idsIn(level.referenceSolution)
  // A kite may aim at a cloud the player builds and later removes, such as Level 9's
  // bastion host: it still names something real if the tray offers it. Or at one in the
  // starting sky that the player may remove: Level 4's NAT Gateway, which the red
  // Cloudling tries before he turns to the bucket.
  const aimableIds = new Set([
    ...solutionIds,
    ...level.palette.map((entry) => entry.resource.id),
    ...(level.removableIds ?? []).filter((id) => initialIds.has(id)),
  ])
  const stepIds = new Set(level.narration.map((step) => step.id))
  const kiteIds = new Set<string>()
  level.population.forEach((kite, index) => {
    const path = `population[${index}]`
    if (kiteIds.has(kite.id)) errors.push(`${path}.id: "${kite.id}" is used twice`)
    kiteIds.add(kite.id)
    if (kite.kind !== 'friendly' && kite.kind !== 'hostile' && kite.kind !== 'operator')
      errors.push(`${path}.kind: expected "friendly", "hostile" or "operator"`)
    if (kite.via !== undefined && (kite.kind !== 'operator' || !aimableIds.has(kite.via)))
      errors.push(`${path}.via: expected the operator's bastion host, from the scene or the tray`)
    if (kite.moves !== undefined) {
      if (!stepIds.has(kite.moves.atStep))
        errors.push(`${path}.moves.atStep: there is no narrator step "${kite.moves.atStep}"`)
      if (!DOCUMENTATION_RANGES.some((range) => safeContains(range, kite.moves?.ip ?? '')))
        errors.push(`${path}.moves.ip: expected an address in ${DOCUMENTATION_RANGES.join(', ')}`)
      const moved = kite.moves.groundPosition
      if (moved !== undefined && !(Number.isInteger(moved) && moved >= 0 && moved <= 6))
        errors.push(`${path}.moves.groundPosition: expected a whole number from 0 to 6`)
    }
    if (typeof kite.says !== 'string' || kite.says.trim() === '')
      errors.push(`${path}.says: expected the words in the Cloudling's speech bubble`)
    if (kite.saysAfter !== undefined) {
      for (const ending of ['delivered', 'failed'] as const) {
        const words: unknown = kite.saysAfter[ending]
        if (typeof words !== 'string' || words.trim() === '')
          errors.push(`${path}.saysAfter.${ending}: expected the words once its kite has landed`)
      }
    }
    const fileProblem = (file: unknown): boolean => {
      if (typeof file !== 'object' || file === null) return true
      const { action, name } = file as { action?: unknown; name?: unknown }
      return (action !== 'write' && action !== 'read') || typeof name !== 'string' || name === ''
    }
    if (kite.file !== undefined && fileProblem(kite.file))
      errors.push(`${path}.file: expected { action: "write" or "read", name }`)
    const labelProblem = (after: { delivered?: unknown; failed?: unknown } | undefined) =>
      after !== undefined &&
      (typeof after.delivered !== 'string' ||
        after.delivered === '' ||
        (after.failed !== undefined && (typeof after.failed !== 'string' || after.failed === '')))
    if (labelProblem(kite.labelAfter))
      errors.push(`${path}.labelAfter: expected { delivered, failed? } labels`)
    if (labelProblem(kite.changes?.labelAfter))
      errors.push(`${path}.changes.labelAfter: expected { delivered, failed? } labels`)
    if (kite.appearsAt !== undefined && !stepIds.has(kite.appearsAt))
      errors.push(`${path}.appearsAt: there is no narrator step "${kite.appearsAt}"`)
    // A minute of the crowd's run (ADR 0046): there must be a crowd, and the minute in it.
    if (kite.atMinute !== undefined) {
      const ticks = level.crowd?.ticks
      if (ticks === undefined)
        errors.push(`${path}.atMinute: the level has no crowd whose run it could fly in`)
      else if (!(Number.isInteger(kite.atMinute) && kite.atMinute >= 0 && kite.atMinute < ticks))
        errors.push(`${path}.atMinute: expected a whole minute from 0 to ${ticks - 1}`)
    }
    if (kite.name !== undefined && (typeof kite.name !== 'string' || kite.name === ''))
      errors.push(`${path}.name: expected who the Cloudling is`)
    if (
      kite.saysAtEnd !== undefined &&
      (typeof kite.saysAtEnd !== 'string' || kite.saysAtEnd === '')
    )
      errors.push(`${path}.saysAtEnd: expected what the Cloudling says once the level is done`)
    if (kite.look !== undefined && !isLook(kite.look)) errors.push(`${path}.look: ${LOOK_RULE}`)
    if (kite.signedIn !== undefined && typeof kite.signedIn !== 'boolean')
      errors.push(`${path}.signedIn: expected true or false`)
    if (kite.changes !== undefined) {
      if (!stepIds.has(kite.changes.atStep))
        errors.push(`${path}.changes.atStep: there is no narrator step "${kite.changes.atStep}"`)
      if (kite.changes.file !== undefined && fileProblem(kite.changes.file))
        errors.push(`${path}.changes.file: expected { action: "write" or "read", name }`)
      for (const ending of ['delivered', 'failed'] as const) {
        const words: unknown = kite.changes.saysAfter?.[ending]
        if (kite.changes.saysAfter !== undefined && (typeof words !== 'string' || words === ''))
          errors.push(
            `${path}.changes.saysAfter.${ending}: expected the words once its kite has landed`,
          )
      }
    }
    if (kite.rate !== undefined && !(Number.isInteger(kite.rate) && kite.rate > 0))
      errors.push(`${path}.rate: expected the requests sent in five minutes, a whole number`)
    if (
      !Number.isInteger(kite.groundPosition) ||
      kite.groundPosition < 0 ||
      kite.groundPosition > 6
    ) {
      errors.push(`${path}.groundPosition: expected a whole number from 0 to 6`)
    }
    if (
      typeof kite.ip !== 'string' ||
      !DOCUMENTATION_RANGES.some((range) => safeContains(range, kite.ip))
    ) {
      errors.push(`${path}.ip: expected an address in ${DOCUMENTATION_RANGES.join(', ')}`)
    }
    if (!aimableIds.has(kite.destinationId)) {
      errors.push(
        `${path}.destinationId: "${kite.destinationId}" does not exist in the reference solution or the tray`,
      )
    }
    // A kite aimed at a hosted zone asks for one of its records (Level 12), as it starts
    // and after each of its turns.
    const journeys: {
      where: string
      destinationId: string
      address?: unknown
      object?: unknown
      method?: unknown
    }[] = [{ where: path, ...kite }]
    if (kite.then !== undefined && !Array.isArray(kite.then)) {
      errors.push(`${path}.then: expected a list of turns`)
    } else {
      let journey: Record<string, unknown> = { ...kite }
      let lastStep = -1
      ;(kite.then ?? []).forEach((turn, turnIndex) => {
        const where = `${path}.then[${turnIndex}]`
        const step = level.narration.findIndex((candidate) => candidate.id === turn.atStep)
        if (step < 0) errors.push(`${where}.atStep: there is no narrator step "${turn.atStep}"`)
        else if (step <= lastStep)
          errors.push(`${where}.atStep: turns must follow the narrator's steps in order`)
        lastStep = Math.max(lastStep, step)
        if (turn.kind !== undefined && !['friendly', 'hostile', 'operator'].includes(turn.kind))
          errors.push(`${where}.kind: expected "friendly", "hostile" or "operator"`)
        if (turn.destinationId !== undefined && !aimableIds.has(turn.destinationId))
          errors.push(`${where}.destinationId: "${turn.destinationId}" does not exist`)
        if (turn.port !== undefined && !(Number.isInteger(turn.port) && turn.port > 0))
          errors.push(`${where}.port: expected a port number`)
        if (turn.hood !== undefined && turn.hood !== 'up' && turn.hood !== 'down')
          errors.push(`${where}.hood: expected "up" or "down"`)
        if (turn.look !== undefined && !isLook(turn.look))
          errors.push(`${where}.look: ${LOOK_RULE}`)
        if (turn.name !== undefined && (typeof turn.name !== 'string' || turn.name.trim() === ''))
          errors.push(`${where}.name: expected a name`)
        if (
          turn.backendCall !== undefined &&
          turn.backendCall !== null &&
          !solutionIds.has(turn.backendCall.destinationId)
        )
          errors.push(
            `${where}.backendCall.destinationId: does not exist in the reference solution`,
          )
        const next: Record<string, unknown> = { ...journey }
        for (const [field, value] of Object.entries(turn)) {
          if (field === 'atStep' || value === undefined) continue
          if (value === null) delete next[field]
          else next[field] = value
        }
        journey = next
        journeys.push({ where, ...journey, destinationId: String(journey.destinationId) })
      })
    }
    for (const journey of journeys) {
      const aimedAt = level.referenceSolution.resources.find(
        (resource) => resource.id === journey.destinationId,
      )
      if (aimedAt?.kind === 'route53-zone') {
        if (
          typeof journey.address !== 'string' ||
          !aimedAt.records.some((record) => record.name === journey.address)
        )
          errors.push(
            `${journey.where}.address: expected the name of a record in the hosted zone "${aimedAt.name}"`,
          )
      } else if (journey.address !== undefined) {
        errors.push(
          `${journey.where}.address: only a kite aimed at a Route 53 hosted zone asks for an address`,
        )
      }
      if (
        journey.object !== undefined &&
        journey.object !== '/' &&
        (typeof journey.object !== 'string' ||
          journey.object === '' ||
          journey.object.includes('/'))
      )
        errors.push(`${journey.where}.object: expected a file name, like "index.html", or "/"`)
      if (journey.method !== undefined && journey.method !== 'POST')
        errors.push(
          `${journey.where}.method: expected "POST", or nothing for a kite that only reads`,
        )
    }
    if (kite.hood !== undefined && kite.hood !== 'up' && kite.hood !== 'down')
      errors.push(`${path}.hood: expected "up" or "down"`)
    if (kite.backendCall && !solutionIds.has(kite.backendCall.destinationId)) {
      errors.push(
        `${path}.backendCall.destinationId: "${kite.backendCall.destinationId}" does not exist in the reference solution`,
      )
    }
    if (typeof kite.label !== 'string') errors.push(`${path}.label: expected a string`)
  })

  checkCrowdAndEvents(level, errors)
  checkPipeline(level, errors)
  checkAudience(level, errors)
  // Figures quoted from a flight (`{seats-sold}`): known ones, and only once flights play
  // the crowd, so there is a night to quote.
  const crowdStep =
    level.crowdFrom === undefined ? 0 : level.narration.findIndex((s) => s.id === level.crowdFrom)
  const lastNight = level.pipeline?.nights.at(-1)?.fromStep
  const nightStep = level.narration.findIndex((s) => s.id === lastNight)
  level.narration.forEach((step, index) => {
    for (const field of ['text', 'notYet'] as const) {
      const words = step[field]
      if (typeof words !== 'string') continue
      for (const [, name] of words.matchAll(/\{([a-z-]+)\}/g)) {
        if (!(NARRATION_FIGURES as readonly string[]).includes(name ?? ''))
          errors.push(`narration[${index}].${field}: there is no figure "{${name}}"`)
        else if ((FRAME_FIGURES as readonly string[]).includes(name ?? '')) {
          if (nightStep < 0 || index <= nightStep)
            errors.push(
              `narration[${index}].${field}: "{${name}}" quotes a night of frames, so it needs a step after one begins (pipeline.nights)`,
            )
        } else if (level.crowd === undefined || crowdStep < 0 || index <= crowdStep)
          errors.push(
            `narration[${index}].${field}: "{${name}}" quotes the night, so it needs a step after the crowd's first (crowdFrom)`,
          )
      }
    }
  })
  ;(level.timeOfDay ?? []).forEach((entry, index) => {
    if (!stepIds.has(entry.fromStep))
      errors.push(`timeOfDay[${index}].fromStep: there is no narrator step "${entry.fromStep}"`)
    if (!isClockTime(entry.time))
      errors.push(`timeOfDay[${index}].time: expected a time of day like "16:00"`)
  })
  if (level.crowdFrom !== undefined) {
    if (!stepIds.has(level.crowdFrom))
      errors.push(`crowdFrom: there is no narrator step "${level.crowdFrom}"`)
    if (level.crowd === undefined) errors.push('crowdFrom: the level has no crowd')
  }

  const objectiveIds = new Set(level.objectives.map((objective) => objective.id))
  if (objectiveIds.size !== level.objectives.length)
    errors.push('objectives: two objectives share an id')
  if (level.objectives.length === 0) errors.push('objectives: a level needs at least one objective')
  level.hints.forEach((hint, index) => {
    if (!objectiveIds.has(hint.objectiveId)) {
      errors.push(
        `hints[${index}].objectiveId: "${hint.objectiveId}" is not an objective of this level`,
      )
    }
  })
  for (const objective of level.objectives) {
    if (!level.hints.some((hint) => hint.objectiveId === objective.id)) {
      errors.push(`hints: objective "${objective.id}" has no hint`)
    }
  }
  // Card links in narration must name real cards.
  level.narration.forEach((step, index) => {
    for (const field of ['text', 'notYet'] as const) {
      const words = step[field]
      if (typeof words !== 'string') continue
      for (const segment of textSegments(words)) {
        if (segment.factCardId !== undefined && !knownFactCardIds.includes(segment.factCardId))
          errors.push(
            `narration[${index}].${field}: links to a fact card "${segment.factCardId}" that does not exist`,
          )
      }
    }
  })
  // So must those in what Professor Oktas says of the third star (ADR 0070).
  for (const field of ['hint', 'earned'] as const) {
    const words = level.stars.wellArchitected[field]
    if (words.trim() === '')
      errors.push(`stars.wellArchitected.${field}: expected Professor Oktas's words`)
    for (const segment of textSegments(words))
      if (segment.factCardId !== undefined && !knownFactCardIds.includes(segment.factCardId))
        errors.push(
          `stars.wellArchitected.${field}: links to a fact card "${segment.factCardId}" that does not exist`,
        )
  }
  // Every level's closing words are only true of a flight that completed it, so they come
  // after a step that waits for one, with nothing but steps to read in between (ADR 0071).
  const waits = level.narration.reduce(
    (last, step, index) => (step.advanceWhen.kind === 'acknowledged' ? last : index),
    -1,
  )
  if (
    level.narration.length > 0 &&
    (level.narration[waits]?.advanceWhen.kind !== 'level-complete' ||
      waits === level.narration.length - 1)
  )
    errors.push(
      'narration: the last step the player has to do something in must wait for "level-complete", with the closing words, to be acknowledged, after it',
    )
  // "Not yet" words are shown after a flight that fell short, so only a step that waits
  // for a flight of a particular scene (a predicate), or for the level to be complete, can
  // have them (ADR 0031).
  level.narration.forEach((step, index) => {
    if (step.notYet === undefined) return
    if (typeof step.notYet !== 'string' || step.notYet.trim() === '')
      errors.push(`narration[${index}].notYet: expected the narrator's words`)
    const { advanceWhen } = step
    if (
      advanceWhen.kind !== 'level-complete' &&
      (advanceWhen.kind !== 'run-finished' || advanceWhen.predicate === undefined)
    )
      errors.push(
        `narration[${index}].notYet: only a step that waits for a flight with a predicate, or for the level to be complete, can say "not yet"`,
      )
  })

  checkProfessor(level, errors)
  checkTour(level, errors)
  checkGreeting(level, errors)
  level.narration.forEach((step, index) => {
    const { advanceWhen } = step
    if (
      advanceWhen.kind === 'window-closed' &&
      !(GAME_WINDOWS as readonly string[]).includes(advanceWhen.window)
    )
      errors.push(
        `narration[${index}].advanceWhen.window: expected one of ${GAME_WINDOWS.join(', ')}`,
      )
    if (step.ifGotIn !== undefined) {
      const attackers = level.population.filter((kite) => kite.kind === 'hostile')
      if (
        !Array.isArray(step.ifGotIn) ||
        step.ifGotIn.length === 0 ||
        !step.ifGotIn.every((id) => attackers.some((kite) => kite.id === id))
      )
        errors.push(`narration[${index}].ifGotIn: expected the ids of red kites in the population`)
      if (advanceWhen.kind !== 'acknowledged' || index === level.narration.length - 1)
        errors.push(
          `narration[${index}].ifGotIn: only a step to read, with another after it, can be passed over`,
        )
    }
    if (
      advanceWhen.kind === 'card-opened' &&
      ![level.initialScene, level.referenceSolution].some((scene) =>
        [...scene.resources, ...scene.subnets, ...scene.securityGroups].some(
          (each) => each.id === advanceWhen.subjectId,
        ),
      )
    )
      errors.push(
        `narration[${index}].advanceWhen.subjectId: there is nothing called "${advanceWhen.subjectId}" to open`,
      )
  })

  level.factCards.forEach((id, index) => {
    if (!knownFactCardIds.includes(id))
      errors.push(`factCards[${index}]: there is no fact card "${id}"`)
  })
  // The links hidden where only a careful reader goes (ADR 0074).
  const hiding: [string, string | undefined][] = [
    ['footnote', level.footnote],
    ['aside', level.aside],
    ...level.hints.map((hint, index): [string, string] => [
      `hints[${index}].nearAnswer`,
      hint.nearAnswer,
    ]),
  ]
  for (const [field, words] of hiding)
    for (const segment of textSegments(words ?? ''))
      if (segment.factCardId !== undefined && !knownFactCardIds.includes(segment.factCardId))
        errors.push(`${field}: links to a fact card "${segment.factCardId}" that does not exist`)
  level.logCards?.forEach((entry, index) => {
    if (!knownFactCardIds.includes(entry.factCardId))
      errors.push(`logCards[${index}].factCardId: there is no fact card "${entry.factCardId}"`)
    if (!level.population.some((kite) => kite.id === entry.kiteId))
      errors.push(`logCards[${index}].kiteId: there is no Cloudling "${entry.kiteId}"`)
    if (typeof entry.text !== 'string' || entry.text.trim() === '')
      errors.push(`logCards[${index}].text: expected the words of the link`)
  })
  if (level.guidance === 'full' && level.narration.length === 0) {
    errors.push('narration: a fully guided level needs narrator steps')
  }

  // Pulse keys name a card section and something the level actually contains.
  const known = new Set<string>()
  const scenes = [level.initialScene, level.referenceSolution]
  for (const scene of scenes) {
    for (const item of [
      ...scene.resources,
      ...scene.securityGroups,
      ...scene.routeTables,
      ...scene.networkAcls,
      ...scene.subnets,
    ])
      known.add(item.id)
  }
  for (const entry of level.palette) {
    known.add(entry.resource.id)
    for (const group of entry.securityGroups ?? []) known.add(group.id)
  }
  level.narration.forEach((step, index) => {
    if (step.pulse === undefined) return
    if (!Array.isArray(step.pulse) || step.pulse.length === 0) {
      errors.push(`narration[${index}].pulse: expected a list of card sections`)
      return
    }
    for (const key of step.pulse) {
      const [section, id] = typeof key === 'string' ? key.split(':') : []
      if (!(PULSE_SECTIONS as readonly string[]).includes(section ?? '') || !id || !known.has(id))
        errors.push(
          `narration[${index}].pulse: "${String(key)}" is not <section>:<id> with a known section and id`,
        )
    }
  })

  return errors
}

/**
 * The night's pipeline (Level 11): the approving Cloudling must exist and write to a
 * bucket, each night must start at a narrator step, and its uploads and failures must
 * fit inside it, naming functions the reference solution has.
 */
function checkPipeline(level: Level, errors: string[]): void {
  const pipeline = level.pipeline
  if (pipeline === undefined) return
  if (!isObject(pipeline) || !Array.isArray(pipeline.nights)) {
    errors.push('pipeline: expected { sourceKiteId, nights }')
    return
  }
  const source = level.population.find((kite) => kite.id === pipeline.sourceKiteId)
  const bucketId = source?.backendCall?.destinationId
  if (!source || source.backendCall?.action !== 's3:Write')
    errors.push('pipeline.sourceKiteId: expected a kite whose backendCall is an s3:Write')
  else if (
    !level.referenceSolution.resources.some(
      (resource) => resource.id === bucketId && resource.kind === 's3-bucket',
    )
  )
    errors.push('pipeline: the approving kite must write to a bucket in the reference solution')
  const whole = (value: unknown, least: number) =>
    typeof value === 'number' && Number.isInteger(value) && value >= least
  let previousStep = -1
  pipeline.nights.forEach((night: unknown, index) => {
    const path = `pipeline.nights[${index}]`
    if (!isObject(night)) {
      errors.push(`${path}: expected { fromStep, ticks, uploads, failures }`)
      return
    }
    const step = level.narration.findIndex((each) => each.id === night.fromStep)
    if (step < 0)
      errors.push(`${path}.fromStep: "${String(night.fromStep)}" is not a narrator step`)
    else if (step <= previousStep) errors.push(`${path}.fromStep: nights must follow the narration`)
    previousStep = Math.max(previousStep, step)
    // Up to a day: Level 11's night runs from 22:00 for eight hours and a bit.
    if (!whole(night.ticks, 1) || Number(night.ticks) > 1440)
      errors.push(`${path}.ticks: expected a whole number from 1 to 1440 (a day of minutes)`)
    if (
      night.startsAt !== undefined &&
      !(typeof night.startsAt === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(night.startsAt))
    )
      errors.push(`${path}.startsAt: expected a clock time, "22:00"`)
    const ticks = Number(night.ticks)
    if (!Array.isArray(night.uploads) || night.uploads.length === 0)
      errors.push(`${path}.uploads: expected at least one batch`)
    else
      night.uploads.forEach((batch: unknown, batchIndex) => {
        if (
          !isObject(batch) ||
          !whole(batch.atTick, 0) ||
          Number(batch.atTick) >= ticks ||
          !whole(batch.count, 1) ||
          typeof batch.label !== 'string' ||
          (batch.perTick !== undefined && !whole(batch.perTick, 1)) ||
          // Spread over the minutes, the last frame must still arrive inside the night.
          Number(batch.atTick) +
            (batch.perTick === undefined
              ? 0
              : Math.ceil(Number(batch.count) / Number(batch.perTick)) - 1) >=
            ticks
        )
          errors.push(
            `${path}.uploads[${batchIndex}]: expected { atTick, count (at least 1), label, perTick (optional, at least 1) }, every frame arriving inside the night`,
          )
      })
    if (!Array.isArray(night.failures)) errors.push(`${path}.failures: expected a list`)
    else
      night.failures.forEach((failure: unknown, failureIndex) => {
        const fn = isObject(failure)
          ? level.referenceSolution.resources.find((each) => each.id === failure.functionId)
          : undefined
        if (
          !isObject(failure) ||
          fn?.kind !== 'lambda-function' ||
          !whole(failure.fromTick, 0) ||
          !whole(failure.toTick, 1) ||
          Number(failure.toTick) <= Number(failure.fromTick) ||
          Number(failure.toTick) > ticks
        )
          errors.push(
            `${path}.failures[${failureIndex}]: expected { functionId (a function in the reference solution), fromTick, toTick } inside the night`,
          )
      })
  })
}

/**
 * The crowd and the timeline: the crowd must head for a load balancer the level can
 * contain, every event must fit inside the run, and predicates about a crowd or a
 * surge need the level to have one.
 */
function checkCrowdAndEvents(level: Level, errors: string[]): void {
  const wholeNumber = (value: unknown, least: number) =>
    typeof value === 'number' && Number.isInteger(value) && value >= least
  const crowd = level.crowd
  if (crowd !== undefined) {
    if (!isObject(crowd)) {
      errors.push('crowd: expected { loadBalancerId, ip, kitesPerTick, ticks }')
      return
    }
    const loadBalancer = level.referenceSolution.resources.find(
      (resource) => resource.id === crowd.loadBalancerId,
    )
    if (loadBalancer?.kind !== 'load-balancer') {
      errors.push(
        `crowd.loadBalancerId: "${String(crowd.loadBalancerId)}" is not a load balancer in the reference solution`,
      )
    }
    if (
      typeof crowd.ip !== 'string' ||
      !DOCUMENTATION_RANGES.some((range) => safeContains(range, crowd.ip))
    ) {
      errors.push(`crowd.ip: expected an address in ${DOCUMENTATION_RANGES.join(', ')}`)
    }
    if (!wholeNumber(crowd.kitesPerTick, 1))
      errors.push('crowd.kitesPerTick: expected a whole number of at least 1')
    // A night with a clock plays fast through its quiet minutes (crowdPlayback.ts), so it
    // may run longer: Level 12's 18:00 to 01:00 is 420 minutes.
    const longest = crowd.startsAt === undefined ? 120 : 480
    if (!wholeNumber(crowd.ticks, 1) || crowd.ticks > longest)
      errors.push(
        `crowd.ticks: expected a whole number from 1 to ${longest}${crowd.startsAt === undefined ? ' (480 for a crowd with a clock, startsAt)' : ''}`,
      )
    if (crowd.onlyAsking !== undefined) {
      if (!wholeNumber(crowd.onlyAsking, 1) || crowd.onlyAsking > crowd.kitesPerTick)
        errors.push('crowd.onlyAsking: expected a whole number of the crowd, from 1')
      if (crowd.backendCall === undefined)
        errors.push('crowd.onlyAsking: the rest of the crowd has no backendCall to differ by')
      if (level.events.length > 0)
        errors.push('crowd.onlyAsking: only for a crowd that never changes, with no events')
    }
    if (crowd.startsAt !== undefined && !isClockTime(crowd.startsAt))
      errors.push('crowd.startsAt: expected a time of day like "18:00"')
    if (crowd.address !== undefined) {
      // The crowd asks for an address whose record points at its load balancer (Level 12).
      const zone = level.referenceSolution.resources.find(
        (resource) => resource.id === crowd.address?.zoneId,
      )
      const record =
        zone?.kind === 'route53-zone'
          ? zone.records.find((each) => each.name === crowd.address?.name)
          : undefined
      if (record?.targetId !== crowd.loadBalancerId)
        errors.push(
          `crowd.address: expected a record in a hosted zone of the reference solution that points at "${crowd.loadBalancerId}"`,
        )
    }
  }
  // The crowd's anonymous Cloudlings (ADR 0057): looks, as a kite's, for a crowd to wear.
  const crowdLooks: unknown = level.crowdLooks
  if (crowdLooks !== undefined) {
    if (crowd === undefined) errors.push('crowdLooks: the level has no crowd to give them to')
    if (!Array.isArray(crowdLooks) || crowdLooks.length === 0)
      errors.push('crowdLooks: expected a list of looks')
    else
      crowdLooks.forEach((look, index) => {
        if (!isLook(look)) errors.push(`crowdLooks[${index}]: ${LOOK_RULE}`)
      })
  }

  let eventsValid = true
  level.events.forEach((event: unknown, index) => {
    const path = `events[${index}]`
    const kinds = [
      'crowd-surge',
      'crowd-arrives',
      'crowd-leaves',
      'az-failure',
      'app-failure',
      'spot-reclaim',
    ]
    if (!isObject(event) || !kinds.includes(String(event.kind))) {
      errors.push(
        `${path}.kind: expected "crowd-surge", "crowd-arrives", "crowd-leaves", "az-failure", "app-failure" or "spot-reclaim"`,
      )
      eventsValid = false
      return
    }
    if (crowd === undefined) {
      const what: Record<string, string> = {
        'crowd-surge': 'crowd surge',
        'az-failure': 'Availability Zone failure',
        'app-failure': 'application failure',
        'spot-reclaim': 'Spot reclaim',
      }
      errors.push(
        `${path}: a ${what[String(event.kind)] ?? 'crowd wave'} needs the level to have a crowd`,
      )
      eventsValid = false
      return
    }
    if (event.kind === 'app-failure') {
      // The application behind the crowd's load balancer fails during the run (Level 12).
      if (!wholeNumber(event.atTick, 1) || Number(event.atTick) >= crowd.ticks) {
        errors.push(`${path}.atTick: expected a tick from 1 to ${crowd.ticks - 1}`)
        eventsValid = false
      }
      if (
        event.untilTick !== undefined &&
        (!wholeNumber(event.untilTick, Number(event.atTick) + 1) ||
          Number(event.untilTick) > crowd.ticks)
      ) {
        errors.push(`${path}.untilTick: expected a tick after atTick, at most ${crowd.ticks}`)
        eventsValid = false
      }
      const target = level.referenceSolution.resources.find(
        (resource) => resource.id === event.loadBalancerId,
      )
      if (target?.kind !== 'load-balancer') {
        errors.push(`${path}.loadBalancerId: expected a load balancer in the reference solution`)
        eventsValid = false
      }
      return
    }
    if (event.kind === 'spot-reclaim') {
      // AWS takes the Spot capacity back for a while, within the run (Level 12).
      if (!wholeNumber(event.atTick, 1) || !wholeNumber(event.ticks, 1)) {
        errors.push(`${path}: expected whole numbers atTick (from 1) and ticks (from 1)`)
        eventsValid = false
      } else if (Number(event.atTick) + Number(event.ticks) > crowd.ticks) {
        errors.push(
          `${path}: the reclaim must be over by the end of the run at tick ${crowd.ticks}`,
        )
        eventsValid = false
      }
      return
    }
    if (event.kind === 'az-failure') {
      // An outage of one zone the level actually has, during the run.
      if (!wholeNumber(event.atTick, 1) || Number(event.atTick) >= crowd.ticks) {
        errors.push(
          `${path}.atTick: expected a tick from 1 to ${crowd.ticks - 1}, so the player sees the sky working first`,
        )
        eventsValid = false
      }
      const zones = new Set(level.initialScene.subnets.map((subnet) => subnet.availabilityZone))
      if (!zones.has(event.zone as 'a' | 'b')) {
        errors.push(`${path}.zone: expected an Availability Zone the level has`)
        eventsValid = false
      }
      if (zones.size < 2) {
        errors.push(`${path}: an Availability Zone failure needs a level with two zones`)
        eventsValid = false
      }
      return
    }
    if (event.kind !== 'crowd-surge') {
      // A wave of Cloudlings who arrive or leave.
      if (!wholeNumber(event.atTick, 0) || Number(event.atTick) >= crowd.ticks) {
        errors.push(`${path}.atTick: expected a tick from 0 to ${crowd.ticks - 1}`)
        eventsValid = false
      }
      if (!wholeNumber(event.cloudlings, 1)) {
        errors.push(`${path}.cloudlings: expected a whole number of at least 1`)
        eventsValid = false
      }
      return
    }
    for (const field of ['atTick', 'rampTicks'] as const) {
      if (!wholeNumber(event[field], 0)) errors.push(`${path}.${field}: expected a whole number`)
    }
    if (!wholeNumber(event.holdTicks, 1))
      errors.push(`${path}.holdTicks: expected a whole number of at least 1`)
    if (!wholeNumber(event.peakKitesPerTick, crowd.kitesPerTick + 1)) {
      errors.push(`${path}.peakKitesPerTick: expected more than the usual ${crowd.kitesPerTick}`)
    }
    const surge = event as unknown as CrowdSurge
    if (surgeWindow(surge).last >= crowd.ticks) {
      errors.push(`${path}: the surge must be over before the run ends at tick ${crowd.ticks}`)
    }
  })

  // Waves: nobody leaves who has not come, and the ground has room for everyone.
  if (crowd !== undefined && isObject(crowd) && eventsValid && wholeNumber(crowd.ticks, 1)) {
    for (let tick = 0; tick < crowd.ticks; tick++) {
      let size = crowd.kitesPerTick
      for (const event of level.events) {
        if (event.kind !== 'crowd-arrives' && event.kind !== 'crowd-leaves') continue
        if (event.atTick > tick) continue
        size += event.kind === 'crowd-arrives' ? event.cloudlings : -event.cloudlings
      }
      if (size < crowd.kitesPerTick) {
        errors.push(
          `events: at tick ${tick} more Cloudlings have left than arrived (the usual ${crowd.kitesPerTick} always stay)`,
        )
        break
      }
    }
    const biggest = Math.max(...crowdTimeline(crowd, level.events).map((moment) => moment.kites))
    if (biggest > MAX_CROWD) {
      errors.push(
        `events: the crowd reaches ${biggest} Cloudlings, but the ground has room for ${MAX_CROWD}`,
      )
    }
  }

  const predicates = [
    ...level.objectives.map((objective) => objective.predicate),
    ...level.stars.wellArchitected.predicates,
  ]
  const crowdPredicates = predicates.filter((predicate) => predicate.kind.startsWith('crowd-'))
  if (crowdPredicates.length > 0 && crowd === undefined) {
    errors.push('objectives: predicates about a crowd need the level to have a crowd')
  }
  const aboutSurge = crowdPredicates.some(
    (predicate) => predicate.kind === 'crowd-delivered-at-least' && predicate.during === 'surge',
  )
  if (aboutSurge && !level.events.some((event) => event.kind === 'crowd-surge')) {
    errors.push(
      'objectives: a predicate counts kites "during the surge", but the level has no crowd surge',
    )
  }
  const aboutQuietStart = crowdPredicates.some(
    (predicate) => predicate.kind === 'crowd-quiet-cpu-at-least',
  )
  if (aboutQuietStart && crowd !== undefined && isObject(crowd) && eventsValid) {
    const moments = crowdTimeline(crowd, level.events)
    if (moments.length === 0 || moments[0]!.surge || !moments.some((moment) => moment.surge)) {
      errors.push(
        'objectives: a predicate about the quiet start needs a crowd that is usual at first and grows later',
      )
    }
  }
}

/** The sides' own looks and the costume overlays, which no Cloudling's look may take. */
const RESERVED_LOOKS = ['friendly', 'hostile', 'operator', 'hood-down', 'costume']
const LOOK_RULE = `expected a look: lower-case words joined by hyphens ("lena", "virginia-1"), not ${RESERVED_LOOKS.join(', ')}`

/**
 * A Cloudling's look (ADR 0057): the middle of its pictures' ids, `cloudling.lena.idle`.
 * Whether the pictures exist is the art's business (tests/game/art.test.ts), not the level's.
 */
function isLook(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) &&
    !RESERVED_LOOKS.includes(value)
  )
}

/** A time of day on a 24-hour clock, "18:00". */
function isClockTime(value: unknown): boolean {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

/**
 * The preview's viewers (Level 12): they ask for an address in a hosted zone of the
 * reference solution, for files with a size and a share of the views, from a
 * documentation address, at a number of views a minute from given ticks.
 */
function checkAudience(level: Level, errors: string[]): void {
  const audience: unknown = level.audience
  if (audience === undefined) return
  if (!isObject(audience)) {
    errors.push('audience: expected { zoneId, address, ip, files, views }')
    return
  }
  const zone = level.referenceSolution.resources.find((resource) => resource.id === audience.zoneId)
  if (
    zone?.kind !== 'route53-zone' ||
    !zone.records.some((record) => record.name === audience.address)
  )
    errors.push('audience.address: expected a record in a hosted zone of the reference solution')
  if (
    typeof audience.ip !== 'string' ||
    !DOCUMENTATION_RANGES.some((range) => safeContains(range, String(audience.ip)))
  )
    errors.push(`audience.ip: expected an address in ${DOCUMENTATION_RANGES.join(', ')}`)
  const files: unknown = audience.files
  if (!Array.isArray(files) || files.length === 0) {
    errors.push('audience.files: expected at least one file')
  } else {
    files.forEach((file: unknown, index) => {
      const ok =
        isObject(file) &&
        typeof file.name === 'string' &&
        file.name !== '' &&
        typeof file.megabytes === 'number' &&
        file.megabytes > 0 &&
        typeof file.share === 'number' &&
        file.share > 0
      if (!ok)
        errors.push(
          `audience.files[${index}]: expected { name, megabytes, share }, sizes and shares above 0`,
        )
    })
  }
  const views: unknown = audience.views
  const ticks = level.crowd?.ticks ?? 1
  if (!Array.isArray(views) || views.length === 0) {
    errors.push('audience.views: expected at least one { fromTick, perTick }')
  } else {
    views.forEach((step: unknown, index) => {
      const ok =
        isObject(step) &&
        Number.isInteger(step.fromTick) &&
        Number(step.fromTick) >= 0 &&
        Number(step.fromTick) < ticks &&
        Number.isInteger(step.perTick) &&
        Number(step.perTick) >= 0
      if (!ok)
        errors.push(
          `audience.views[${index}]: expected whole numbers, fromTick from 0 to ${ticks - 1} and perTick from 0`,
        )
    })
  }
}

function safeContains(range: string, ip: string): boolean {
  try {
    return cidrContains(range, ip)
  } catch {
    return false
  }
}

/**
 * What Professor Oktas says large (ADR 0072): something at every stop, only things the screen
 * has lit, and in a pose he has.
 */
function checkTourStop(level: Level, stop: TourStop, where: string, errors: string[]): void {
  const lights = new Set<string>([
    ...TOUR_LIGHTS,
    ...level.initialScene.subnets.map((subnet) => `subnet:${subnet.id}`),
    ...level.initialScene.resources.map((resource) => `cloud:${resource.id}`),
  ])
  if (level.crowd === undefined && level.pipeline === undefined) lights.delete('station')
  if (typeof stop.says !== 'string' || stop.says.trim() === '')
    errors.push(`${where}.says: expected Professor Oktas's words`)
  if (!Array.isArray(stop.light)) errors.push(`${where}.light: expected a list`)
  else
    for (const light of stop.light)
      if (!lights.has(light)) errors.push(`${where}.light: there is no "${light}" to light`)
  if (stop.pose !== undefined && !(TOUR_POSES as readonly string[]).includes(stop.pose))
    errors.push(`${where}.pose: expected one of ${TOUR_POSES.join(', ')}`)
}

/** What he says to a player new to the level's Region (ADR 0076). */
function checkGreeting(level: Level, errors: string[]): void {
  const { greeting } = level
  if (greeting === undefined) return
  if (!Array.isArray(greeting) || greeting.length === 0) {
    errors.push('greeting: expected a list of what Professor Oktas says, one thing at least')
    return
  }
  if (level.tour !== undefined)
    errors.push('greeting: a level with a tour has no greeting too: he welcomes the player in it')
  greeting.forEach((stop, index) => checkTourStop(level, stop, `greeting[${index}]`, errors))
}

/**
 * Professor Oktas's tour (ADR 0072): his opening, one stop for each of the narrator's first
 * steps in order, and his goodbye at the next.
 */
function checkTour(level: Level, errors: string[]): void {
  const { tour } = level
  if (tour === undefined) return
  if (
    !isObject(tour) ||
    !Array.isArray(tour.opening) ||
    !Array.isArray(tour.steps) ||
    !isObject(tour.farewell) ||
    tour.opening.length === 0
  ) {
    errors.push('tour: expected { opening (at least one stop), steps, farewell }')
    return
  }
  const check = (stop: TourStop, where: string) => checkTourStop(level, stop, where, errors)
  if (tour.arrival !== undefined) check(tour.arrival, 'tour.arrival')
  tour.opening.forEach((stop, index) => check(stop, `tour.opening[${index}]`))
  const stops = [...tour.steps, tour.farewell]
  stops.forEach((stop, index) => {
    const where = index < tour.steps.length ? `tour.steps[${index}]` : 'tour.farewell'
    check(stop, where)
    if (level.narration[index]?.id !== stop.step)
      errors.push(
        `${where}.step: expected "${String(level.narration[index]?.id)}", the narrator's step ${index + 1}: he goes with the player from the first, missing none`,
      )
  })
}

/**
 * Professor Oktas's lines (ADR 0047). He can be asked on every step that waits for the
 * scene, and only there: one line for each part of the step's goal. Where he tells or
 * points, every part has a nudge; where he asks, none does. A goal of several parts says
 * what each part is once it's done, to follow "So you've".
 */
function checkProfessor(level: Level, errors: string[]): void {
  const tone = level.professor
  level.narration.forEach((step, index) => {
    const path = `narration[${index}].professor`
    const lines: unknown = step.professor
    if (step.advanceWhen.kind !== 'scene') {
      if (lines !== undefined)
        errors.push(`${path}: only a step that waits for the scene has the professor's lines`)
      return
    }
    const parts = goalParts(step.advanceWhen.predicate).length
    if (lines === undefined) {
      if (tone !== 'asks')
        errors.push(`${path}: where he ${tone}, a step needs a line for each part of its goal`)
      else if (parts > 1)
        errors.push(`${path}: a goal in ${parts} parts needs a line for each, to say what's done`)
      return
    }
    if (!Array.isArray(lines) || lines.length !== parts) {
      errors.push(`${path}: expected ${parts} line(s), one for each part of the goal`)
      return
    }
    lines.forEach((line: unknown, part) => {
      const at = `${path}[${part}]`
      if (!isObject(line)) {
        errors.push(`${at}: expected an object`)
        return
      }
      const done = line.done
      if (parts > 1 || done !== undefined) {
        // No commas inside a line: his list of what's done is joined with commas.
        if (
          typeof done !== 'string' ||
          !/^[a-z]/.test(done) ||
          done.includes(',') ||
          /[.!?]$/.test(done) ||
          done.length > MAX_DONE_LENGTH
        )
          errors.push(
            `${at}.done: expected what's done, to follow "So you've": lower case, no commas or full stop, at most ${MAX_DONE_LENGTH} characters`,
          )
      }
      const nudge = line.nudge
      if (tone === 'asks') {
        if (nudge !== undefined) errors.push(`${at}.nudge: where he asks, he doesn't nudge`)
        return
      }
      if (typeof nudge !== 'string' || !/^[A-Z]/.test(nudge) || !/[.?]$/.test(nudge))
        errors.push(`${at}.nudge: expected a sentence`)
      else if (
        tone === 'points' &&
        (!nudge.startsWith('Check ') || nudge.length > MAX_POINTER_LENGTH)
      )
        errors.push(
          `${at}.nudge: where he points, a nudge starts "Check" and is at most ${MAX_POINTER_LENGTH} characters`,
        )
    })
  })
}
