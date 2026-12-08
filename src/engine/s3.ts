// Amazon S3 access decisions: identity policy + bucket policy + Block Public Access.

import { allowingStatements, evaluateIdentityPolicy } from './iam'
import type {
  BucketPolicyStatement,
  CloudFrontDistribution,
  IamRole,
  S3Bucket,
  ServiceAction,
} from './model'
import type { CheckKind, CheckOutcome, RuleMatch } from './trace'

/** Who is asking. Nobody in the game holds access keys, so a caller is a role or anonymous. */
export type Caller =
  | { kind: 'anonymous' }
  /**
   * `description` names the role as the trace should, e.g. 'the execution role "x" of the
   * Lambda function "y"'; left out, "the IAM role "x"".
   */
  | { kind: 'role'; role: IamRole; description?: string }
  /** An instance with no role attached has no credentials at all. */
  | { kind: 'no-credentials'; description: string }
  /**
   * A CloudFront distribution with origin access control (Level 12): it signs its
   * requests as the CloudFront service, on behalf of this distribution. Block Public
   * Access doesn't stop it: a policy that admits one distribution doesn't make a bucket
   * public. Without origin access control CloudFront asks as anyone (`anonymous`).
   */
  | { kind: 'distribution'; distribution: CloudFrontDistribution }

export type BucketAccessDecision = CheckOutcome & { check: CheckKind }

/**
 * AWS behaviour modelled: a bucket is public only if Block Public Access is off
 * AND its policy grants access to everyone.
 */
export function isBucketPublic(bucket: S3Bucket): boolean {
  return !bucket.blockPublicAccess && hasPublicStatement(bucket)
}

export function hasPublicStatement(bucket: S3Bucket): boolean {
  return bucket.policy.some((s) => s.effect === 'allow' && s.principal.kind === 'everyone')
}

function findStatement(
  bucket: S3Bucket,
  effect: 'allow' | 'deny',
  action: ServiceAction,
  principalMatches: (principal: BucketPolicyStatement['principal']) => boolean,
): number {
  return bucket.policy.findIndex(
    (s) => s.effect === effect && s.actions.includes(action) && principalMatches(s.principal),
  )
}

/**
 * Every allow statement of the bucket policy that covers the request, as the matches a
 * trace records: any one of them is enough (ADR 0041).
 */
function allowingBucketStatements(
  bucket: S3Bucket,
  action: ServiceAction,
  principalMatches: (principal: BucketPolicyStatement['principal']) => boolean,
): RuleMatch[] {
  return bucket.policy.flatMap((s, index) =>
    s.effect === 'allow' && s.actions.includes(action) && principalMatches(s.principal)
      ? [{ kind: 'bucket-statement' as const, bucketId: bucket.id, index, action }]
      : [],
  )
}

/**
 * AWS behaviour modelled, in the order AWS evaluates it:
 *  1. An explicit deny in any applicable policy wins.
 *  2. Anonymous callers: Block Public Access, when on, overrides any policy that
 *     grants access to everyone. With it off, only a public policy statement grants access.
 *  3. Roles in the same account: an allow in the role's identity policy OR in the
 *     bucket policy is enough.
 *  4. Otherwise the request is implicitly denied.
 */
