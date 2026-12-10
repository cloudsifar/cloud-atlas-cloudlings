// The engine's public surface. Other layers import from here, never from the
// individual rule modules, so the engine can be reorganised without touching them.

export * from './model'
export * from './trace'
export {
  PORT_OPTIONS,
  describePort,
  portOptionCovers,
  HTTP_PORT,
  HTTPS_PORT,
  MYSQL_PORT,
} from './ports'
export { cidrContains, addressInSubnet } from './address'
export {
  evaluateFlow,
  healthyTargets,
  sharedFolderReachable,
  aliasTargetHealthy,
  ENGINE_PORT,
} from './flow'
export { answerAddress, hostOf, type AddressAnswer } from './dns'
export {
  evaluateDistributionRequest,
  simulateAudience,
  EDGE_LOCATIONS,
  type Audience,
  type AudienceRecord,
  type PreviewFile,
} from './edge'
export type { RouteOffers } from './flow'
export { evaluateKeyUse, needsKeyCheck } from './kms'
export {
  simulatePipeline,
  clockAt,
  ASYNC_RETRY_DELAYS,
  type AlarmStatus,
  type FrameRecord,
  type FunctionFailure,
  type NightSchedule,
  type PipelineRecord,
  type PipelineTick,
  type UploadBatch,
} from './pipeline'
export {
  expandAutoScalingGroups,
  groupInstances,
  groupInstanceId,
  runningCount,
} from './autoScaling'
export {
  simulateCrowd,
  deliveredShare,
  REQUESTS_PER_TICK,
  LAUNCH_TICKS,
  SCALE_IN_TICKS,
  HEALTH_CHECK_TICKS,
  FAILOVER_TICKS,
  type AlarmState,
  type CrowdFlight,
  type CrowdRecord,
  type TickRecord,
  type ZoneCount,
} from './crowd'
export {
  crowdTimeline,
  surgeKitesAt,
  surgeWindow,
  waveCrowdAt,
  failedZonesAt,
  type AppFailure,
  type AzFailure,
  type Crowd,
  type CrowdMoment,
  type CrowdSurge,
  type CrowdWave,
  type ScenarioEvent,
  type SpotReclaim,
} from './timeline'
export { resolveRoute, isPublicSubnet, type RouteDecision, type RouteQuery } from './routing'
export { evaluateSecurityGroups, type ConnectionPeer } from './securityGroups'
export { evaluateNetworkAcl, NETWORK_ACL_RULE_QUOTA } from './networkAcls'
export {
  evaluateWebAcl,
  describeWafRule,
  ORDINARY_RATE,
  RATE_WINDOW_MINUTES,
  LOWEST_RATE_LIMIT,
} from './waf'
export { evaluateIdentityPolicy } from './iam'
export { evaluateBucketAccess, isBucketPublic, hasPublicStatement, type Caller } from './s3'
export { validateScene, type SceneProblem } from './validate'
export {
  evaluateObjectives,
  evaluatePredicate,
  type FlowRun,
  type FlowSelector,
  type Objective,
  type ObjectiveResult,
  type Predicate,
  excusedTick,
  type CrowdExcuse,
} from './predicates'
export { sameRule, scoreScene, type Finding, type RuleRef, type ScoringOptions } from './scoring'
export { tidyUpNotes, type TidyNote } from './tidy'
export {
  costOfScene,
  coinsFor,
  fleetCostOfRun,
  instanceCoins,
  natDataCoins,
  NAT_CONNECTIONS_PER_COIN,
  type CostLine,
  type SceneCost,
} from './cost'
export {
  ADVISOR_CHECK_IDS,
  advisorUsage,
  trustedAdvisor,
  statusAtLeast,
  worseStatus,
  LOW_UTILIZATION_CPU,
  LOW_UTILIZATION_DAYS,
  type AdvisorCategory,
  type AdvisorCheck,
  type AdvisorCheckId,
  type AdvisorFinding,
  type AdvisorStatus,
  type AdvisorUsage,
} from './advisor'
