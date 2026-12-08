// IAM identity policies: what a role is allowed to do.

import type { IamRole, ServiceAction } from './model'
import type { RuleMatch } from './trace'

export type IdentityDecision =
  | { verdict: 'explicit-deny'; index: number }
  /**
   * `index` is the first allow statement that applies; `indexes` is every one of them.
   * Any one allow is enough, so each covers the request (ADR 0041).
   */
  | { verdict: 'allow'; index: number; indexes: number[] }
  | { verdict: 'no-match' }

/**
 * AWS behaviour modelled: a request is denied unless a statement allows it
 * (implicit deny), and one matching Deny statement overrides every Allow.
 * This function reports what the role's own policy says; the caller combines it
 * with any resource policy (see s3.ts), because within one account an allow
 * from either side is enough.
 */
export function evaluateIdentityPolicy(
  role: IamRole,
  action: ServiceAction,
  resourceId: string,
): IdentityDecision {
  const applies = (statement: IamRole['statements'][number]) =>
    statement.actions.includes(action) &&
    (statement.resource === '*' || statement.resource === resourceId)

  const denyIndex = role.statements.findIndex((s) => s.effect === 'deny' && applies(s))
  if (denyIndex >= 0) return { verdict: 'explicit-deny', index: denyIndex }

  const allowIndexes = role.statements.flatMap((s, index) =>
    s.effect === 'allow' && applies(s) ? [index] : [],
  )
  const [allowIndex] = allowIndexes
  if (allowIndex !== undefined)
    return { verdict: 'allow', index: allowIndex, indexes: allowIndexes }

  return { verdict: 'no-match' }
}

/** The allow statements behind a decision, as the matches a trace records (ADR 0041). */
export function allowingStatements(
  role: IamRole,
  decision: Extract<IdentityDecision, { verdict: 'allow' }>,
  action: ServiceAction,
  resourceId: string,
): RuleMatch[] {
  return decision.indexes.map((index) => ({
    kind: 'role-statement',
    roleId: role.id,
    index,
    action,
    resourceId,
  }))
}
