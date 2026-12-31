// The shape of a level file (levels/*.json).
//
// Levels are data, not code. This type is the contract between a level author
// and the game; src/levels/validate.ts checks a JSON file against it.
// docs/LEVEL_AUTHORING.md explains each field with examples.

import type {
  AdvisorCheckId,
  Audience,
  BackendCall,
  Crowd,
  NightSchedule,
  Objective,
  Predicate,
  Resource,
  Scene,
  SecurityGroup,
  ScenarioEvent,
  ServiceAction,
  TraceStep,
} from '../engine'

/**
 * A level's pipeline. `sourceKiteId` is the Cloudling whose approvals upload the frames:
 * its kite's `backendCall` writes to the bucket, and each frame takes its own turn at the
 * load balancer. `nights` are in step order: the one in force is the last whose
 * `fromStep` the narrator has reached.
 */
export type Pipeline = {
  sourceKiteId: string
  nights: (NightSchedule & { fromStep: string })[]
}

export const REGION_CODES = ['us-east-1', 'eu-central-1', 'sa-east-1', 'ap-northeast-1'] as const
export type RegionCode = (typeof REGION_CODES)[number]

export const REGION_NAMES: Record<RegionCode, string> = {
  'us-east-1': 'N. Virginia',
  'eu-central-1': 'Frankfurt',
  'sa-east-1': 'São Paulo',
  'ap-northeast-1': 'Tokyo',
}

/**
 * What a Cloudling does from a later narrator step on (Level 12: the anonymous Cloudling
 * tries something new at each phase, and at last books a ticket, her hood down and her
 * name known). Each field given replaces the kite's own; null takes it away. Turns apply
 * in order, each from its step on.
 */
export type KiteTurn = {
  atStep: string
  kind?: 'friendly' | 'hostile' | 'operator'
  destinationId?: string
  address?: string | null
  object?: string | null
  method?: 'POST' | null
  port?: number
  payload?: 'clean' | 'malicious'
  action?: ServiceAction | null
  backendCall?: BackendCall | null
  rate?: number | null
  label?: string
  says?: string
  saysAfter?: { delivered: string; failed: string } | null
  labelAfter?: { delivered: string; failed?: string } | null
  /** A new name: the anonymous Cloudling's, once a booking has given it (Level 12). */
  name?: string
  hood?: 'up' | 'down'
  /**
   * A new look (ADR 0060): Akane's own pictures with her hood down (`akane`) in place of
   * her hooded ones (`akane-hooded`), once she books a ticket (Level 12).
   */
  look?: string
}

