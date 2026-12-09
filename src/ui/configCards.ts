// Config cards: the encyclopedia-style label card that opens when the player
// clicks a cloud or a subnet. Only the options the engine models appear.
// A card never changes the scene itself: every control calls `actions.edit`
// with one of the pure edits from the game layer.

import {
  clockAt,
  evaluateIdentityPolicy,
  findResourceOfKind,
  isPublicSubnet,
  PORT_OPTIONS,
  resourcesOfKind,
  securityGroupIdsOf,
  type CidrPeer,
  type NetworkAcl,
  type WafRule,
  LOWEST_RATE_LIMIT,
  ORDINARY_RATE,
  RATE_WINDOW_MINUTES,
  type PolicyStatement,
  type PortOption,
  type Resource,
  type Route,
  type RouteTarget,
  type Scene,
  type SecurityGroup,
  type SecurityGroupPeer,
  type ServiceAction,
  LAUNCH_TICKS,
  REQUESTS_PER_TICK,
  ENGINE_PORT,
  describePort,
  instanceCoins,
  type Ec2Instance,
} from '../engine'
import {
  addNetworkAclRule,
  addRoleStatement,
  keyUsers,
  mountedBy,
  addMountTarget,
  removeMountTarget,
  setCopiesDisk,
  setSharedFolder,
  setSignIn,
  signInsWith,
  replaceDatabaseWithEncryptedCopy,
  roleStatementProblem,
  setBucketEncryption,
  addSecurityGroupRule,
  networkAclRuleProblem,
  removeNetworkAclRule,
  setSubnetNetworkAcl,
  setWebAclRule,
  MAX_GROUP_SIZE,
  prefersReducedMotion,
  removeRoleStatement,
  removeRoute,
  removeSecurityGroupRule,
  setBlockPublicAccess,
  setDatabaseMultiAz,
  setGroupSettings,
  setGroupSubnets,
  setInstanceRole,
  setInstanceSize,
  setAlarm,
  setBucketNotification,
  setFunctionRole,
  setFunctionTable,
  setFunctionOutputBucket,
  setQueueRedrive,
  MAX_RECEIVE_CHOICES,
  setFunctionTrigger,
  setSubscribed,
  setListener,
  publicReadProblem,
  setPublicRead,
  setRoute,
  setTargetRegistered,
  setRecordTarget,
  setRecordFailover,
  setDistribution,
  distributionActions,
  setDistributionAccess,
  setGroupPurchase,
  type GameState,
} from '../game'
import { canTakeOut, populationAt, REGION_NAMES } from '../levels'
import { button, dropdown, h, type Option } from './dom'

export type CardSubject = { kind: 'resource'; id: string } | { kind: 'subnet'; id: string }

export type CardActions = {
  edit(change: (scene: Scene) => Scene): void
  close(): void
  openFactCard(id: string): void
  /** Asks to send a cloud back to the palette tray (the screen may ask the player to confirm first). */
  remove(resourceId: string): void
  /** The cloud whose removal is waiting for the player to confirm a warning, if any. */
  pendingRemoval: string | null
  confirmRemove(resourceId: string): void
  cancelRemove(): void
  /** Card sections the narrator is pointing at right now (`<section>:<id>`, ADR 0008). */
  pulse: readonly string[]
}

/**
 * Makes a section heading pulse when the narrator is asking for a change in that
 * section, until the step is done. With reduced motion it glows without moving.
 */
function attention<T extends Element | null>(element: T, actions: CardActions, key: string): T {
  if (element && actions.pulse.includes(key)) {
    element.classList.add('pulse')
    if (prefersReducedMotion()) element.classList.add('still')
  }
  return element
}

/** A labelled field whose label pulses when the narrator points at it (`<section>:<id>`). */
function pulsingField<T extends HTMLElement>(field: T, actions: CardActions, key: string): T {
  attention(field.firstElementChild, actions, key)
  return field
}

const NAMED_RANGES: Option<string>[] = [
  { value: '10.0.0.0/16', label: 'The VPC (10.0.0.0/16)' },
  { value: '192.0.2.0/24', label: '192.0.2.0/24' },
  { value: '198.51.100.0/24', label: '198.51.100.0/24' },
  { value: '203.0.113.0/24', label: '203.0.113.0/24' },
]

/**
 * The ranges a rule can name here: the fixed ones, plus the admin's own address (the
 * operator kite's) as it stands now (Level 9), so a rule can let in one address only.
 */
function rangesFor(state: GameState): Option<string>[] {
  const operators = populationAt(state.level, state.narrationIndex).filter(
    (kite) => kite.kind === 'operator',
  )
  return [
    ...NAMED_RANGES,
    ...operators.map((kite) => ({
      value: `${kite.ip}/32`,
      label: `The admin's address (${kite.ip}/32)`,
    })),
  ]
}

/** The clouds wearing a security group, by name. */
function wearersOf(scene: Scene, groupId: string): string[] {
  return (
    scene.resources
      .filter((resource) => securityGroupIdsOf(resource).includes(groupId))
      // An EFS file system wears its groups on its mount targets, as in AWS.
      .map((resource) =>
        resource.kind === 'efs-file-system'
          ? `the mount targets of ${resource.name}`
          : resource.name,
      )
  )
}