export function evaluateBucketAccess(
  bucket: S3Bucket,
  caller: Caller,
  action: ServiceAction,
): BucketAccessDecision {
  if (caller.kind === 'no-credentials') {
    return {
      check: 'iam',
      result: 'fail',
      ruleRef: 'no IAM role attached',
      explanation: `${caller.description} has no IAM role, so it has no credentials to sign the request. S3 refuses it.`,
    }
  }

  if (caller.kind === 'anonymous') {
    if (bucket.blockPublicAccess) {
      return {
        check: 'block-public-access',
        result: 'fail',
        ruleRef: 'Block Public Access: on',
        explanation:
          action === 's3:List'
            ? `Listing a bucket (s3:ListBucket) shows every file's name and size. Block Public Access is on for "${bucket.name}", and nothing grants listing to anyone, so the list is refused. AWS calls denying public listing a security best practice.`
            : `Block Public Access is on for "${bucket.name}". It overrides any policy that would open the bucket to everyone, so an anonymous request is refused.`,
      }
    }
    const everyone = (principal: BucketPolicyStatement['principal']) =>
      principal.kind === 'everyone'
    if (findStatement(bucket, 'deny', action, everyone) >= 0) {
      return {
        check: 'bucket-policy',
        result: 'fail',
        ruleRef: 'bucket policy: explicit deny',
        explanation: `The bucket policy of "${bucket.name}" explicitly denies ${action} to everyone.`,
      }
    }
    const allowIndex = findStatement(bucket, 'allow', action, everyone)
    if (allowIndex >= 0) {
      return {
        check: 'bucket-policy',
        result: 'pass',
        ruleRef: `bucket policy: allow ${action} to everyone`,
        matched: { kind: 'bucket-statement', bucketId: bucket.id, index: allowIndex, action },
        allowedBy: allowingBucketStatements(bucket, action, everyone),
        explanation: `Block Public Access is off and the bucket policy of "${bucket.name}" allows ${action} to everyone, so anyone on the internet may do this.${
          bucket.encryption.kind === 'sse-kms'
            ? ' Switching the bucket to SSE-KMS changed how new objects are encrypted, not who may read them: the objects already stored keep the SSE-S3 encryption they were written with, and S3 decrypts them for anyone the bucket lets in.'
            : ''
        }`,
      }
    }
    return {
      check: 'bucket-policy',
      result: 'fail',
      ruleRef: 'implicit deny',
      explanation: `Nothing in the bucket policy of "${bucket.name}" allows ${action} to everyone, so an anonymous request is denied by default.`,
    }
  }

  if (caller.kind === 'distribution') return distributionAccess(bucket, caller.distribution, action)

  const role = caller.role
  const who = caller.description ?? `the IAM role "${role.name}"`
  const Who = who.charAt(0).toUpperCase() + who.slice(1)
  // A bucket statement applies to this role if it names the role or names everyone.
  // (With Block Public Access on, a public statement still covers principals inside
  // the bucket owner's own account; it is anonymous and cross-account callers that are cut off.)
  const coversRole = (principal: BucketPolicyStatement['principal']) =>
    principal.kind === 'everyone' || (principal.kind === 'role' && principal.roleId === role.id)

  const identity = evaluateIdentityPolicy(role, action, bucket.id)
  if (identity.verdict === 'explicit-deny') {
    return {
      check: 'iam',
      result: 'fail',
      ruleRef: `role "${role.name}": explicit deny`,
      explanation: `${Who} has a statement that explicitly denies ${action} on the S3 bucket "${bucket.name}". An explicit deny overrides every allow.`,
    }
  }
  if (findStatement(bucket, 'deny', action, coversRole) >= 0) {
    return {
      check: 'iam',
      result: 'fail',
      ruleRef: 'bucket policy: explicit deny',
      explanation: `The bucket policy of "${bucket.name}" explicitly denies ${action}. An explicit deny overrides every allow.`,
    }
  }
  if (identity.verdict === 'allow') {
    return {
      check: 'iam',
      result: 'pass',
      ruleRef: `role "${role.name}": allow ${action}`,
      matched: {
        kind: 'role-statement',
        roleId: role.id,
        index: identity.index,
        action,
        resourceId: bucket.id,
      },
      // Within one account an allow from either side is enough, so the bucket policy's
      // allows cover the request too.
      allowedBy: [
        ...allowingStatements(role, identity, action, bucket.id),
        ...allowingBucketStatements(bucket, action, coversRole),
      ],
      explanation: `${Who} allows ${action} on the S3 bucket "${bucket.name}".`,
    }
  }
  const bucketAllowIndex = findStatement(bucket, 'allow', action, coversRole)
  if (bucketAllowIndex >= 0) {
    return {
      check: 'iam',
      result: 'pass',
      ruleRef: `bucket policy: allow ${action}`,
      matched: { kind: 'bucket-statement', bucketId: bucket.id, index: bucketAllowIndex, action },
      allowedBy: allowingBucketStatements(bucket, action, coversRole),
      explanation: `The bucket policy of "${bucket.name}" allows ${action} for this role. Within one account, an allow from the bucket policy is enough.`,
    }
  }
  return {
    check: 'iam',
    result: 'fail',
    ruleRef: 'implicit deny',
    // Within one account, an allow in the role or in the bucket policy is enough; the
    // usual fix for your own role is the role. The bucket policy is named only when it
    // has statements, so a player isn't sent to open the bucket to everyone.
    explanation: `${Who} does not allow ${action} on the S3 bucket "${bucket.name}"${
      bucket.policy.length > 0 ? ', and nor does its bucket policy' : ''
    }. IAM denies anything that is not explicitly allowed: add ${action} on "${bucket.name}" to the role.`,
  }
}

/**
 * A CloudFront distribution's request to its origin bucket, signed through origin access
 * control. Only the bucket policy can admit it, with a statement whose principal is the
 * CloudFront service and whose condition names this distribution. AWS recommends
 * granting it s3:GetObject (the game's s3:Read), and denying listing to the public.
 * https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html
 */
function distributionAccess(
  bucket: S3Bucket,
  distribution: CloudFrontDistribution,
  action: ServiceAction,
): BucketAccessDecision {
  const coversDistribution = (principal: BucketPolicyStatement['principal']) =>
    principal.kind === 'distribution' && principal.distributionId === distribution.id
  if (findStatement(bucket, 'deny', action, coversDistribution) >= 0)
    return {
      check: 'bucket-policy',
      result: 'fail',
      ruleRef: 'bucket policy: explicit deny',
      explanation: `The bucket policy of "${bucket.name}" explicitly denies ${action} to the CloudFront distribution "${distribution.name}".`,
    }
  const allowIndex = findStatement(bucket, 'allow', action, coversDistribution)
  if (allowIndex >= 0)
    return {
      check: 'bucket-policy',
      result: 'pass',
      ruleRef: `bucket policy: allow ${action} to "${distribution.name}"`,
      matched: { kind: 'bucket-statement', bucketId: bucket.id, index: allowIndex, action },
      allowedBy: allowingBucketStatements(bucket, action, coversDistribution),
      explanation: `The bucket policy of "${bucket.name}" allows ${action} to the CloudFront service, for requests on behalf of the distribution "${distribution.name}" only. Origin access control signs the request, so the bucket can stay private.`,
    }
  return {
    check: 'bucket-policy',
    result: 'fail',
    ruleRef: 'implicit deny',
    explanation:
      action === 's3:List'
        ? `Nothing in the bucket policy of "${bucket.name}" lets the distribution "${distribution.name}" list the bucket (s3:ListBucket). Good: it only needs to read single files.`
        : `Nothing in the bucket policy of "${bucket.name}" allows ${action} to the CloudFront distribution "${distribution.name}". With origin access control, the bucket policy must name the distribution: add a statement allowing ${action} to it.`,
  }
}