/** One Cloudling and the kite it flies. */
export type Kite = {
  id: string
  /**
   * A friendly visitor, a hostile one, or the operator (Level 9): the shop's own
   * administrator, in a distinct hat with a box kite, who wants a shell on the kite's
   * destination instance rather than a web page.
   */
  kind: 'friendly' | 'hostile' | 'operator'
  /** Where the Cloudling stands on the ground, 0 (left) to 6 (right). */
  groundPosition: number
  /** The Cloudling's address, from the documentation ranges. */
  ip: string
  /** The id of the resource the kite aims at: for an address, the Route 53 hosted zone. */
  destinationId: string
  /**
   * The name the kite asks for when it aims at a Route 53 hosted zone (Level 12): "seats"
   * for seats.yukidako.jp. Route 53 answers it, and the kite flies on to whatever the
   * record points at.
   */
  address?: string
  /**
   * The file the kite asks a CloudFront distribution for (Level 12), e.g.
   * "extended-trailer-2160p.mp4", or "/" for its front page, the default root object.
   */
  object?: string
  /**
   * "POST" for a kite that sends a form for an application to act on (Level 12: a booking,
   * or an attack on the bookings). At an address that leads to a CloudFront distribution it
   * gets nowhere. See `Flow.method`.
   */
  method?: 'POST'
  port: number
  payload: 'clean' | 'malicious'
  /** For kites that call a service directly, e.g. reading a bucket. */
  action?: ServiceAction
  /** Work the application does when the request arrives, e.g. storing an upload. */
  backendCall?: BackendCall
  /**
   * The request saves or fetches a named file in the application's shared folder, on
   * whichever server answers (Level 10). A fetch finds only what an earlier kite in the
   * same flight saved to the same place, so kites that save come first.
   */
  file?: { action: 'write' | 'read'; name: string }
  /**
   * Requests this Cloudling sends in five minutes, for a WAF rate-based rule. Leave it
   * out for an ordinary visitor; a flood is thousands, and is drawn as a flock of kites.
   */
  rate?: number
  /** A few words naming what the kite does, e.g. "uploads a photo"; used in the trace inspector. */
  label: string
  /** What the Cloudling says in its speech bubble when clicked, in its own voice. */
  says: string
  /**
   * What it says instead once its kite has landed (Level 10: "Is frame 12 in yet?" makes
   * no sense once the artist has it). `delivered` when its kite got through (for a red
   * kite, a breach), beside its happy face (a red kite's, snickering); `failed` when it
   * did not, beside its disappointed or angry face (ADR 0059). Until the next flight
   * lands, or after any change to the sky, it says `says` again.
   */
  saysAfter?: { delivered: string; failed: string }
  /**
   * What it says once the level is done and the player is still building, beside its
   * celebrating face (Simon, 23 December 2026: Lena, Level 4, "Ya! my catalogue has
   * uploaded!"; ADR 0059). Left out, it says `says`. A red kite's Cloudling, beaten, says
   * `saysAfter.failed`.
   */
  saysAtEnd?: string
  /**
   * The kite's label in its trace once it has landed, when the result changes what it
   * says (Level 10: "still needs frame 12" becomes "has frame 12 at last"). `failed`
   * left out keeps `label`.
   */
  labelAfter?: { delivered: string; failed?: string }
  /**
   * For the operator: the bastion host it would SSH through to reach an instance that
   * has only a private address. Ignored once Session Manager is in the sky.
   */
  via?: string
  /**
   * The Cloudling moves when the narrator reaches step `atStep`: a new address, and
   * optionally a new place on the ground and new words (Level 9: the operator works
   * from the coast for a weekend). From then on, and once the narrator has finished,
   * the kite flies from there.
   */
  moves?: { atStep: string; ip: string; groundPosition?: number; says?: string; label?: string }
  /**
   * Who the Cloudling is, when the story gives it a name and a job (Level 10's artists:
   * "Aoi, storyboard artist"). Shown under its trace's heading, and in a user pool's members.
   */
  name?: string
  /**
   * The Cloudling has an account in the user pool the load balancer signs people in with
   * (Level 10's artists). See `Flow.signedIn`.
   */
  signedIn?: boolean
  /**
   * In a level with a crowd, the kite flies at this minute of the crowd's run (0 is the
   * first), through the sky as the run has left it: a failed zone's instances gone, a
   * database failing over or failed over (Level 6's Felix, just after the storm; ADR
   * 0046). Left out, it flies through the sky as built, before anything happens. Its trace
   * says the minute.
   */
  atMinute?: number
  /**
   * The Cloudling is not in the sky until the narrator reaches step `appearsAt` (Level
   * 10's stranger, who turns up in the evening). Reaching that step makes the last flight
   * out of date, as a move does.
   */
  appearsAt?: string
  /**
   * The black hoodie, whatever kite it flies (Level 12's anonymous Cloudling): `up`, only
   * the eyes show; `down`, her face does, as when she books a ticket with a green kite.
   * Left out, the look follows `kind`.
   */
  hood?: 'up' | 'down'
  /** What it does from later narrator steps on, in step order (`KiteTurn`, Level 12). */
  then?: KiteTurn[]
  /**
   * Who the Cloudling is, when it has pictures of its own: `cloudling.<look>.<mood>` in
   * assets/manifest.json (Lena is `lena`; N. Virginia's three, with no names in the story,
   * are `virginia-1` to `virginia-3`), the same in every level it is in (ADR 0057). Left
   * out, it has its side's pictures: the hooded Cloudling for a red kite, Thiago for the
   * operator, and the shared friendly Cloudling, in its region's costume, for a green one.
   */
  look?: string
  /**
   * The Cloudling's next job, from narrator step `atStep` on (Level 10: the artist who
   * uploaded frame 12 at step 1 uploads frame 13 from step 3). What it did before has
   * happened: the files its earlier job saved are already where they were saved, as if
   * the earlier jobs had flown against the level's starting sky (`runLevel`).
   */
  changes?: {
    atStep: string
    file?: { action: 'write' | 'read'; name: string }
    label?: string
    says?: string
    saysAfter?: { delivered: string; failed: string }
    labelAfter?: { delivered: string; failed?: string }
  }
}