const listNames = (names: string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/**
 * A security group named as a source or destination says who wears it, so "alb-sg"
 * reads as "the load balancer's group" (ADR 0009).
 */
function describeGroup(scene: Scene, groupId: string): string {
  const name = scene.securityGroups.find((group) => group.id === groupId)?.name ?? '?'
  const wearers = wearersOf(scene, groupId)
  return `security group "${name}" (${wearers.length > 0 ? `worn by ${listNames(wearers)}` : 'worn by nothing yet'})`
}

/** How the destination dropdown names Amazon S3's AWS-managed prefix list. */
const S3_PREFIX_LIST_LABEL = 'Amazon S3 prefix list (pl-…, managed by AWS)'

function describePeer(scene: Scene, peer: SecurityGroupPeer): string {
  if (peer.kind === 'anywhere') return 'Anywhere (0.0.0.0/0)'
  if (peer.kind === 'cidr') return peer.cidr
  if (peer.kind === 'prefix-list') return S3_PREFIX_LIST_LABEL
  return describeGroup(scene, peer.securityGroupId)
}

/**
 * Decodes a dropdown value ('anywhere', 'cidr:<range>', 'prefix:s3' or 'sg:<id>') into a
 * rule peer.
 */
const valueToPeer = (value: string): SecurityGroupPeer =>
  value === 'anywhere'
    ? { kind: 'anywhere' }
    : value === 'prefix:s3'
      ? { kind: 'prefix-list', service: 's3' }
      : value.startsWith('cidr:')
        ? { kind: 'cidr', cidr: value.slice(5) }
        : { kind: 'security-group', securityGroupId: value.slice(3) }

function ruleList(
  items: { text: string; onRemove?: () => void; key: string }[],
  empty: string,
): HTMLElement {
  if (items.length === 0) return h('p', { class: 'empty', textContent: empty })
  return h(
    'ul',
    { class: 'rules' },
    ...items.map((item) =>
      h(
        'li',
        null,
        h('span', { textContent: item.text }),
        item.onRemove
          ? h('button', {
              type: 'button',
              class: 'remove',
              textContent: '×',
              onclick: item.onRemove,
              attrs: { 'aria-label': `Remove rule: ${item.text}`, 'data-focus-key': item.key },
            })
          : null,
      ),
    ),
  )
}

/** Pending choices in "add a rule" rows, kept across redraws so a dropdown does not snap back. */
const draft: Record<string, string> = {}
const pick = <T extends string>(key: string, fallback: T): T =>
  (draft[key] as T | undefined) ?? fallback

function securityGroupEditor(
  state: GameState,
  group: SecurityGroup,
  actions: CardActions,
): HTMLElement {
  const locked = state.level.lockedIds.includes(group.id)
  const section = h(
    'section',
    { class: 'card-section' },
    attention(
      h('h4', { textContent: `Security group "${group.name}"` }),
      actions,
      `security-group:${group.id}`,
    ),
  )
  // Who wears this group, and that a rule here applies to every one of them.
  const wearers = wearersOf(state.scene, group.id)
  section.append(
    h('p', {
      class: 'note worn-by',
      textContent:
        wearers.length === 0
          ? 'Worn by nothing yet.'
          : wearers.length === 1
            ? `Worn by ${wearers[0]}.`
            : `Worn by ${listNames(wearers)}. A rule you change here applies to every one of them.`,
    }),
  )
  if (locked) section.append(h('p', { class: 'locked-note', textContent: 'Locked in this level.' }))

  for (const direction of ['inbound', 'outbound'] as const) {
    const preposition = direction === 'inbound' ? 'from' : 'to'
    section.append(
      h('h5', {
        textContent:
          direction === 'inbound' ? 'Inbound rules (allow only)' : 'Outbound rules (allow only)',
      }),
      ruleList(
        group[direction].map((rule, index) => ({
          text: `${PORT_OPTIONS[rule.ports].label} ${preposition} ${describePeer(state.scene, rule.peer)}`,
          key: `${group.id}-${direction}-remove-${index}`,
          onRemove: locked
            ? undefined
            : () =>
                actions.edit((scene) => removeSecurityGroupRule(scene, group.id, direction, index)),
        })),
        direction === 'inbound'
          ? 'No inbound rules: everything inbound is refused.'
          : 'No outbound rules: nothing may be started from here.',
      ),
    )
    if (locked) continue

    const portKey = `${group.id}-${direction}-port`
    const peerKey = `${group.id}-${direction}-peer`
    const portOptions = (Object.keys(PORT_OPTIONS) as PortOption[]).map((option) => ({
      value: option,
      label: PORT_OPTIONS[option].label,
    }))
    const peerOptions: Option<string>[] = [
      { value: 'anywhere', label: 'Anywhere (0.0.0.0/0)' },
      ...rangesFor(state).map((range) => ({ value: `cidr:${range.value}`, label: range.label })),
      // A prefix list is a destination for outbound rules only here: nothing in these
      // levels starts a connection from S3 to an instance.
      ...(direction === 'outbound' &&
      state.scene.resources.some((resource) => resource.kind === 's3-bucket')
        ? [{ value: 'prefix:s3', label: S3_PREFIX_LIST_LABEL }]
        : []),
      ...state.scene.securityGroups
        .filter((other) => other.id !== group.id)
        .map((other) => ({
          value: `sg:${other.id}`,
          label: describeGroup(state.scene, other.id).replace(/^s/, 'S'),
        })),
    ]
    section.append(
      h(
        'div',
        { class: 'add-row' },
        dropdown(
          'Port',
          portOptions,
          pick<PortOption>(portKey, 'https'),
          (value) => (draft[portKey] = value),
          portKey,
        ),
        dropdown(
          direction === 'inbound' ? 'Source' : 'Destination',
          peerOptions,
          pick(peerKey, 'anywhere'),
          (value) => (draft[peerKey] = value),
          peerKey,
        ),
        button(
          'Add rule',
          () =>
            actions.edit((scene) =>
              addSecurityGroupRule(scene, group.id, direction, {
                ports: pick<PortOption>(portKey, 'https'),
                peer: valueToPeer(pick(peerKey, 'anywhere')),
              }),
            ),
          `${group.id}-${direction}-add`,
        ),
      ),
    )
  }
  return section
}

const DESTINATION_LABELS: Record<Route['destination'], string> = {
  internet: 'Internet (0.0.0.0/0)',
  s3: 'S3 (prefix list)',
  dynamodb: 'DynamoDB (prefix list)',
}

function describeTarget(scene: Scene, target: RouteTarget): string {
  if (target.kind === 'internet-gateway') return 'Internet Gateway'
  if (target.kind === 'gateway-endpoint')
    return `${target.service === 's3' ? 'S3' : 'DynamoDB'} gateway endpoint`
  return (
    scene.resources.find((resource) => resource.id === target.natGatewayId)?.name ??
    'NAT Gateway (missing)'
  )
}

function subnetCard(state: GameState, subnetId: string, actions: CardActions): HTMLElement[] {
  const { scene, level } = state
  const subnet = scene.subnets.find((candidate) => candidate.id === subnetId)
  const table = scene.routeTables.find((candidate) => candidate.id === subnet?.routeTableId)
  const acl = scene.networkAcls.find((candidate) => candidate.id === subnet?.networkAclId)
  if (!subnet || !table || !acl) return []
  const locked = level.lockedIds.includes(table.id)
  const sharedWith = scene.subnets
    .filter((other) => other.routeTableId === table.id)
    .map((other) => other.name)

  // Routes on offer: to the Internet Gateway if attached, to any NAT Gateway, and to
  // the gateway endpoints this level allows. A gateway endpoint is not a cloud to
  // place: in AWS, too, it shows up as a prefix-list route in the route table.
  const internet = 'Internet (0.0.0.0/0)'
  const routeOptions: (Option<string> & { route: Route })[] = [
    ...resourcesOfKind(scene, 'internet-gateway').map(() => ({
      value: 'igw',
      label: `${internet} → Internet Gateway`,
      route: { destination: 'internet', target: { kind: 'internet-gateway' } } as Route,
    })),
    ...resourcesOfKind(scene, 'nat-gateway').map((nat) => ({
      value: `nat:${nat.id}`,
      label: `${internet} → ${nat.name}`,
      route: {
        destination: 'internet',
        target: { kind: 'nat-gateway', natGatewayId: nat.id },
      } as Route,
    })),
    ...(level.gatewayEndpoints ?? []).map((service) => ({
      value: `endpoint:${service}`,
      label: `${DESTINATION_LABELS[service]} → ${describeTarget(scene, { kind: 'gateway-endpoint', service })}`,
      route: { destination: service, target: { kind: 'gateway-endpoint', service } } as Route,
    })),
  ]
  const routeKey = `${table.id}-route`
  const chosen = pick(routeKey, routeOptions[0]?.value ?? '')

  const routes = h(
    'section',
    { class: 'card-section' },
    attention(
      h('h4', { textContent: `Route table "${table.name}"` }),
      actions,
      `route-table:${table.id}`,
    ),
    h('p', { class: 'note', textContent: `Used by: ${sharedWith.join(', ')}.` }),
    locked ? h('p', { class: 'locked-note', textContent: 'Locked in this level.' }) : null,
    ruleList(
      [
        { text: `The VPC (${scene.vpc.cidr}) → local   (always present)`, key: 'local' },
        ...table.routes.map((route) => ({
          text: `${DESTINATION_LABELS[route.destination]} → ${describeTarget(scene, route.target)}`,
          key: `${table.id}-remove-${route.destination}`,
          onRemove: locked
            ? undefined
            : () => actions.edit((current) => removeRoute(current, table.id, route.destination)),
        })),
      ],
      '',
    ),
    locked
      ? null
      : routeOptions.length === 0
        ? h('p', {
            class: 'note',
            textContent: 'There is nothing to route to yet. Attach an Internet Gateway first.',
          })
        : h(
            'div',
            { class: 'add-row' },
            dropdown('Route', routeOptions, chosen, (value) => (draft[routeKey] = value), routeKey),
            button(
              'Add route',
              () => {
                const value = pick(routeKey, routeOptions[0].value)
                const option = routeOptions.find((candidate) => candidate.value === value)
                if (option) actions.edit((current) => setRoute(current, table.id, option.route))
              },
              `${table.id}-add-route`,
            ),
          ),
    button(
      'What is a route table?',
      () => actions.openFactCard('route-table'),
      'fact-route-table',
      'link',
    ),
  )

  const nacl = networkAclSection(state, subnet.id, acl, actions)

  // The header carries the same tint as the subnet in the sky: public or private, by its routes.
  const header = cardHeader(
    subnet.name,
    `${isPublicSubnet(scene, subnet) ? 'Public' : 'Private'} subnet · Availability Zone ${subnet.availabilityZone} · ${subnet.cidr}`,
    'subnet',
    actions,
  )
  header.classList.add(isPublicSubnet(scene, subnet) ? 'subnet-public' : 'subnet-private')
  return [header, routes, nacl]
}

/**
 * A subnet's network ACL: which one it uses (a dropdown when the VPC has more than one),
 * its numbered rules in the order they are read, and, for an ACL the player may change,
 * a row to add a rule in each direction (ADR 0016).
 */
function networkAclSection(
  state: GameState,
  subnetId: string,
  acl: NetworkAcl,
  actions: CardActions,
): HTMLElement {
  const { scene, level } = state
  const aclLocked = level.lockedIds.includes(acl.id)
  const usedBy = scene.subnets
    .filter((other) => other.networkAclId === acl.id)
    .map((other) => other.name)
  const section = h(
    'section',
    { class: 'card-section' },
    attention(
      h('h4', { textContent: `Network ACL "${acl.name}"` }),
      actions,
      `network-acl:${acl.id}`,
    ),
  )
  if (scene.networkAcls.length > 1 && !level.lockedIds.includes(subnetId)) {
    const choose = dropdown(
      'This subnet uses',
      scene.networkAcls.map((each) => ({
        value: each.id,
        label: each.isDefault ? `${each.name} (the default: allows everything)` : each.name,
      })),
      acl.id,
      (value) => actions.edit((current) => setSubnetNetworkAcl(current, subnetId, value)),
      `${subnetId}-network-acl`,
    )
    // The label pulses, not the whole field: a swelling dropdown spills out of the card.
    attention(choose.firstElementChild, actions, `subnet-network-acl:${subnetId}`)
    section.append(choose)
  }
  section.append(
    h('p', { class: 'note', textContent: `Used by: ${usedBy.join(', ')}.` }),
    h('p', {
      class: 'note',
      textContent: acl.isDefault
        ? 'The VPC’s default ACL allows everything, both ways. Read lowest number first; the first match decides.'
        : 'Read lowest number first; the first match decides, so a deny must come before the allow it is an exception to. Stateless: replies need their own rule. A custom ACL denies everything it has no rule for.',
    }),
  )
  if (aclLocked)
    section.append(h('p', { class: 'locked-note', textContent: 'Locked in this level.' }))

  for (const direction of ['inbound', 'outbound'] as const) {
    const preposition = direction === 'inbound' ? 'from' : 'to'
    section.append(
      h('h5', { textContent: direction === 'inbound' ? 'Inbound' : 'Outbound' }),
      ruleList(
        [
          ...[...acl[direction]]
            .sort((first, second) => first.number - second.number)
            .map((rule) => ({
              text: `${rule.number}: ${rule.action} ${PORT_OPTIONS[rule.ports].label} ${preposition} ${rule.peer.kind === 'anywhere' ? 'anywhere' : rule.peer.cidr}`,
              key: `${acl.id}-${direction}-remove-${rule.number}`,
              onRemove: aclLocked
                ? undefined
                : () =>
                    actions.edit((current) =>
                      removeNetworkAclRule(current, acl.id, direction, rule.number),
                    ),
            })),
          { text: '*: deny everything else', key: `${acl.id}-${direction}-star` },
        ],
        '',
      ),
    )
    if (aclLocked) continue

    // A new rule: its number (the player chooses it: the order is the lesson), allow or
    // deny, the ports, and where from or to.
    const key = (part: string) => `${acl.id}-${direction}-${part}`
    const numberInput = h('input', {
      type: 'number',
      min: '1',
      max: '32766',
      step: '1',
      value: pick(key('number'), ''),
      placeholder: 'e.g. 100',
      attrs: { 'data-focus-key': key('number'), 'aria-label': `New ${direction} rule number` },
    })
    const problem = h('p', { class: 'note rule-problem', attrs: { role: 'status' } })
    const add = button(
      'Add rule',
      () => {
        actions.edit((current) =>
          addNetworkAclRule(current, acl.id, direction, {
            number: Number(numberInput.value),
            action: pick<'allow' | 'deny'>(key('action'), 'allow'),
            ports: pick<PortOption>(key('port'), 'https'),
            peer: cidrPeerOf(pick(key('peer'), 'anywhere')),
          }),
        )
        draft[key('number')] = ''
      },
      key('add'),
    )
    const check = () => {
      const issue =
        numberInput.value === ''
          ? 'Give the rule a number first.'
          : networkAclRuleProblem(scene, acl.id, direction, Number(numberInput.value))
      problem.textContent = numberInput.value === '' ? '' : (issue ?? '')
      add.disabled = issue !== null
    }
    numberInput.oninput = () => {
      draft[key('number')] = numberInput.value
      check()
    }
    check()
    section.append(
      h(
        'div',
        { class: 'add-row' },
        h('label', { class: 'field' }, h('span', { textContent: 'Rule number' }), numberInput),
        dropdown<'allow' | 'deny'>(
          'Action',
          [
            { value: 'allow', label: 'Allow' },
            { value: 'deny', label: 'Deny' },
          ],
          pick<'allow' | 'deny'>(key('action'), 'allow'),
          (value) => (draft[key('action')] = value),
          key('action'),
        ),
        dropdown(
          'Port',
          (Object.keys(PORT_OPTIONS) as PortOption[]).map((option) => ({
            value: option,
            label: PORT_OPTIONS[option].label,
          })),
          pick<PortOption>(key('port'), 'https'),
          (value) => (draft[key('port')] = value),
          key('port'),
        ),
        dropdown(
          direction === 'inbound' ? 'Source' : 'Destination',
          [
            { value: 'anywhere', label: 'Anywhere (0.0.0.0/0)' },
            ...rangesFor(state).map((range) => ({
              value: `cidr:${range.value}`,
              label: range.label,
            })),
          ],
          pick(key('peer'), 'anywhere'),
          (value) => (draft[key('peer')] = value),
          key('peer'),
        ),
        add,
      ),
      problem,
    )
  }
  section.append(
    button(
      'What is a network ACL?',
      () => actions.openFactCard('network-acl'),
      'fact-nacl',
      'link',
    ),
  )
  return section
}

/** A network ACL rule's source or destination from a dropdown value: anywhere, or a range. */
function cidrPeerOf(value: string): CidrPeer {
  return value.startsWith('cidr:') ? { kind: 'cidr', cidr: value.slice(5) } : { kind: 'anywhere' }
}

function cardHeader(
  title: string,
  subtitle: string,
  factCardId: string,
  actions: CardActions,
): HTMLElement {
  return h(
    'header',
    { class: 'card-header' },
    h(
      'div',
      null,
      h('h3', { textContent: title }),
      h('p', { class: 'subtitle', textContent: subtitle }),
    ),
    h('button', {
      type: 'button',
      class: 'close',
      textContent: '×',
      onclick: actions.close,
      attrs: { 'aria-label': 'Close card', 'data-focus-key': 'card-close' },
    }),
    button('What is this?', () => actions.openFactCard(factCardId), 'card-fact', 'link'),
  )
}

const KIND_SUBTITLE: Record<Resource['kind'], string> = {
  'internet-gateway': 'The gate between the VPC and the internet',
  'nat-gateway': 'Outbound-only door for private subnets',
  'load-balancer': 'The front door: shares requests between targets',
  'ec2-instance': 'A virtual server',
  'auto-scaling-group': 'A fleet of instances that grows and shrinks',
  's3-bucket': 'Object storage, outside the VPC',
  'iam-role': 'Permissions a resource can wear',
  'rds-database': 'A managed relational database',
  'waf-web-acl': 'A web application firewall: it reads each request',
  'kms-key': 'A customer managed encryption key',
  'session-manager': 'Shell access with no open port, through Systems Manager',
  'ebs-volume': 'Block storage for one instance, in one zone',
  'efs-file-system': 'A shared file system for instances in every zone',
  'cognito-user-pool': 'Who may sign in: the studio’s user directory',
  'sns-topic': 'Publish once, deliver to every subscriber',
  'sqs-queue': 'Messages wait here until something receives them',
  'lambda-function': 'Code that runs on each event, outside the VPC',
  'dynamodb-table': 'A managed key-value table',
  'cloudwatch-alarm': 'Watches a metric and acts when it crosses a line',
  'route53-zone': 'DNS: the addresses visitors ask for, and where each leads',
  'cloudfront-distribution': 'Edge locations that serve files over HTTPS, near the viewers',
}

/**
 * A database's encryption at rest (docs/ENGINE.md, section 17). RDS sets it only when a
 * database is created, so the setting itself is greyed out; an encrypted copy replaces
 * the database instead, which is how AWS does it.
 */
function databaseEncryptionSection(
  state: GameState,
  database: Extract<Resource, { kind: 'rds-database' }>,
  actions: CardActions,
  locked: boolean,
): HTMLElement[] {
  const { scene } = state
  const keys = resourcesOfKind(scene, 'kms-key')
  const encryption = database.encryption
  const keyName = (keyId: string | null) =>
    keyId === null
      ? 'the AWS managed key aws/rds'
      : (keys.find((key) => key.id === keyId)?.name ?? keyId)
  const parts: HTMLElement[] = [
    attention(
      h('h5', { textContent: 'Encryption at rest' }),
      actions,
      `database-encryption:${database.id}`,
    ),
    h(
      'label',
      { class: 'check' },
      h('input', { type: 'checkbox', checked: encryption.kind === 'kms', disabled: true }),
      'Encrypted (set only when a database is created)',
    ),
    h('p', {
      class: 'note',
      textContent:
        encryption.kind === 'none'
          ? 'Created without encryption. RDS cannot encrypt a database in place: replace it with an encrypted copy.'
          : `Encrypted with ${keyName(encryption.keyId)}. RDS uses the key itself; the application needs no KMS permission.`,
    }),
  ]
  if (locked) return parts
  const choiceKey = `${database.id}-copy-key`
  const current = encryption.kind === 'kms' ? (encryption.keyId ?? 'aws-managed') : null
  const chosen = () => pick(choiceKey, 'aws-managed')
  const replace = button(
    'Replace with an encrypted copy',
    () => {
      const value = chosen()
      actions.edit((scene) =>
        replaceDatabaseWithEncryptedCopy(
          scene,
          database.id,
          value === 'aws-managed' ? null : value,
        ),
      )
    },
    `${database.id}-replace`,
  )
  const refresh = () => {
    replace.disabled = chosen() === current
  }
  refresh()
  parts.push(
    h(
      'div',
      { class: 'add-row' },
      dropdown(
        'Key for the copy',
        [
          { value: 'aws-managed', label: 'AWS managed key (aws/rds)' },
          ...keys.map((key) => ({ value: key.id, label: `${key.name} (customer managed)` })),
        ],
        chosen(),
        (value) => {
          draft[choiceKey] = value
          refresh()
        },
        choiceKey,
      ),
      replace,
    ),
    h('p', {
      class: 'note',
      textContent:
        'RDS snapshots the database, copies the snapshot with encryption on, restores a new database from the copy, and gives it the old name, so the application still connects to it. In AWS this takes a while, and writes wait.',
    }),
  )
  return parts
}

/** Short names for the services a pipeline card lists. */
const KIND_SHORT: Partial<Record<Resource['kind'], string>> = {
  'sns-topic': 'SNS topic',
  'sqs-queue': 'SQS queue',
  'lambda-function': 'Lambda function',
  'dynamodb-table': 'DynamoDB table',
}

// ---------------------------------------------------------------------------
// Level 12: the hosted zone, the distribution, the bucket's statement, Spot
// ---------------------------------------------------------------------------

const describeRecordTarget = (scene: Scene, id: string | null | undefined): string => {
  const target = id ? scene.resources.find((each) => each.id === id) : undefined
  if (!target) return 'nothing'
  if (target.kind === 'load-balancer') return `the load balancer ${target.name}`
  if (target.kind === 'cloudfront-distribution') return `the distribution ${target.name}`
  return target.name
}

/** A hosted zone's records: where each address leads, and its failover (ADR 0036). */
function zoneCardBody(
  scene: Scene,
  zone: Extract<Resource, { kind: 'route53-zone' }>,
  actions: CardActions,
  locked: boolean,
): HTMLElement[] {
  const loadBalancers = resourcesOfKind(scene, 'load-balancer')
  const distributions = resourcesOfKind(scene, 'cloudfront-distribution')
  const parts: HTMLElement[] = [
    h('p', {
      class: 'note',
      textContent: 'Global · outside the VPC and every Region, like IAM',
    }),
    h('p', {
      textContent: `The studio's DNS: the domain ${zone.name}, and a record for each address in it. Every kite asks Route 53 first, and goes where the record says. An alias record answers with an AWS resource.`,
    }),
  ]
  for (const record of zone.records) {
    const host = `${record.name}.${zone.name}`
    const target = dropdown(
      `${host}: alias target`,
      [
        { value: '', label: 'Nothing yet: the address answers nothing' },
        ...loadBalancers.map((each) => ({ value: each.id, label: `Load balancer ${each.name}` })),
        ...distributions.map((each) => ({
          value: each.id,
          label: `CloudFront distribution ${each.name}`,
        })),
      ],
      record.targetId ?? '',
      (value) =>
        actions.edit((current) =>
          setRecordTarget(current, zone.id, record.name, value === '' ? null : value),
        ),
      `record-${record.name}`,
      locked,
    )
    attention(target.firstElementChild, actions, `zone-records:${zone.id}`)
    parts.push(
      attention(h('h5', { textContent: host }), actions, `zone-records:${zone.id}`),
      target,
    )
    // Failover: offered once the record leads to a load balancer, whose health Route 53
    // can judge from its targets.
    const primary = loadBalancers.find((each) => each.id === record.targetId)
    if (primary || record.failoverTargetId) {
      const secondary = distributions.find((each) => each.id === record.failoverTargetId)
      const pagesOf = (distributionId: string): string[] => {
        const distribution = distributions.find((each) => each.id === distributionId)
        const bucket = scene.resources.find((each) => each.id === distribution?.originBucketId)
        return bucket?.kind === 's3-bucket'
          ? (bucket.files ?? []).filter((file) => file.endsWith('.html'))
          : []
      }
      const failover = dropdown(
        'Failover (secondary)',
        [
          { value: '', label: 'None: a simple record' },
          ...distributions.flatMap((each) =>
            pagesOf(each.id).map((page) => ({
              value: `${each.id}|${page}`,
              label: `${each.name}, serving ${page}`,
            })),
          ),
        ],
        secondary && record.failoverPage ? `${secondary.id}|${record.failoverPage}` : '',
        (value) => {
          const [distributionId, page] = value.split('|')
          actions.edit((current) =>
            setRecordFailover(
              current,
              zone.id,
              record.name,
              distributionId && page ? { distributionId, page } : null,
            ),
          )
        },
        `record-${record.name}-failover`,
        locked,
      )
      attention(failover.firstElementChild, actions, `zone-failover:${zone.id}`)
      parts.push(
        failover,
        h('p', {
          class: 'note',
          textContent:
            secondary && record.failoverPage
              ? `Route 53 answers with ${describeRecordTarget(scene, record.targetId)} while it has at least one healthy target (the alias evaluates target health), and with ${secondary.name}, serving ${record.failoverPage}, while it hasn't.`
              : `A simple alias: if ${describeRecordTarget(scene, record.targetId)} has no healthy targets, Route 53 still answers with it, and visitors get an error.`,
        }),
      )
    }
  }
  return parts
}

/** A CloudFront distribution: its origin, origin access control and root object. */
function distributionCardBody(
  state: GameState,
  distribution: Extract<Resource, { kind: 'cloudfront-distribution' }>,
  actions: CardActions,
  locked: boolean,
): HTMLElement[] {
  const { scene } = state
  const buckets = resourcesOfKind(scene, 's3-bucket')
  const origin = buckets.find((each) => each.id === distribution.originBucketId)
  const originField = dropdown(
    'Origin',
    [
      { value: '', label: 'None yet' },
      ...buckets.map((each) => ({ value: each.id, label: `S3 bucket ${each.name}` })),
    ],
    distribution.originBucketId ?? '',
    (value) =>
      actions.edit((current) =>
        setDistribution(current, distribution.id, { originBucketId: value === '' ? null : value }),
      ),
    'distribution-origin',
    locked,
  )
  attention(originField.firstElementChild, actions, `distribution-origin:${distribution.id}`)
  const accessBox = h('input', {
    type: 'checkbox',
    checked: distribution.originAccessControl,
    disabled: locked,
    attrs: { 'data-focus-key': 'distribution-oac' },
  })
  accessBox.onchange = () =>
    actions.edit((current) =>
      setDistribution(current, distribution.id, { originAccessControl: accessBox.checked }),
    )
  const rootField = dropdown(
    'Default root object',
    [
      { value: '', label: 'None: a request for the address itself asks S3 for a list' },
      ...(origin?.files ?? []).map((file) => ({ value: file, label: file })),
    ],
    distribution.defaultRootObject ?? '',
    (value) =>
      actions.edit((current) =>
        setDistribution(current, distribution.id, {
          defaultRootObject: value === '' ? null : value,
        }),
      ),
    'distribution-root',
    locked,
  )
  attention(rootField.firstElementChild, actions, `distribution-root:${distribution.id}`)
  const parts: HTMLElement[] = [
    h('p', {
      class: 'note',
      textContent: 'Global · edge locations around the world · viewers always use HTTPS',
    }),
    h('p', {
      textContent:
        'The nearest edge location answers each viewer and keeps a copy of what it serves, so the origin is asked for each file once per edge location, not once per viewer.',
    }),
    originField,
    attention(
      h(
        'label',
        { class: 'check' },
        accessBox,
        'Origin access control: sign requests to the bucket as this distribution',
      ),
      actions,
      `distribution-access:${distribution.id}`,
    ),
    h('p', {
      class: 'note',
      textContent: distribution.originAccessControl
        ? `The bucket can stay private: its policy must allow ${distribution.name}. Open ${origin ? origin.name : 'the bucket'}’s card to add that.`
        : 'Without it, CloudFront asks the bucket as anyone, and a private bucket refuses.',
    }),
    rootField,
    h('p', {
      class: 'note',
      textContent:
        distribution.defaultRootObject === null
          ? 'With no default root object, a request for the address itself goes to the bucket as a request to list it.'
          : `A request for the address itself gets ${distribution.defaultRootObject}.`,
    }),
  ]
  const audience = state.lastRunIsCurrent ? (state.lastRun?.audience ?? null) : null
  if (audience && audience.views > 0)
    parts.push(
      h('p', {
        class: 'note',
        textContent: `Last night: ${audience.delivered.toLocaleString('en-GB')} views of ${audience.views.toLocaleString('en-GB')} served from the edge, ${audience.terabytes} TB in all; the bucket was asked ${audience.originRequests} times.`,
      }),
    )
  return parts
}

/**
 * A bucket's statements for CloudFront distributions (origin access control), and the
 * files it holds. Shown only where a distribution is in the sky or named in the policy.
 */
function distributionStatementSection(
  scene: Scene,
  bucket: Extract<Resource, { kind: 's3-bucket' }>,
  actions: CardActions,
  locked: boolean,
): HTMLElement[] {
  const named = new Set(
    bucket.policy.flatMap((statement) =>
      statement.principal.kind === 'distribution' ? [statement.principal.distributionId] : [],
    ),
  )
  const distributions = resourcesOfKind(scene, 'cloudfront-distribution').filter(
    (each) => each.originBucketId === bucket.id || named.has(each.id),
  )
  const parts: HTMLElement[] = []
  if (distributions.length > 0) {
    parts.push(
      attention(
        h('h5', { textContent: 'Bucket policy: CloudFront' }),
        actions,
        `bucket-policy:${bucket.id}`,
      ),
    )
    for (const distribution of distributions) {
      const allowed = distributionActions(scene, bucket.id, distribution.id)
      const box = (action: 's3:Read' | 's3:List', label: string) => {
        const input = h('input', {
          type: 'checkbox',
          checked: allowed.includes(action),
          disabled: locked,
          attrs: { 'data-focus-key': `cdn-${action}-${distribution.id}` },
        })
        input.onchange = () =>
          actions.edit((current) =>
            setDistributionAccess(
              current,
              bucket.id,
              distribution.id,
              input.checked ? [...allowed, action] : allowed.filter((each) => each !== action),
            ),
          )
        return h('label', { class: 'check' }, input, label)
      }
      parts.push(
        box('s3:Read', `Allow ${distribution.name} to read files (s3:Read)`),
        box('s3:List', `Allow ${distribution.name} to list the bucket (s3:List)`),
      )
    }
    parts.push(
      h('p', {
        class: 'note',
        textContent:
          'Only requests signed through origin access control count as the distribution, so this keeps the bucket private: Block Public Access doesn’t refuse it. Listing (AWS calls it s3:ListBucket) shows every file’s name.',
      }),
    )
  }
  if (bucket.files !== undefined)
    parts.push(
      h('h5', { textContent: 'Files' }),
      h('p', { class: 'note', textContent: bucket.files.join(' · ') }),
    )
  return parts
}

/** How an Auto Scaling group buys its instances: an On-Demand base, Spot above (Level 12). */
function purchaseSection(
  group: Extract<Resource, { kind: 'auto-scaling-group' }>,
  actions: CardActions,
  locked: boolean,
): HTMLElement[] {
  const spot = group.purchase?.spotAboveBase === true
  const base = group.purchase?.onDemandBase ?? group.max
  const setBase = (value: number) =>
    actions.edit((current) =>
      setGroupPurchase(current, group.id, { onDemandBase: value, spotAboveBase: true }),
    )
  const above = dropdown(
    'Above the On-Demand base',
    [
      { value: 'on-demand', label: 'On-Demand: the full price, never interrupted' },
      { value: 'spot', label: 'Spot: about a third of the price; AWS can take them back' },
    ],
    spot ? 'spot' : 'on-demand',
    (value) =>
      actions.edit((current) =>
        setGroupPurchase(current, group.id, {
          onDemandBase: value === 'spot' ? Math.min(2, group.max) : 0,
          spotAboveBase: value === 'spot',
        }),
      ),
    'group-spot',
    locked,
  )
  const parts: HTMLElement[] = [
    attention(h('h5', { textContent: 'Purchase options' }), actions, `group-purchase:${group.id}`),
    above,
  ]
  if (spot)
    parts.push(
      h(
        'div',
        { class: 'stepper' },
        h('span', { textContent: 'On-Demand base' }),
        button('−', () => setBase(base - 1), 'base-down', '', locked || base <= 0),
        h('output', {
          textContent: String(base),
          attrs: { 'aria-label': `On-Demand base: ${base}` },
        }),
        button('+', () => setBase(base + 1), 'base-up', '', locked || base >= group.max),
      ),
    )
  parts.push(
    h('p', {
      class: 'note',
      textContent: spot
        ? `The first ${base} instance${base === 1 ? ' is' : 's are'} On-Demand and stay${base === 1 ? 's' : ''} whatever happens. Above that, Spot Instances: spare EC2 capacity at about a third of the price, which AWS can take back with two minutes’ notice.`
        : 'Every instance On-Demand: paid by the second, with no commitment, never interrupted.',
    }),
  )
  return parts
}

/**
 * The cards of Level 11's pipeline (ADR 0027): a topic's subscriptions, a queue's
 * readers, a function's trigger, table and role, a table's writers, an alarm's queue,
 * threshold and topic. Each says how the last night went for it, if it flew.
 */
function pipelineCardBody(
  state: GameState,
  resource: Resource,
  actions: CardActions,
  locked: boolean,
): HTMLElement[] {
  const { scene, level } = state
  const night = state.lastRunIsCurrent ? (state.lastRun?.pipeline ?? null) : null
  const nameOf = (id: string) => scene.resources.find((each) => each.id === id)?.name ?? id
  const regional = h('p', {
    class: 'note',
    textContent: `Regional · in ${REGION_NAMES[level.region]} (${level.region}) · outside the VPC`,
  })
  const out: HTMLElement[] = []
  switch (resource.kind) {
    case 'sns-topic': {
      out.push(
        regional,
        h('p', {
          textContent:
            'Publish a message once, and the topic delivers a copy to every subscriber. It keeps nothing: what nobody receives is gone.',
        }),
        attention(h('h5', { textContent: 'Subscribers' }), actions, `subscriptions:${resource.id}`),
      )
      const endpoints = scene.resources.filter(
        (each) => each.kind === 'sqs-queue' || each.kind === 'lambda-function',
      )
      for (const endpoint of endpoints) {
        const box = h('input', {
          type: 'checkbox',
          checked: resource.subscriptionIds.includes(endpoint.id),
          disabled: locked,
          attrs: { 'data-focus-key': `subscribe-${endpoint.id}` },
        })
        box.onchange = () =>
          actions.edit((current) => setSubscribed(current, resource.id, endpoint.id, box.checked))
        out.push(
          h(
            'label',
            { class: 'check' },
            box,
            `${endpoint.name} (${KIND_SHORT[endpoint.kind] ?? ''})`,
          ),
        )
      }
      if (endpoints.length === 0)
        out.push(
          h('p', { class: 'note', textContent: 'No queue or function in the sky to subscribe.' }),
        )
      if ((resource.subscribedPeople ?? []).length > 0)
        out.push(
          h('p', {
            class: 'note',
            textContent: `Also subscribed by text message: ${listNames(resource.subscribedPeople ?? [])}.${
              locked
                ? ' The topic is set up and locked: to reach them, have a CloudWatch alarm publish to it.'
                : ''
            }`,
          }),
        )
      const senders = resourcesOfKind(scene, 's3-bucket').filter((bucket) =>
        bucket.notifications?.some((each) => each.destinationId === resource.id),
      )
      const alarms = resourcesOfKind(scene, 'cloudwatch-alarm').filter(
        (alarm) => alarm.topicId === resource.id,
      )
      out.push(
        h('p', {
          class: 'note',
          textContent:
            [
              ...senders.map((each) => `${each.name} sends its events here`),
              ...alarms.map((each) => `alarm ${each.name} publishes here`),
            ].join('; ') || 'Nothing publishes to it yet.',
        }),
      )
      break
    }
    case 'sqs-queue': {
      const readers = resourcesOfKind(scene, 'lambda-function').filter(
        (fn) => fn.triggerQueueId === resource.id,
      )
      const feeders = resourcesOfKind(scene, 'sns-topic').filter((topic) =>
        topic.subscriptionIds.includes(resource.id),
      )
      out.push(
        regional,
        h('p', {
          textContent:
            'Messages wait here until something receives and deletes them, for 4 days by default. If the reader fails, the message becomes visible again and is received again: nothing is lost while it is down.',
        }),
        ...(resource.visibilityTimeoutMinutes === undefined
          ? []
          : [
              h('p', {
                class: 'note',
                textContent: `Visibility timeout: ${resource.visibilityTimeoutMinutes} ${resource.visibilityTimeoutMinutes === 1 ? 'minute' : 'minutes'}. A received message stays hidden this long; if the reader hasn't deleted it by then, it comes back. For a queue Lambda reads, AWS recommends at least six times the function's timeout.`,
              }),
            ]),
        h('p', {
          class: 'note',
          textContent: `Filled by: ${feeders.length > 0 ? listNames(feeders.map((each) => each.name)) : 'nothing yet (subscribe it to a topic)'}. Read by: ${readers.length > 0 ? listNames(readers.map((each) => each.name)) : resource.readBy ? `${resource.readBy}, outside the sky` : 'nothing: its messages wait for whoever reads them'}.`,
        }),
      )
      // Which queues set their failed messages aside here: this is their dead-letter queue.
      const sources = resourcesOfKind(scene, 'sqs-queue').filter(
        (queue) => queue.redrive?.deadLetterQueueId === resource.id,
      )
      if (sources.length > 0)
        out.push(
          h('p', {
            class: 'note',
            textContent: `The dead-letter queue for ${listNames(sources.map((each) => each.name))}: a message lands here after its reader has received it too many times without processing it. Nothing in the sky reads it; ${resource.readBy ?? 'a person'} does, fixes the cause, and redrives the messages to the source queue to be processed again.`,
          }),
        )
      else if (resource.readBy && readers.length === 0)
        out.push(
          h('p', {
            class: 'note',
            textContent: `Nothing in the sky reads this queue, so it fills by design: that is not a backlog.`,
          }),
        )
      // The redrive policy, for a queue a function reads: one choice of dead-letter queue
      // and receive count together, with no default, so the count is a decision.
      // A dead-letter queue is a queue nothing feeds and nothing in the sky reads: offering
      // a working queue (the frame log's) would only confuse.
      const fed = new Set([
        ...resourcesOfKind(scene, 'sns-topic').flatMap((topic) => topic.subscriptionIds),
        ...resourcesOfKind(scene, 's3-bucket').flatMap(
          (bucket) => bucket.notifications?.map((each) => each.destinationId) ?? [],
        ),
        ...resourcesOfKind(scene, 'lambda-function').flatMap((fn) => fn.triggerQueueId ?? []),
      ])
      const candidates = resourcesOfKind(scene, 'sqs-queue').filter(
        (queue) =>
          queue.id !== resource.id &&
          queue.redrive === undefined &&
          (!fed.has(queue.id) || queue.id === resource.redrive?.deadLetterQueueId),
      )
      if (sources.length === 0 && (readers.length > 0 || resource.redrive))
        out.push(
          dropdown(
            'Redrive policy: dead-letter queue, and maximum receives',
            [
              { value: '', label: 'No dead-letter queue' },
              ...candidates.flatMap((queue) =>
                MAX_RECEIVE_CHOICES.map((count) => ({
                  value: `${queue.id}|${count}`,
                  label: `To ${queue.name} after ${count} ${count === 1 ? 'receive' : 'receives'}`,
                })),
              ),
            ],
            resource.redrive
              ? `${resource.redrive.deadLetterQueueId}|${resource.redrive.maxReceiveCount}`
              : '',
            (value) => {
              const [queueId, count] = value.split('|')
              actions.edit((current) =>
                setQueueRedrive(
                  current,
                  resource.id,
                  queueId ? { deadLetterQueueId: queueId, maxReceiveCount: Number(count) } : null,
                ),
              )
            },
            'queue-redrive',
            locked,
          ),
          h('p', {
            class: 'note',
            textContent:
              'Each time the reader receives a message and fails, the count goes up. At the maximum, SQS moves the message to the dead-letter queue. Too low, and a message a short outage only delayed is set aside; AWS recommends at least 5 for a queue Lambda reads.',
          }),
        )
      if (night) {
        const most = Math.max(0, ...night.ticks.map((tick) => tick.depths[resource.id] ?? 0))
        const last = night.ticks.at(-1)?.depths[resource.id] ?? 0
        const moved = night.ticks.reduce(
          (sum, tick) =>
            sum + (resource.redrive ? (tick.moved[resource.redrive.deadLetterQueueId] ?? 0) : 0),
          0,
        )
        out.push(
          h('p', {
            class: 'note',
            textContent: `Last night: at most ${most} waiting; ${last} still waiting at the end${moved > 0 ? `; ${moved} moved to the dead-letter queue` : ''}.`,
          }),
        )
      }
      break
    }
    case 'lambda-function': {
      const queues = resourcesOfKind(scene, 'sqs-queue')
      const tables = resourcesOfKind(scene, 'dynamodb-table')
      const roles = resourcesOfKind(scene, 'iam-role')
      const directly = [
        ...resourcesOfKind(scene, 'sns-topic').filter((topic) =>
          topic.subscriptionIds.includes(resource.id),
        ),
        ...resourcesOfKind(scene, 's3-bucket').filter((bucket) =>
          bucket.notifications?.some((each) => each.destinationId === resource.id),
        ),
      ]
      out.push(
        h('p', {
          class: 'note',
          textContent: `Regional · outside the VPC (Lambda's default) · ${resource.concurrency} at a time (reserved concurrency)`,
        }),
        h('p', {
          textContent:
            resource.readsObject === false
              ? 'Its code writes one record for each new frame’s event to its DynamoDB table: which frame, and when. It never opens the frame itself, so it needs no permission on the bucket.'
              : 'Its code reads each new frame from the S3 bucket that sent the event, makes a thumbnail, and saves it to its output bucket. Its execution role must allow each of those: reading the frame, saving the thumbnail, and receiving from its queue.',
        }),
        pulsingField(
          dropdown(
            'Trigger: poll a queue',
            [
              { value: '', label: 'No queue' },
              ...queues.map((queue) => ({ value: queue.id, label: `Poll ${queue.name}` })),
            ],
            resource.triggerQueueId ?? '',
            (value) =>
              actions.edit((current) =>
                setFunctionTrigger(current, resource.id, value === '' ? null : value),
              ),
            'function-trigger',
            locked,
          ),
          actions,
          `function-trigger:${resource.id}`,
        ),
        ...(resource.readsObject === false
          ? []
          : [
              pulsingField(
                dropdown(
                  'Saves each result to',
                  [
                    { value: '', label: 'No bucket' },
                    ...resourcesOfKind(scene, 's3-bucket').map((bucket) => ({
                      value: bucket.id,
                      label: `Save to ${bucket.name}`,
                    })),
                  ],
                  resource.outputBucketId ?? '',
                  (value) =>
                    actions.edit((current) =>
                      setFunctionOutputBucket(current, resource.id, value === '' ? null : value),
                    ),
                  'function-output',
                  locked,
                ),
                actions,
                `function-output:${resource.id}`,
              ),
            ]),
        dropdown(
          'Writes records to',
          [
            { value: '', label: 'No table' },
            ...tables.map((table) => ({ value: table.id, label: table.name })),
          ],
          resource.tableId ?? '',
          (value) =>
            actions.edit((current) =>
              setFunctionTable(current, resource.id, value === '' ? null : value),
            ),
          'function-table',
          locked,
        ),
        pulsingField(
          dropdown(
            'Execution role',
            [
              { value: '', label: 'None' },
              ...roles.map((role) => ({ value: role.id, label: role.name })),
            ],
            resource.roleId ?? '',
            (value) =>
              actions.edit((current) =>
                setFunctionRole(current, resource.id, value === '' ? null : value),
              ),
            'function-role',
            locked,
          ),
          actions,
          `function-role:${resource.id}`,
        ),
        h('p', {
          class: 'note',
          textContent:
            directly.length > 0
              ? `Invoked directly by ${listNames(directly.map((each) => each.name))}: Lambda retries a failed event twice, then discards it.`
              : 'Polling a queue, Lambda uses the execution role, which needs permission to receive from it.',
        }),
      )
      const twice = resourcesOfKind(scene, 'sns-topic').filter(
        (topic) =>
          resource.triggerQueueId !== undefined &&
          topic.subscriptionIds.includes(resource.id) &&
          topic.subscriptionIds.includes(resource.triggerQueueId),
      )
      for (const topic of twice)
        out.push(
          h('p', {
            class: 'note rule-problem',
            textContent: `${topic.name} sends it every event twice: once directly, and once through ${nameOf(resource.triggerQueueId ?? '')}, which it reads. While it fails, the direct copies are discarded; the rest make each thumbnail twice. Unsubscribe the function from ${topic.name} and let the queue deliver.`,
          }),
        )
      if (night) {
        const made = night.frames.filter(
          (frame) => frame.processedBy[resource.id] !== undefined,
        ).length
        const discarded = night.frames.filter((frame) => frame.lostBy.includes(resource.id))
        const lost = discarded.filter((frame) => frame.lost).length
        out.push(
          h('p', {
            class: 'note',
            textContent: `Last night: ${made} frames processed${lost > 0 ? `, ${lost} frames lost` : ''}${
              discarded.length > lost
                ? `, ${discarded.length - lost} direct ${discarded.length - lost === 1 ? 'copy' : 'copies'} discarded while a queued copy got through`
                : ''
            }.`,
          }),
        )
      }
      break
    }
    case 'dynamodb-table': {
      const writers = resourcesOfKind(scene, 'lambda-function').filter(
        (fn) => fn.tableId === resource.id,
      )
      out.push(
        regional,
        h('p', {
          textContent:
            'A managed key-value table, always encrypted at rest, reached with IAM permissions rather than network rules.',
        }),
        h('p', {
          class: 'note',
          textContent: `Written by: ${writers.length > 0 ? listNames(writers.map((each) => each.name)) : 'nothing yet'}.`,
        }),
      )
      if (night) {
        const records = night.frames.filter(
          (frame) => frame.recordedAt[resource.id] !== undefined,
        ).length
        out.push(
          h('p', {
            class: 'note',
            textContent: `Last night: ${records} of ${night.frames.length} frames have a record.`,
          }),
        )
      }
      break
    }
    case 'cloudwatch-alarm': {
      const queues = resourcesOfKind(scene, 'sqs-queue')
      const topics = resourcesOfKind(scene, 'sns-topic')
      const threshold = h('input', {
        type: 'number',
        value: String(resource.threshold),
        disabled: locked,
        attrs: {
          min: '1',
          max: '999',
          'data-focus-key': 'alarm-threshold',
          'aria-label': 'Threshold',
        },
      })
      threshold.onchange = () =>
        actions.edit((current) =>
          setAlarm(current, resource.id, { threshold: Number(threshold.value) || 1 }),
        )
      out.push(
        h('p', { class: 'note', textContent: 'On the weather station: CloudWatch' }),
        dropdown(
          'Watches: messages waiting in',
          [
            { value: '', label: 'Nothing' },
            ...queues.map((queue) => ({ value: queue.id, label: queue.name })),
          ],
          resource.queueId ?? '',
          (value) =>
            actions.edit((current) =>
              setAlarm(current, resource.id, { queueId: value === '' ? null : value }),
            ),
          'alarm-queue',
          locked,
        ),
        h(
          'label',
          { class: 'field' },
          'In ALARM at or above ',
          threshold,
          ' messages for a minute',
        ),
        dropdown(
          'Then notifies',
          [
            { value: '', label: 'Nobody' },
            ...topics.map((topic) => ({ value: topic.id, label: `Publish to ${topic.name}` })),
          ],
          resource.topicId ?? '',
          (value) =>
            actions.edit((current) =>
              setAlarm(current, resource.id, { topicId: value === '' ? null : value }),
            ),
          'alarm-topic',
          locked,
        ),
        h('p', {
          class: 'note',
          textContent:
            resource.topicId === null
              ? 'An alarm with no action changes colour on the station and tells nobody.'
              : `When it goes into ALARM it publishes to ${nameOf(resource.topicId)}.`,
        }),
      )
      const watched = queues.find((queue) => queue.id === resource.queueId)
      if (watched?.readBy)
        out.push(
          h('p', {
            class: 'note rule-problem',
            textContent: `${watched.name} is read by ${watched.readBy}, so it fills every night, even a calm one: an alarm on it rings when nothing is wrong. A backlog builds in a queue a Lambda function reads, when the function can't keep up.`,
          }),
        )
      if (night) {
        const rang = night.ticks
          .filter((tick) => tick.rang.includes(resource.id))
          .map((tick) => tick.tick)
        out.push(
          h('p', {
            class: 'note',
            textContent:
              rang.length > 0
                ? night.startsAt
                  ? `Last night it rang at ${listNames(rang.map((tick) => clockAt(night.startsAt, tick)))}.`
                  : `Last night it rang at minute ${listNames(rang.map(String))}.`
                : 'Last night it never rang.',
          }),
        )
      }
      break
    }
    default:
      break
  }
  return out
}

function resourceCard(state: GameState, resource: Resource, actions: CardActions): HTMLElement[] {
  const { scene, level } = state
  const locked = level.lockedIds.includes(resource.id)
  const subnetName = (id: string) => scene.subnets.find((subnet) => subnet.id === id)?.name ?? '?'
  const groups = securityGroupIdsOf(resource)
    .map((id) => scene.securityGroups.find((group) => group.id === id))
    .filter((group): group is SecurityGroup => group !== undefined)

  const parts: HTMLElement[] = [
    cardHeader(resource.name, KIND_SUBTITLE[resource.kind], resource.kind, actions),
  ]
  if (locked) {
    // Level 10 locks the load balancer but not its security group.
    const openGroups = groups.filter((group) => !level.lockedIds.includes(group.id))
    parts.push(
      h('p', {
        class: 'locked-note',
        textContent:
          openGroups.length > 0
            ? `This cloud is locked in this level, but its security group${openGroups.length > 1 ? 's are' : ' is'} not.`
            : 'This cloud is locked in this level.',
      }),
    )
  }
  const body = h('section', { class: 'card-section' })
  parts.push(body)

  switch (resource.kind) {
    case 'internet-gateway':
      body.append(
        h('p', {
          textContent:
            'Attached to the VPC. A subnet becomes public when its route table sends Internet (0.0.0.0/0) here: click a subnet to edit its routes.',
        }),
      )
      break
    case 'nat-gateway':
      body.append(
        h('p', {
          textContent: `Sits in ${subnetName(resource.subnetId)}. Private subnets that route Internet (0.0.0.0/0) to it can start connections out. Nothing can come in through it.`,
        }),
      )
      break
    case 'load-balancer': {
      const instances = [
        ...resourcesOfKind(scene, 'ec2-instance'),
        ...resourcesOfKind(scene, 'auto-scaling-group'),
      ]
      const listener = dropdown(
        'Listener',
        [
          { value: 'http', label: 'HTTP 80' },
          { value: 'https', label: 'HTTPS 443' },
        ],
        resource.listener,
        (value) => actions.edit((current) => setListener(current, resource.id, value)),
        'listener',
        locked,
      )
      attention(listener.firstElementChild, actions, `listener:${resource.id}`)
      // A link of its own, beside the field rather than inside its label.
      const listenerFact = button(
        'What is a listener?',
        () => actions.openFactCard('concept-listener'),
        'listener-fact',
        'link',
      )
      // Level 10: an authenticate action on the listener, with a Cognito user pool.
      const pools = resourcesOfKind(scene, 'cognito-user-pool')
      const signIn =
        pools.length > 0 || resource.signInUserPoolId !== undefined
          ? dropdown(
              'Sign-in',
              [
                { value: '', label: 'Nobody signs in: forward every request' },
                ...pools.map((pool) => ({
                  value: pool.id,
                  label: `Sign in with ${pool.name} (Amazon Cognito) first`,
                })),
              ],
              resource.signInUserPoolId ?? '',
              (value) =>
                actions.edit((current) =>
                  setSignIn(current, resource.id, value === '' ? null : value),
                ),
              'sign-in',
              locked || resource.listener !== 'https',
            )
          : null
      if (signIn) attention(signIn.firstElementChild, actions, `sign-in:${resource.id}`)
      body.append(
        h('p', {
          class: 'note',
          textContent: `Internet-facing · nodes in ${resource.subnetIds.map(subnetName).join(' and ') || 'no subnets'}`,
        }),
        listener,
        listenerFact,
        ...(signIn
          ? [
              signIn,
              h('p', {
                class: 'note',
                textContent:
                  resource.listener !== 'https'
                    ? 'Only an HTTPS listener can sign visitors in.'
                    : resource.signInUserPoolId
                      ? 'Visitors who are not signed in are sent to the user pool’s sign-in page first. Only people with an account get through to the targets.'
                      : 'Every request that reaches the listener is forwarded, whoever sent it.',
              }),
            ]
          : []),
        attention(
          h('h5', { textContent: 'Targets (receive requests on HTTP 80)' }),
          actions,
          `targets:${resource.id}`,
        ),
        ...(instances.length === 0
          ? [h('p', { class: 'empty', textContent: 'There are no instances to target.' })]
          : []),
        ...instances.map((instance) => {
          const box = h('input', {
            type: 'checkbox',
            checked: resource.targetIds.includes(instance.id),
            disabled: locked,
            attrs: { 'data-focus-key': `target-${instance.id}` },
          })
          box.onchange = () =>
            actions.edit((current) =>
              setTargetRegistered(current, resource.id, instance.id, box.checked),
            )
          return h(
            'label',
            { class: 'check' },
            box,
            instance.kind === 'ec2-instance'
              ? `${instance.name} (${subnetName(instance.subnetId)})`
              : `${instance.name} (Auto Scaling group: all its instances)`,
          )
        }),
      )
      break
    }
    case 'ec2-instance': {
      const roles = resourcesOfKind(scene, 'iam-role')
      const roleField = dropdown(
        'IAM role',
        [
          { value: '', label: 'None' },
          ...roles.map((role) => ({ value: role.id, label: role.name })),
        ],
        resource.roleId ?? '',
        (value) =>
          actions.edit((current) =>
            setInstanceRole(current, resource.id, value === '' ? null : value),
          ),
        'role',
        locked,
      )
      attention(roleField.firstElementChild, actions, `instance-role:${resource.id}`)
      body.append(
        h('p', {
          class: 'note',
          textContent: resource.publicAddress
            ? `In ${subnetName(resource.subnetId)} · size ${resource.size} · a public address, reachable from the internet wherever its rules allow`
            : `In ${subnetName(resource.subnetId)} · size ${resource.size} · private address only`,
        }),
        roleField,
      )
      // Level 4: the size is the player's to choose, for a steady load. Room and cost
      // follow it, so the options say both.
      if ((level.resizableIds ?? []).includes(resource.id)) {
        const sizeField = dropdown(
          'Instance size',
          (['small', 'medium', 'large'] as const).map((size) => ({
            value: size,
            label: `${size[0]!.toUpperCase()}${size.slice(1)}: room for ${REQUESTS_PER_TICK[size]} kites, ${instanceCoins(size)} coins an hour`,
          })),
          resource.size,
          (size) => actions.edit((current) => setInstanceSize(current, resource.id, size)),
          'instance-size',
          locked,
        )
        attention(sizeField.firstElementChild, actions, `instance-size:${resource.id}`)
        body.append(
          sizeField,
          h('p', {
            class: 'note',
            textContent:
              'You pay for the size you choose, whether or not its room is used: CloudWatch’s CPU says how much is. In AWS a server is stopped to change its size, so behind a load balancer you change one at a time.',
          }),
        )
      }
      // Where the application keeps its shared folder (Level 10): its own EBS volume,
      // or an EFS file system it mounts.
      const volume = resourcesOfKind(scene, 'ebs-volume').find(
        (candidate) => candidate.instanceId === resource.id,
      )
      const fileSystems = resourcesOfKind(scene, 'efs-file-system')
      if (volume || fileSystems.length > 0) {
        const folderField = dropdown(
          'Shared folder (/shared)',
          [
            {
              value: '',
              label: volume
                ? `Its own EBS volume (${volume.name})`
                : 'Its own disk (none attached)',
            },
            ...fileSystems.map((fileSystem) => ({
              value: fileSystem.id,
              label: `${fileSystem.name} (EFS, mounted over NFS)`,
            })),
          ],
          resource.sharedFolderId ?? '',
          (value) =>
            actions.edit((current) =>
              setSharedFolder(current, resource.id, value === '' ? null : value),
            ),
          'shared-folder',
          locked,
        )
        attention(folderField.firstElementChild, actions, `shared-folder:${resource.id}`)
        body.append(
          folderField,
          h('p', {
            class: 'note',
            textContent: resource.sharedFolderId
              ? 'The application saves and fetches its files on the file system: every server that mounts it sees the same ones.'
              : 'The application saves and fetches its files on this server’s own disk: no other server can see them.',
          }),
        )
        // Moving to a shared folder leaves what is already on the disk behind, unless the
        // server copies it across (Level 10).
        if (resource.sharedFolderId && volume) {
          const folderName =
            fileSystems.find((each) => each.id === resource.sharedFolderId)?.name ?? 'it'
          const box = h('input', {
            type: 'checkbox',
            checked: resource.copiesDiskToSharedFolder === true,
            disabled: locked,
            attrs: { 'data-focus-key': 'copy-disk' },
          })
          box.onchange = () =>
            actions.edit((current) => setCopiesDisk(current, resource.id, box.checked))
          body.append(
            attention(
              h(
                'label',
                { class: 'check' },
                box,
                `Copy the files on ${volume.name} into ${folderName}`,
              ),
              actions,
              `copy-disk:${resource.id}`,
            ),
            h('p', {
              class: 'note',
              textContent: `Before the artists arrive, the server copies its own disk into the shared folder (in AWS, rsync from the volume to the mounted folder). It runs over the server's NFS connection, so it needs the same rules as the artists' files. AWS DataSync can't read an EBS volume directly; for a large move you would share the disk over NFS first.`,
            }),
          )
        }
      }
      break
    }
    case 'ebs-volume': {
      const instance = findResourceOfKind(scene, 'ec2-instance', resource.instanceId)
      const zone = instance
        ? scene.subnets.find((subnet) => subnet.id === instance.subnetId)?.availabilityZone
        : undefined
      body.append(
        h('p', {
          class: 'note',
          textContent: `Attached to ${instance?.name ?? 'nothing'}${zone ? ` · in zone ${zone}` : ''} · only that instance can read or write it`,
        }),
        h('p', {
          class: 'note',
          textContent:
            'An EBS volume is block storage in one Availability Zone, attached to one instance there. To share files between servers, use a file system they can all mount.',
        }),
      )
      break
    }
    case 'efs-file-system': {
      const zoneOf = (subnetId: string) =>
        scene.subnets.find((subnet) => subnet.id === subnetId)?.availabilityZone
      const mounted = mountedBy(scene, resource.id)
      body.append(
        h('p', {
          class: 'note',
          textContent: `Regional · NFS (TCP 2049) · mounted by ${mounted.length > 0 ? listNames(mounted) : 'no server yet'}`,
        }),
        h('h5', { textContent: 'Mount targets' }),
      )
      const list = h('ul', { class: 'rules' })
      for (const target of resource.mountTargets) {
        list.append(
          h(
            'li',
            {},
            h('span', {
              textContent: `${subnetName(target.subnetId)} · zone ${zoneOf(target.subnetId) ?? '?'}`,
            }),
            ...(locked
              ? []
              : [
                  button(
                    '×',
                    () =>
                      actions.edit((current) =>
                        removeMountTarget(current, resource.id, target.subnetId),
                      ),
                    `${resource.id}-mount-remove-${target.subnetId}`,
                    'quiet',
                  ),
                ]),
          ),
        )
      }
      if (resource.mountTargets.length === 0)
        list.append(h('li', { textContent: 'None: no server can reach it.' }))
      body.append(list)
      const taken = new Set(resource.mountTargets.map((target) => zoneOf(target.subnetId)))
      const free = scene.subnets.filter(
        (subnet) => subnet.band === 'mid' && !taken.has(subnet.availabilityZone),
      )
      if (!locked && free.length > 0) {
        const key = `${resource.id}-mount-subnet`
        const options = free.map((subnet) => ({ value: subnet.id, label: subnet.name }))
        body.append(
          h(
            'div',
            { class: 'add-row' },
            dropdown(
              'New mount target in',
              options,
              pick(key, options[0]?.value ?? ''),
              (value) => (draft[key] = value),
              key,
            ),
            button(
              'Add mount target',
              () =>
                actions.edit((current) =>
                  addMountTarget(current, resource.id, pick(key, options[0]?.value ?? '')),
                ),
              `${resource.id}-mount-add`,
            ),
          ),
        )
      }
      body.append(
        h('p', {
          class: 'note',
          textContent:
            'One mount target per Availability Zone, in one of its subnets. Each wears a security group that must let NFS in from the servers that mount it.',
        }),
      )
      break
    }
    case 'auto-scaling-group': {
      // Desired capacity always lies between the minimum and the maximum, as in AWS;
      // setGroupSettings keeps it there when a limit moves.
      const stepper = (
        label: string,
        field: 'min' | 'desired' | 'max',
        value: number,
        lowest: number,
        highest: number,
      ) =>
        h(
          'div',
          { class: 'stepper' },
          h('span', { textContent: label }),
          button(
            '−',
            () =>
              actions.edit((current) =>
                setGroupSettings(current, resource.id, { [field]: value - 1 }),
              ),
            `${field}-down`,
            '',
            locked || value <= lowest,
          ),
          h('output', {
            textContent: String(value),
            attrs: { 'aria-label': `${label}: ${value}` },
          }),
          button(
            '+',
            () =>
              actions.edit((current) =>
                setGroupSettings(current, resource.id, { [field]: value + 1 }),
              ),
            `${field}-up`,
            '',
            locked || value >= highest,
          ),
        )
      const sizes: Option<Ec2Instance['size']>[] = (['small', 'medium', 'large'] as const).map(
        (size) => ({
          value: size,
          label: `${size[0]!.toUpperCase()}${size.slice(1)}: room for ${REQUESTS_PER_TICK[size]} kites`,
        }),
      )
      // A group that is not a load balancer target gets no kites, whatever its settings:
      // say so at the top of its card (ADR 0012).
      const attached = resourcesOfKind(scene, 'load-balancer').some((loadBalancer) =>
        loadBalancer.targetIds.includes(resource.id),
      )
      if (!attached) {
        body.append(
          h('p', {
            class: 'card-warning',
            attrs: { role: 'status' },
            textContent:
              'No load balancer sends kites to this group yet, so its instances serve nobody. Click the load balancer and tick this group as a target.',
          }),
        )
      }
      const scalingField = dropdown(
        'Scaling policy (target tracking)',
        [
          { value: '', label: 'None: stay at the minimum' },
          ...[40, 50, 60, 70, 80].map((percent) => ({
            value: String(percent),
            label: `Keep average CPU near ${percent}%`,
          })),
        ],
        resource.scaling ? String(resource.scaling.targetCpuPercent) : '',
        (value) =>
          actions.edit((current) =>
            setGroupSettings(current, resource.id, {
              scaling: value === '' ? null : { targetCpuPercent: Number(value) },
            }),
          ),
        'scaling',
        locked,
      )
      attention(scalingField.firstElementChild, actions, `group-scaling:${resource.id}`)
      // Which private subnets, and so which Availability Zones, the fleet runs in (ADR 0014).
      const privateSubnets = scene.subnets.filter((subnet) => subnet.band === 'mid')
      const subnetBoxes = privateSubnets.map((subnet) => {
        const on = resource.subnetIds.includes(subnet.id)
        const box = h('input', {
          type: 'checkbox',
          checked: on,
          // A group always keeps at least one subnet.
          disabled: locked || (on && resource.subnetIds.length === 1),
          attrs: { 'data-focus-key': `group-subnet-${subnet.id}` },
        })
        box.onchange = () =>
          actions.edit((current) =>
            setGroupSubnets(
              current,
              resource.id,
              box.checked
                ? [...resource.subnetIds, subnet.id]
                : resource.subnetIds.filter((id) => id !== subnet.id),
            ),
          )
        return h(
          'label',
          { class: 'check' },
          box,
          `${subnet.name} (Availability Zone ${subnet.availabilityZone})`,
        )
      })
      const zones = new Set(
        resource.subnetIds.map(
          (id) => scene.subnets.find((subnet) => subnet.id === id)?.availabilityZone,
        ),
      )
      body.append(
        attention(
          h('h5', { textContent: 'Subnets (and so Availability Zones)' }),
          actions,
          `group-subnets:${resource.id}`,
        ),
        ...subnetBoxes,
        h('p', {
          class: 'note',
          textContent:
            zones.size > 1
              ? 'Identical instances, spread evenly across these zones. If one zone fails, the group launches replacements in the other.'
              : 'Every instance is in one Availability Zone. If that zone fails, the group has nowhere else to launch.',
        }),
        dropdown(
          'Instance size',
          sizes,
          resource.size,
          (size) => actions.edit((current) => setGroupSettings(current, resource.id, { size })),
          'size',
          locked,
        ),
        // The minimum is what the group keeps whatever happens: in Level 6, room for the
        // whole crowd in one zone (static stability).
        (() => {
          const minimum = stepper('Minimum instances', 'min', resource.min, 1, MAX_GROUP_SIZE)
          attention(minimum.firstElementChild, actions, `group-size:${resource.id}`)
          return minimum
        })(),
        stepper('Desired (to start with)', 'desired', resource.desired, resource.min, resource.max),
        stepper('Maximum instances', 'max', resource.max, 1, MAX_GROUP_SIZE),
        scalingField,
        h('p', {
          class: 'note',
          textContent: `With a policy, CloudWatch alarms watch the fleet’s CPU. When it rises above the target, the group launches enough instances to bring it back down; they take ${LAUNCH_TICKS} minutes to start serving. When it stays below the target, the group removes instances, at most half the fleet at a time.`,
        }),
      )
      // Level 12: how the group buys its instances (EC2 pricing options).
      if (level.offersSpot === true || resource.purchase !== undefined)
        body.append(...purchaseSection(resource, actions, locked))
      break
    }
    case 'session-manager': {
      // Which instances it can reach: managed ones, whose role lets the agent register.
      const managed = resourcesOfKind(scene, 'ec2-instance').filter((instance) => {
        const role = instance.roleId
          ? findResourceOfKind(scene, 'iam-role', instance.roleId)
          : undefined
        return (
          role !== undefined &&
          evaluateIdentityPolicy(role, 'ssm:ManagedInstance', resource.id).verdict === 'allow'
        )
      })
      body.append(
        h('p', {
          class: 'note',
          textContent: `In ${REGION_NAMES[level.region]} (${level.region}) · no charge for EC2 instances`,
        }),
        h('h5', { textContent: 'How a session works' }),
        h('p', {
          class: 'note',
          textContent:
            'The admin asks Systems Manager for a session, signed with their own IAM identity. The SSM Agent on the instance keeps its own connection out to Systems Manager on HTTPS 443, and the session runs over it: no inbound port, no public address, no SSH key.',
        }),
        h('h5', { textContent: 'Managed instances' }),
        h('p', {
          class: 'note',
          textContent:
            managed.length > 0
              ? `${listNames(managed.map((instance) => instance.name))}: their role allows ssm:ManagedInstance. Each still needs a way out to the internet on HTTPS 443.`
              : 'None yet. An instance is managed once its role allows ssm:ManagedInstance on Session Manager, and its agent can reach Systems Manager on HTTPS 443.',
        }),
        h(
          'p',
          { class: 'note' },
          'Each session start is recorded in ',
          button(
            'CloudTrail',
            () => actions.openFactCard('cloudtrail'),
            'ssm-cloudtrail',
            'inline-link',
          ),
          '. What it takes in a real account: ',
          button(
            'Session Manager in the real world',
            () => actions.openFactCard('session-manager-real-world'),
            'ssm-real-world',
            'inline-link',
          ),
          '.',
        ),
      )
      break
    }
    case 'cognito-user-pool': {
      // Level 10: the studio's sign-in, used by the load balancer's listener.
      const users = signInsWith(scene, resource.id)
      const members = populationAt(level, state.narrationIndex)
        .filter((kite) => kite.signedIn)
        // "Aoi, key animator" reads as "Aoi (key animator)" in a list of names.
        .map((kite) => (kite.name ?? kite.label).replace(/^([^,]+), (.+)$/, '$1 ($2)'))
      body.append(
        h('p', {
          class: 'note',
          textContent: `Regional · in ${REGION_NAMES[level.region]} (${level.region}) · outside the VPC, like IAM`,
        }),
        h('p', {
          textContent:
            'The studio’s user directory: everyone who may sign in, with their passwords. Cognito shows them a sign-in page and checks who they are; the load balancer can send visitors here before it forwards anything.',
        }),
        h('h5', { textContent: 'Members' }),
        h('p', {
          class: 'note',
          textContent:
            members.length > 0 ? `${listNames(members)}.` : 'Nobody in the sky has an account.',
        }),
        attention(
          h('h5', { textContent: 'Signs visitors in for' }),
          actions,
          `user-pool:${resource.id}`,
        ),
        h('p', {
          class: 'note',
          textContent:
            users.length > 0
              ? `${listNames(users)}. Removing the pool turns sign-in off there.`
              : 'Nothing yet. Choose it under Sign-in on the load balancer’s card.',
        }),
        h('p', {
          class: 'note',
          textContent:
            'Cognito can also put members into groups (animators, colour, supervisors), which the app can read to decide what each may do.',
        }),
      )
      break
    }
    case 'kms-key': {
      // A customer managed key (docs/ENGINE.md, section 17).
      const users = keyUsers(scene, resource.id)
      body.append(
        h('p', {
          class: 'note',
          textContent: `Customer managed · in ${REGION_NAMES[level.region]} (${level.region}) · about a dollar a month, plus a little per use`,
        }),
        h('h5', { textContent: 'Key policy' }),
        h(
          'p',
          { class: 'note' },
          'The default policy: it lets IAM policies in this account decide who may use the key. So a role that reads or writes data under it needs kms:Use on it, and every use is recorded in ',
          button(
            'CloudTrail',
            () => actions.openFactCard('cloudtrail'),
            'key-cloudtrail',
            'inline-link',
          ),
          '.',
        ),
        attention(h('h5', { textContent: 'Protects' }), actions, `key-users:${resource.id}`),
        h('p', {
          class: 'note',
          textContent:
            users.length > 0
              ? users.join(', ')
              : 'Nothing yet. Choose it as a bucket’s default encryption, or for a database’s encrypted copy.',
        }),
        h('p', {
          class: 'note',
          textContent:
            'AWS managed keys (aws/s3, aws/rds) cost nothing a month, but AWS sets their policy and rotation, and you cannot change them.',
        }),
      )
      break
    }
    case 'waf-web-acl': {
      // An AWS WAF web ACL: what it protects, and the rules it reads each request with.
      const protectedOne = scene.resources.find((each) => each.id === resource.loadBalancerId)
      const rule = <K extends WafRule['kind']>(kind: K) =>
        resource.rules.find((each): each is Extract<WafRule, { kind: K }> => each.kind === kind)
      const core = h('input', {
        type: 'checkbox',
        checked: rule('core-rule-set') !== undefined,
        disabled: locked,
        attrs: { 'data-focus-key': 'waf-core' },
      })
      core.onchange = () =>
        actions.edit((current) =>
          setWebAclRule(
            current,
            resource.id,
            'core-rule-set',
            core.checked ? { kind: 'core-rule-set' } : null,
          ),
        )
      const rate = rule('rate-based')
      const limitKey = `${resource.id}-rate-limit`
      const limit = () => Number(pick(limitKey, String(rate?.limit ?? 100)))
      const rateBox = h('input', {
        type: 'checkbox',
        checked: rate !== undefined,
        disabled: locked,
        attrs: { 'data-focus-key': 'waf-rate' },
      })
      rateBox.onchange = () =>
        actions.edit((current) =>
          setWebAclRule(
            current,
            resource.id,
            'rate-based',
            rateBox.checked ? { kind: 'rate-based', limit: limit() } : null,
          ),
        )
      body.append(
        h('p', {
          class: 'note',
          textContent: protectedOne
            ? `Protects "${protectedOne.name}". It reads every request the load balancer accepts, after the listener and before a target is chosen. A security group or network ACL sees only addresses and ports; WAF sees what a request carries.`
            : 'Not associated with a load balancer yet: it protects nothing.',
        }),
        h('p', {
          class: 'note',
          textContent:
            resource.defaultAction === 'allow'
              ? 'Default action: Allow. Each rule below blocks what it recognises, and anything no rule blocks goes on. A blocked request gets 403 Forbidden.'
              : 'Default action: Block. Anything no rule allows gets 403 Forbidden.',
        }),
        attention(h('h5', { textContent: 'Rules' }), actions, `web-acl-rules:${resource.id}`),
        h(
          'label',
          { class: 'check' },
          core,
          'AWS managed rules: Core rule set (cross-site scripting, file inclusion and other common attacks)',
        ),
        h(
          'label',
          { class: 'check' },
          rateBox,
          `Rate-based rule: block an address sending more than ${limit().toLocaleString('en-GB')} requests in ${RATE_WINDOW_MINUTES} minutes`,
        ),
        dropdown(
          'Rate limit, per address',
          [100, 500, 2000, 10000].map((value) => ({
            value: String(value),
            label: `${value.toLocaleString('en-GB')} requests in ${RATE_WINDOW_MINUTES} minutes`,
          })),
          String(limit()),
          (value) => {
            draft[limitKey] = value
            if (rate)
              actions.edit((current) =>
                setWebAclRule(current, resource.id, 'rate-based', {
                  kind: 'rate-based',
                  limit: Number(value),
                }),
              )
          },
          limitKey,
          locked,
        ),
        h('p', {
          class: 'note',
          textContent: `An ordinary visitor sends a few requests a minute, about ${ORDINARY_RATE} in ${RATE_WINDOW_MINUTES} minutes. AWS accepts limits from ${LOWEST_RATE_LIMIT}; set it well above your busiest real visitor.`,
        }),
      )
      break
    }
    case 'rds-database': {
      // An RDS database: where it runs, its standby, and who may connect (ADR 0014).
      const zoneOf = (id: string) =>
        scene.subnets.find((subnet) => subnet.id === id)?.availabilityZone ?? '?'
      const primaryZone = zoneOf(resource.primarySubnetId)
      const standbySubnet = resource.subnetIds.find((id) => zoneOf(id) !== primaryZone)
      const multiAzBox = h('input', {
        type: 'checkbox',
        checked: resource.multiAz,
        disabled: locked || standbySubnet === undefined,
        attrs: { 'data-focus-key': 'multi-az' },
      })
      multiAzBox.onchange = () =>
        actions.edit((current) => setDatabaseMultiAz(current, resource.id, multiAzBox.checked))
      const engine = resource.engine === 'mysql' ? 'MySQL' : 'PostgreSQL'
      body.append(
        h('p', {
          class: 'note',
          textContent: `${engine}, listening on ${describePort(ENGINE_PORT[resource.engine])} · DB subnet group: ${resource.subnetIds.map(subnetName).join(' and ')}`,
        }),
        h('p', {
          class: 'note',
          textContent: resource.multiAz
            ? `Primary in AZ ${primaryZone} (${subnetName(resource.primarySubnetId)}); standby in AZ ${standbySubnet ? zoneOf(standbySubnet) : '?'}, kept in step with every write. The standby answers nothing until it takes over.`
            : `Runs in AZ ${primaryZone} only (${subnetName(resource.primarySubnetId)}). If that zone fails, the database is down.`,
        }),
        attention(
          h('label', { class: 'check' }, multiAzBox, 'Multi-AZ: a standby in another zone'),
          actions,
          `database-multi-az:${resource.id}`,
        ),
        h('p', {
          class: 'note',
          textContent:
            'If the primary’s zone fails, RDS fails over to the standby by itself, typically within a minute or two (2 minutes here). The database keeps its address, so the application reconnects to the same name. A Multi-AZ database costs about twice as much.',
        }),
      )
      body.append(...databaseEncryptionSection(state, resource, actions, locked))
      break
    }
    case 's3-bucket': {
      const blockBox = h('input', {
        type: 'checkbox',
        checked: resource.blockPublicAccess,
        disabled: locked,
        attrs: { 'data-focus-key': 'bpa' },
      })
      blockBox.onchange = () =>
        actions.edit((current) => setBlockPublicAccess(current, resource.id, blockBox.checked))
      const isPublicRead = resource.policy.some(
        (statement) => statement.effect === 'allow' && statement.principal.kind === 'everyone',
      )
      // With Block Public Access on, S3 refuses a public policy (BlockPublicPolicy): the
      // box can be cleared but not ticked, and says why.
      const refusal = isPublicRead ? null : publicReadProblem(scene, resource.id)
      const publicBox = h('input', {
        type: 'checkbox',
        checked: isPublicRead,
        disabled: locked || refusal !== null,
        attrs: { 'data-focus-key': 'public-read' },
      })
      publicBox.onchange = () =>
        actions.edit((current) => setPublicRead(current, resource.id, publicBox.checked))
      body.append(
        h('p', {
          class: 'note',
          textContent: `Holds: ${resource.dataClass === 'sensitive' ? 'sensitive data' : 'public content (a website)'}`,
        }),
        attention(
          h('label', { class: 'check' }, blockBox, 'Block Public Access'),
          actions,
          `bucket-bpa:${resource.id}`,
        ),
        h('label', { class: 'check' }, publicBox, 'Bucket policy: allow s3:Read to everyone'),
        ...(refusal !== null && !locked ? [h('p', { class: 'note', textContent: refusal })] : []),
        h('p', {
          class: 'note',
          textContent:
            isPublicRead && resource.blockPublicAccess
              ? 'Block Public Access is on, so this statement no longer opens the bucket to the public. The account’s own roles are still covered by it.'
              : 'The bucket is public only if Block Public Access is off and the policy grants everyone.',
        }),
      )
      // Level 12: what the bucket policy lets each CloudFront distribution do, and the
      // files the bucket holds.
      body.append(...distributionStatementSection(scene, resource, actions, locked))
      // Default encryption (docs/ENGINE.md, section 17): always on, and which keys.
      const keys = resourcesOfKind(scene, 'kms-key')
      const encryptionValue =
        resource.encryption.kind === 'sse-s3'
          ? 'sse-s3'
          : resource.encryption.keyId === null
            ? 'aws-managed'
            : `key:${resource.encryption.keyId}`
      const encryptionField = dropdown(
        'Default encryption',
        [
          { value: 'sse-s3', label: 'SSE-S3: keys S3 manages' },
          { value: 'aws-managed', label: 'SSE-KMS: AWS managed key (aws/s3)' },
          ...keys.map((key) => ({
            value: `key:${key.id}`,
            label: `SSE-KMS: ${key.name} (customer managed)`,
          })),
        ],
        encryptionValue,
        (value) =>
          actions.edit((current) =>
            setBucketEncryption(
              current,
              resource.id,
              value === 'sse-s3'
                ? { kind: 'sse-s3' }
                : { kind: 'sse-kms', keyId: value === 'aws-managed' ? null : value.slice(4) },
            ),
          ),
        'bucket-encryption',
        locked,
      )
      attention(encryptionField.firstElementChild, actions, `bucket-encryption:${resource.id}`)
      body.append(
        encryptionField,
        h('p', {
          class: 'note',
          textContent:
            resource.encryption.kind === 'sse-s3'
              ? 'Every new object is encrypted at rest. With SSE-S3 nobody needs a key permission, and nobody outside S3 controls the key.'
              : resource.encryption.keyId === null
                ? 'S3 uses the AWS managed key aws/s3 for new objects. Anyone in the account allowed to use the bucket may use it through S3; you cannot change its policy.'
                : 'S3 uses your key for new objects, calling KMS on the caller’s behalf: whoever reads or writes them needs kms:Use on the key. You decide who, and CloudTrail records every use.',
        }),
        h('p', {
          class: 'note',
          textContent:
            'This applies to new objects only. Objects already stored keep the encryption they were written with.',
        }),
      )
      // Level 11: where S3 sends an event for each new object (one destination).
      {
        const destinations = scene.resources.filter(
          (each) =>
            each.kind === 'sns-topic' ||
            each.kind === 'sqs-queue' ||
            each.kind === 'lambda-function',
        )
        if (destinations.length > 0 || resource.notifications) {
          const current = resource.notifications?.[0]?.destinationId ?? ''
          const field = dropdown(
            'Event notification: new objects',
            [
              { value: '', label: 'None: S3 tells nobody' },
              ...destinations.map((each) => ({
                value: each.id,
                label: `Send to ${each.name} (${KIND_SHORT[each.kind] ?? each.kind})`,
              })),
            ],
            current,
            (value) =>
              actions.edit((scene) =>
                setBucketNotification(scene, resource.id, value === '' ? null : value),
              ),
            'bucket-notification',
            locked,
          )
          attention(field.firstElementChild, actions, `notification:${resource.id}`)
          body.append(
            field,
            h('p', {
              class: 'note',
              textContent:
                'Each notification has one destination, and S3 refuses two for the same events. To reach several places, send them to one SNS topic and subscribe the rest to it.',
            }),
          )
        }
        // A bucket a function saves its results to (Level 11's thumbnails).
        const savers = resourcesOfKind(scene, 'lambda-function').filter(
          (fn) => fn.outputBucketId === resource.id,
        )
        if (savers.length > 0) {
          const night = state.lastRunIsCurrent ? (state.lastRun?.pipeline ?? null) : null
          const saved = night
            ? night.frames.filter((frame) => frame.storedAt[resource.id] !== undefined).length
            : null
          body.append(
            h('p', {
              class: 'note',
              textContent: `${listNames(savers.map((each) => each.name))} saves its results here.${
                saved === null ? '' : ` Last night: ${saved} saved.`
              }${
                resource.notifications && resource.notifications.length > 0
                  ? ' This bucket sends events for its new objects too: if they reach a function that saves here, each save triggers it again.'
                  : ''
              }`,
            }),
          )
        }
      }
      break
    }
    case 'iam-role': {
      const buckets = resourcesOfKind(scene, 's3-bucket')
      const keys = resourcesOfKind(scene, 'kms-key')
      const sessionManagers = resourcesOfKind(scene, 'session-manager')
      const queues = resourcesOfKind(scene, 'sqs-queue')
      const tables = resourcesOfKind(scene, 'dynamodb-table')
      const topics = resourcesOfKind(scene, 'sns-topic')
      const actionOptions: Option<ServiceAction>[] = [
        ...(['s3:Read', 's3:Write', 's3:Delete'] as const),
        ...(queues.length > 0 ? (['sqs:Receive', 'sqs:Send'] as const) : []),
        ...(tables.length > 0 ? (['dynamodb:Read', 'dynamodb:Write'] as const) : []),
        ...(topics.length > 0 ? (['sns:Publish'] as const) : []),
        ...(keys.length > 0 ? (['kms:Use'] as const) : []),
        ...(sessionManagers.length > 0 ? (['ssm:ManagedInstance'] as const) : []),
      ].map((action) => ({ value: action, label: action }))
      const resourceOptions: Option<string>[] = [
        ...buckets.map((bucket) => ({ value: bucket.id, label: `${bucket.name} (bucket)` })),
        ...queues.map((queue) => ({ value: queue.id, label: `${queue.name} (SQS queue)` })),
        ...tables.map((table) => ({ value: table.id, label: `${table.name} (DynamoDB table)` })),
        ...topics.map((topic) => ({ value: topic.id, label: `${topic.name} (SNS topic)` })),
        ...keys.map((key) => ({ value: key.id, label: `${key.name} (KMS key)` })),
        ...sessionManagers.map((service) => ({ value: service.id, label: service.name })),
        { value: '*', label: '* (every resource)' },
      ]
      const nameOf = (id: string) =>
        id === '*'
          ? 'every resource (*)'
          : (scene.resources.find((candidate) => candidate.id === id)?.name ?? id)
      const key = (part: string) => `${resource.id}-statement-${part}`
      const statement = (): PolicyStatement => ({
        effect: pick<PolicyStatement['effect']>(key('effect'), 'allow'),
        actions: [pick<ServiceAction>(key('action'), 's3:Read')],
        resource: pick(key('resource'), resourceOptions[0]?.value ?? '*'),
      })
      body.append(
        attention(
          h('h5', { textContent: 'Statements (everything else is denied)' }),
          actions,
          `role-statements:${resource.id}`,
        ),
        ruleList(
          resource.statements.map((item, index) => ({
            text: `${item.effect === 'allow' ? 'Allow' : 'Deny'} ${item.actions.join(', ')} on ${nameOf(item.resource)}`,
            key: key(`remove-${index}`),
            onRemove: locked
              ? undefined
              : () => actions.edit((current) => removeRoleStatement(current, resource.id, index)),
          })),
          'No statements: this role allows nothing.',
        ),
      )
      if (!locked) {
        const problem = h('p', { class: 'note rule-problem', attrs: { role: 'status' } })
        const add = button(
          'Add statement',
          () => actions.edit((current) => addRoleStatement(current, resource.id, statement())),
          key('add'),
        )
        const check = () => {
          const issue = roleStatementProblem(scene, statement())
          problem.textContent = issue ?? ''
          add.disabled = issue !== null
        }
        body.append(
          h(
            'div',
            { class: 'add-row' },
            dropdown(
              'Effect',
              [
                { value: 'allow', label: 'Allow' },
                { value: 'deny', label: 'Deny' },
              ],
              statement().effect,
              (value) => (draft[key('effect')] = value),
              key('effect'),
            ),
            dropdown(
              'Action',
              actionOptions,
              statement().actions[0] ?? 's3:Read',
              (value) => {
                draft[key('action')] = value
                check()
              },
              key('action'),
            ),
            dropdown(
              'On',
              resourceOptions,
              statement().resource,
              (value) => {
                draft[key('resource')] = value
                check()
              },
              key('resource'),
            ),
            add,
          ),
          problem,
        )
        check()
      }
      body.append(
        attention(h('h5', { textContent: 'Worn by' }), actions, `role-wearers:${resource.id}`),
      )
      for (const instance of resourcesOfKind(scene, 'ec2-instance')) {
        const instanceLocked = level.lockedIds.includes(instance.id)
        const box = h('input', {
          type: 'checkbox',
          checked: instance.roleId === resource.id,
          disabled: instanceLocked,
          attrs: { 'data-focus-key': `wear-${instance.id}` },
        })
        box.onchange = () =>
          actions.edit((current) =>
            setInstanceRole(current, instance.id, box.checked ? resource.id : null),
          )
        body.append(h('label', { class: 'check' }, box, instance.name))
      }
      for (const fn of resourcesOfKind(scene, 'lambda-function')) {
        const box = h('input', {
          type: 'checkbox',
          checked: fn.roleId === resource.id,
          disabled: level.lockedIds.includes(fn.id),
          attrs: { 'data-focus-key': `wear-${fn.id}` },
        })
        box.onchange = () =>
          actions.edit((current) =>
            setFunctionRole(current, fn.id, box.checked ? resource.id : null),
          )
        body.append(h('label', { class: 'check' }, box, `${fn.name} (its execution role)`))
      }
      break
    }
    case 'sns-topic':
    case 'sqs-queue':
    case 'lambda-function':
    case 'dynamodb-table':
    case 'cloudwatch-alarm':
      body.append(...pipelineCardBody(state, resource, actions, locked))
      break
    case 'route53-zone':
      body.append(...zoneCardBody(scene, resource, actions, locked))
      break
    case 'cloudfront-distribution':
      body.append(...distributionCardBody(state, resource, actions, locked))
      break
  }

  for (const group of groups) parts.push(securityGroupEditor(state, group, actions))
  if (groups.length > 0)
    parts.push(
      button(
        'What is a security group?',
        () => actions.openFactCard('security-group'),
        'fact-sg',
        'link',
      ),
    )

  const removable = canTakeOut(level, resource.id)
  const blocker = removalBlocker(scene, resource)
  if (removable && !locked && blocker) {
    parts.push(
      h('footer', { class: 'card-footer' }, h('p', { class: 'note', textContent: blocker })),
    )
  } else if (removable && !locked) {
    const warning = level.removalWarnings?.[resource.id]
    parts.push(
      warning && actions.pendingRemoval === resource.id
        ? h(
            'footer',
            { class: 'card-footer removal-warning', attrs: { role: 'alert' } },
            h('p', { textContent: warning }),
            h(
              'div',
              { class: 'button-row' },
              button('Keep it', actions.cancelRemove, 'card-remove-keep', 'primary'),
              button(
                'Remove anyway',
                () => actions.confirmRemove(resource.id),
                'card-remove-confirm',
                'quiet',
              ),
            ),
          )
        : h(
            'footer',
            { class: 'card-footer' },
            button(
              'Remove from the sky',
              () => actions.remove(resource.id),
              'card-remove',
              'quiet',
            ),
            h('p', { class: 'note', textContent: TAKE_OUT_TIP }),
          ),
    )
  }
  return parts
}

/** Under a card's remove button: the other way out of the sky (ADR 0044). */
export const TAKE_OUT_TIP =
  'Or drag it onto the tray, on the left. Either way, it goes back with its settings from the start of the level.'

/**
 * Why a cloud the player may remove can't go yet, or null: a file system still mounted,
 * or a key still encrypting something. The card says it in place of its remove button;
 * a drag onto the tray says it as the cloud drifts back.
 */
export function removalBlocker(scene: Scene, resource: Resource): string | null {
  const mounting = resource.kind === 'efs-file-system' ? mountedBy(scene, resource.id) : []
  if (mounting.length > 0)
    return `Still mounted by ${listNames(mounting)}: point each server's shared folder elsewhere first.`
  const encrypting = resource.kind === 'kms-key' ? keyUsers(scene, resource.id) : []
  if (encrypting.length > 0)
    return `Still encrypting ${encrypting.join(' and ')}. AWS only schedules a key's deletion (7 to 30 days), and data under a deleted key can never be read again: move them to another key first.`
  return null
}

/** Builds the card for a subject, or null if the subject no longer exists. */
export function renderConfigCard(
  subject: CardSubject,
  state: GameState,
  actions: CardActions,
): HTMLElement | null {
  let parts: HTMLElement[] = []
  if (subject.kind === 'subnet') parts = subnetCard(state, subject.id, actions)
  else {
    const resource = state.scene.resources.find((candidate) => candidate.id === subject.id)
    if (resource) parts = resourceCard(state, resource, actions)
  }
  if (parts.length === 0) return null
  return h(
    'div',
    { class: 'config-card', attrs: { role: 'dialog', 'aria-label': 'Configuration' } },
    ...parts,
  )
}