/** A cloud the player may add. Its id is fixed so kites and objectives can refer to it. */
export type PaletteEntry = {
  /**
   * The resource as it will be added. Placement fills in where it goes:
   * `subnetId` for subnet-bound resources, `subnetIds` for a load balancer.
   */
  resource: Resource
  /** Security groups created along with the resource (a new load balancer brings its own). */
  securityGroups?: SecurityGroup[]
}

export const GAME_WINDOWS = ['note', 'card'] as const
export type GameWindow = (typeof GAME_WINDOWS)[number]

/** What moves the narrator on to the next step. */
export type NarrationTrigger =
  /** The player presses "Next". */
  | { kind: 'acknowledged' }
  /**
   * The player opens the config card of this resource, subnet or security group; or it is
   * open already. With `unless`, a scene that holds it already will do: whoever has added
   * the route by another way isn't asked to open the card.
   */
  | { kind: 'card-opened'; subjectId: string; unless?: Predicate }
  /**
   * The player has closed a window (Level 1, where he says how: ADR 0072): the note that opens
   * beside a cloud just placed, or whatever config card is open. Passed at once if there is
   * none.
   */
  | { kind: 'window-closed'; window: GameWindow }
  /** The scene satisfies a predicate (e.g. a cloud was placed, a rule was added). */
  | { kind: 'scene'; predicate: Predicate }
  /**
   * The kites have flown since this step began, whatever happened to them; with a
   * `predicate`, a flight of the scene as it is now, in which the predicate held. So a
   * step can say "add this rule and fly", and the next one explain what the flight showed.
   */
  | { kind: 'run-finished'; predicate?: Predicate }
  /**
   * The latest flight, of the sky as it is now, met every objective, and the `predicate` held
   * in it if there is one. A flight before this step began counts, as long as nothing has
   * changed since. Every level's closing words come after this one (ADR 0071): what they say
   * is only true of a flight that did it.
   */
  | { kind: 'level-complete'; predicate?: Predicate }

export type NarrationStep = {
  id: string
  text: string
  /**
   * UI elements to draw attention to: 'palette:<id>', 'resource:<id>', 'subnet:<id>',
   * 'button:fly', or 'button:close', the × of whatever window is open. A list points at several at once, e.g. both EC2 instances that wear the
   * security group a step asks about.
   */
  highlight?: string | string[]
  /**
   * Config card sections whose headings pulse while this step is current, to say "over
   * here" (ADR 0008): `<section>:<id>` with a section from `PULSE_SECTIONS`. Used in the
   * beginner levels for every step that asks the player to change a setting.
   */
  pulse?: string[]
  advanceWhen: NarrationTrigger
  /**
   * Only on a step that waits for a flight with a predicate, or for the level to be
   * complete: what the narrator says
   * instead of `text` once the kites have flown in this step without doing what it asked.
   * `text` says what to build; this says that something is still in the way and where to
   * look (Kaito's kite, whose log names the stop). It must still tell the player to fly.
   * Simon, Level 11 step 5, 3 December 2026 (ADR 0031).
   */
  notYet?: string
  /**
   * Only on a step there is only to read: attackers by kite id. It is told only if one of them
   * has got in at some point since the level began, and passed over otherwise. Level 7 says
   * what the shop does about the stolen password that worked and the script that was saved:
   * the defences the player has built stop the next ones, and undo nothing (ADR 0073).
   */
  ifGotIn?: string[]
  /**
   * Only on a step that waits for the scene (`advanceWhen` kind "scene"): what Professor
   * Oktas, the narrator, says when the player clicks him, one line for each part of the
   * step's goal, in order (the parts of an `all-of`, or the goal itself). He lists the
   * parts that are done and nudges at the first that isn't, in the level's way of
   * answering (`Level.professor`; ADR 0047).
   */
  professor?: ProfessorLine[]
}

/**
 * How Professor Oktas answers the player who clicks him, as the levels go on (ADR 0047).
 * tells: Levels 1 to 3, the whole instruction ("Click the load balancer and …").
 * points: Levels 4 to 9, where to look ("Check the web fleet's subnets.").
 * asks: Levels 10 to 12, what's done, and what else the step needs, as a question.
 */
export const PROFESSOR_TONES = ['tells', 'points', 'asks'] as const
export type ProfessorTone = (typeof PROFESSOR_TONES)[number]

/** What Professor Oktas says about one part of a step's goal (ADR 0047). */
export type ProfessorLine = {
  /**
   * Once the part is done, after "So you've": "added the public route to the Internet
   * Gateway". Needed when the goal has more than one part.
   */
  done?: string
  /**
   * While the part isn't done, in a level where he tells (the whole instruction) or points
   * ("Check …"). Left out where he asks.
   */
  nudge?: string
}

/**
 * The config card sections that can pulse, and what the id after the colon names:
 * a security group, a route table, a load balancer (its listener or its targets), a
 * role (its statements or who wears it), an instance (the role it wears, or its size), an Auto
 * Scaling group (its scaling policy, its subnets or its minimum size), an RDS database
 * (Multi-AZ, or its encryption at rest), a network ACL (its rules), a subnet (which
 * network ACL it uses), a web ACL (its rules), a bucket (Block Public Access, or its
 * default encryption), a KMS key (what it protects) or an instance's shared folder.
 */
export const PULSE_SECTIONS = [
  'security-group',
  'route-table',
  'listener',
  'targets',
  'role-statements',
  'role-wearers',
  'instance-role',
  'instance-size',
  'group-scaling',
  'group-subnets',
  'group-size',
  'network-acl',
  'subnet-network-acl',
  'shared-folder',
  'copy-disk',
  'sign-in',
  'user-pool',
  'web-acl-rules',
  'database-multi-az',
  'bucket-bpa',
  'bucket-encryption',
  'database-encryption',
  'key-users',
  // Level 11: the bucket's event notification, and the function's trigger, output and role.
  'notification',
  'function-trigger',
  'function-output',
  'function-role',
  // Level 12: a hosted zone's records and failover; a distribution's origin, origin access
  // control and root object; a bucket's statement for CloudFront; a group's Spot option.
  'zone-records',
  'zone-failover',
  'distribution-origin',
  'distribution-access',
  'distribution-root',
  'bucket-policy',
  'group-purchase',
] as const

/**
 * Figures a narrator step may quote from a night of frames (Level 11's morning): the rows in
 * the frame log, the results saved, and what was set aside in a dead-letter queue ("frame
 * 312", or "6 frames"). Only steps after a night begins may quote them.
 */
export const FRAME_FIGURES = ['frames-logged', 'thumbnails-saved', 'frames-set-aside'] as const

/**
 * Figures a narrator step may quote from the last flight, written `{seats-sold}` in its
 * text (Level 12's morning): the seats booked before the app failed, the visitors who got
 * the back-soon page, the preview's views and terabytes from the edge, and how many times
 * the bucket was asked for each file. Each player's own night, so the words are always
 * true. Only steps from the level's `crowdFrom` step on may quote them.
 */
export const NARRATION_FIGURES = [
  ...FRAME_FIGURES,
  'seats-sold',
  'back-soon-visitors',
  'preview-views',
  'edge-terabytes',
  'requests-per-file',
] as const
export type NarrationFigure = (typeof NARRATION_FIGURES)[number]

/**
 * The biggest crowd a level may have: the ground has a place for this many Cloudlings,
 * so every one is drawn (src/game/crowdPlayback.ts).
 */
export const MAX_CROWD = 40
export type PulseSection = (typeof PULSE_SECTIONS)[number]

/** Three tiers, revealed one at a time. Hints carry no penalty. */
export type Hint = {
  objectiveId: string
  nudge: string
  pointer: { text: string; highlight?: string }
  /** The last word on it. May link to a fact card, for whoever reads that far (ADR 0074). */
  nearAnswer: string
}

/**
 * What can be lit through the dark while Professor Oktas shows the player round (ADR 0072): the
 * tray, the objectives, the stars, the buttons along the top, the banner below, the VPC, the
 * Cloudlings on the grass, or those and the room above them for what they say (`speech`); or
 * one subnet, `subnet:<id>`, or one cloud and its name, `cloud:<id>`.
 */
export const TOUR_LIGHTS = [
  'tray',
  'objectives',
  'stars',
  'buttons',
  'banner',
  'vpc',
  'cloudlings',
  'speech',
  'station',
] as const

/** How he sits in his cloud: a finger raised, pointing up and away to a side, or thumbs up. */
export const TOUR_POSES = ['idle', 'pointing', 'pointing-left', 'pleased'] as const
export type TourPose = (typeof TOUR_POSES)[number]

/** One thing Professor Oktas says on the tour, and what is lit while he says it. */
export type TourStop = { says: string; light: string[]; pose?: TourPose }

/**
 * Professor Oktas shows the player round the screen (Level 1, the training level; Simon, 29
 * December 2026: ADR 0072). A level with a tour doesn't count its steps.
 */
export type Tour = {
  /** In the middle of the dark screen, one after another, as the level opens. */
  opening: TourStop[]
  /**
   * What he says first instead, to a player who has just flown in with him (ADR 0077): they
   * have met.
   */
  arrival?: TourStop
  /** Then up in the high band, one for each of the narrator's steps, from the first. */
  steps: (TourStop & { step: string })[]
  /** His goodbye, at the step after those: then he dissolves, and the lights come up. */
  farewell: TourStop & { step: string }
}

/**
 * Scripted events on the level's timeline (src/engine/timeline.ts). So far: crowd
 * surges and crowd waves, which need the level to have a `crowd`. AZ and instance
 * failures will follow.
 */
export type LevelEvent = ScenarioEvent

/**
 * A link to a fact card under one step of a Cloudling's log. Where the log has the check more
 * than once (a reply meets a network ACL at each subnet), the link is under the last.
 */
export type LogCard = {
  kiteId: string
  leg: TraceStep['leg']
  check: TraceStep['check']
  /** Only where the check came out this way: a refusal, say. */
  result?: TraceStep['result']
  factCardId: string
  /** The words of the link. */
  text: string
}

export type Level = {
  id: number
  slug: string
  title: string
  /** One line: what the level teaches. */
  concept: string
  guidance: 'full' | 'hints' | 'minimal'
  /** How Professor Oktas answers when the player clicks him on a step (ADR 0047). */
  professor: ProfessorTone
  /**
   * The least-privilege star judges security groups' outbound rules as well as inbound
   * (ADR 0024: Levels 10 on). Left out, only inbound rules are judged.
   */
  judgeOutboundRules?: boolean
  /**
   * The Auto Scaling group card offers purchase options: an On-Demand base, and Spot
   * Instances above it (Level 12). Left out, every group is all On-Demand.
   */
  offersSpot?: boolean
  region: RegionCode
  azs: 1 | 2
  /** Narrator steps, in order. May be empty for unguided levels. */
  narration: NarrationStep[]
  /** Professor Oktas's tour of the screen, in the level a player starts with (ADR 0072). */
  tour?: Tour
  /**
   * What Professor Oktas says to a player who has just come to a new Region, from the high band
   * of a dark screen, before the narrator's first step (Levels 4, 7 and 10; ADR 0076).
   */
  greeting?: TourStop[]
  /**
   * The scene a player has at a "run-finished" step whose flight shows something the
   * finished level no longer has: Level 9 builds a bastion host, then takes it away.
   * Keyed by step id. Tests check each step's predicate against its checkpoint (and
   * every other step against the reference solution); Demo Mode can show them.
   */
  narrationCheckpoints?: Record<string, Scene>
  /** The scene the player starts from. Every level is self-contained. */
  initialScene: Scene
  /** Ids (resources, security groups, route tables, NACLs) the player may not change. */
  lockedIds: string[]
  palette: PaletteEntry[]
  /**
   * Ids of resources in the initial scene that the player may remove. Clouds the
   * player placed from the palette can always be removed; anything else stays unless
   * it is listed here. Taken out, from its card or by dragging it onto the tray, a
   * listed cloud goes into the tray as it was at the start of the level (ADR 0044).
   */
  removableIds?: string[]
  /**
   * EC2 instances whose size the player may change on their card (Level 4: sized for a
   * steady load). Cost and room follow the size. Left out, sizes are fixed.
   */
  resizableIds?: string[]
  /**
   * A warning shown before the player removes a cloud, by resource id, for clouds whose
   * removal would undo the level's work (Level 1's load balancer and gateway). The player
   * confirms or keeps the cloud. Leave out for no warnings.
   */
  removalWarnings?: Record<string, string>
  /**
   * Gateway endpoint services the player may add routes to. A gateway endpoint is a
   * route-table target, not a cloud, so it is offered on route cards rather than in
   * the palette. Leave out for levels that do not use them.
   */
  gatewayEndpoints?: ('s3' | 'dynamodb')[]
  population: Kite[]
  /**
   * The usual crowd of friendly visitors and how long the run lasts, for levels about
   * capacity and scaling. The crowd is simulated tick by tick (src/engine/crowd.ts),
   * changed by `events`, flown in the sky and reported on the weather station. The
   * named kites in `population` are its regulars: their own journeys are what the trace
   * inspector shows and what the least-privilege star is judged on.
   */
  crowd?: Crowd
  /**
   * Who the crowd's anonymous Cloudlings are, by their looks (`Kite.look`): everyone in the
   * crowd who is not one of `population` is one of these (Levels 4–6: the book fair's
   * visitors, ADR 0057), in this order while the crowd is small. The same face comes again
   * in other colours, well away from the last (ADR 0066: the art manifest has them). Left
   * out, they have the shared friendly look.
   */
  crowdLooks?: string[]
  /**
   * During a crowd's flight, the named Cloudlings outside the crowd (Level 4's red
   * Cloudling) fly their own journeys too, as in a flight without one. Left out, they
   * stand with their kites in hand while the crowd flies.
   */
  flyOutsideCrowd?: boolean
  /**
   * Trusted Advisor checks the sky after every flight (Level 4, src/engine/advisor.ts):
   * its report is in the side panel, and a level's predicates can ask about it. Needs a
   * crowd, whose CPU its utilization check reads.
   */
  trustedAdvisor?: boolean
  /**
   * What this level offers of a check's recommended action, by check id, shown under it
   * in Trusted Advisor's report while the check isn't green, after "In this level:". For
   * a check whose advice names something the level lacks: Level 4 has no Auto Scaling, and
   * its servers stay, so its notes say what is left to change. Written to follow the
   * label, so it starts in lower case. Needs `trustedAdvisor`.
   */
  advisorNotes?: Partial<Record<AdvisorCheckId, string>>
  /**
   * The time of day from each narrator step on, for the light over the sky (Level 12:
   * "16:00" as the preview goes live, "18:00" as bookings open). During a flight with a
   * clock, the clock decides. Left out, the sky stays in daylight.
   */
  timeOfDay?: { fromStep: string; time: string }[]
  /**
   * The narrator step from which flights play the crowd, its events and the audience
   * (Level 12: the build's flights are the named kites alone; the night starts at its
   * step). Left out, every flight plays them.
   */
  crowdFrom?: string
  /**
   * The night's pipeline (Level 11, src/engine/pipeline.ts): the frames one Cloudling's
   * approvals upload, and what happens to each after the bucket. Each flight plays the
   * night in force at the narrator's step.
   */
  pipeline?: Pipeline
  /**
   * The people watching a CloudFront distribution's files over the crowd's run (Level 12,
   * src/engine/edge.ts): counted, not drawn one by one. One viewer's journey per file
   * decides for all of them; the morning's numbers come from the count.
   */
  audience?: Audience
  events: LevelEvent[]
  objectives: Objective[]
  stars: {
    /** The third star. The first two are the same for every level. */
    wellArchitected: {
      text: string
      predicates: Predicate[]
      /**
       * Where Professor Oktas tells a player to look who keeps building without the star
       * (src/game/lastWords.ts, ADR 0070). May link to fact cards, as narration does.
       */
      hint: string
      /** What he says of it once it is earned, after "Outstanding work!". */
      earned: string
    }
  }
  hints: Hint[]
  /** Ids of fact cards (content/fact-cards.json) shown on the results card. */
  factCards: string[]
  /**
   * A line more under "What you learned" in the results, which may link to a fact card. The
   * `concept` above it can't: the menu shows that too.
   */
  footnote?: string
  /**
   * What Professor Oktas adds for a player who has all three stars and keeps building
   * (ADR 0074). May link to a fact card.
   */
  aside?: string
  /** Fact cards hidden in the Cloudlings' logs, for a player who reads them (ADR 0074). */
  logCards?: LogCard[]
  /** The intended finished scene. Hidden from players; used by tests and Demo Mode. */
  referenceSolution: Scene
}
