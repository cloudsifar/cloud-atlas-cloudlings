// Block Public Access and public bucket policies, in every level.
//
// AWS behaviour (Simon, 1 December 2026: the game let a public policy be added with Block
// Public Access on):
// - BlockPublicPolicy: with it on, S3 rejects a PutBucketPolicy whose policy allows public
//   access.
// - RestrictPublicBuckets: a public policy already stored no longer opens the bucket to
//   the public; AWS service principals and authorised users in the account keep access.
// - Turning Block Public Access on doesn't remove a stored policy.
// https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html
// https://docs.aws.amazon.com/AmazonS3/latest/API/API_PublicAccessBlockConfiguration.html

import { describe, expect, it } from 'vitest'
import { evaluateFlow, hasPublicStatement, isBucketPublic, type S3Bucket } from '../../src/engine'
import type { Scene } from '../../src/engine'
import { publicReadProblem, setBlockPublicAccess, setPublicRead } from '../../src/game/edits'
import { LEVELS } from '../../src/levels'
import { anonymousBucketRead, byId, sceneWith, uploadRequest } from '../engine/fixtures'

const bucketOf = (scene: Scene): S3Bucket => {
  const bucket = byId(scene.resources, 'photos')
  if (bucket.kind !== 's3-bucket') throw new Error('expected a bucket')
  return bucket
}
const withBlock = (on: boolean) => sceneWith((s) => (bucketOf(s).blockPublicAccess = on))

describe('a public bucket policy and Block Public Access', () => {
  it('refuses a public policy while Block Public Access is on, and says why', () => {
    const scene = withBlock(true)
    expect(publicReadProblem(scene, 'photos')).toContain(
      'S3 refuses a bucket policy that grants access to everyone',
    )
    const after = setPublicRead(scene, 'photos', true)
    expect(hasPublicStatement(bucketOf(after))).toBe(false)
    expect(after).toBe(scene)
  })

  it('allows it with Block Public Access off, which makes the bucket public', () => {
    const scene = withBlock(false)
    expect(publicReadProblem(scene, 'photos')).toBeNull()
    const after = setPublicRead(scene, 'photos', true)
    expect(isBucketPublic(bucketOf(after))).toBe(true)
    // The anonymous reader is hostile, so getting in is a breach.
    expect(evaluateFlow(after, anonymousBucketRead()).outcome).toBe('breach')
  })

  it('lets Block Public Access go on over a public policy: the policy stays, the public is shut out', () => {
    const open = setPublicRead(withBlock(false), 'photos', true)
    const closed = setBlockPublicAccess(open, 'photos', true)
    expect(hasPublicStatement(bucketOf(closed))).toBe(true)
    expect(isBucketPublic(bucketOf(closed))).toBe(false)
    expect(evaluateFlow(closed, anonymousBucketRead()).outcome).toBe('blocked')
    // The account's own role is still served.
    expect(evaluateFlow(closed, uploadRequest()).outcome).toBe('delivered')
    // And the statement can still be removed.
    expect(hasPublicStatement(bucketOf(setPublicRead(closed, 'photos', false)))).toBe(false)
  })

  it('holds in every level: no bucket behind Block Public Access can be given a public policy', () => {
    let checked = 0
    for (const level of LEVELS) {
      for (const scene of [level.initialScene, level.referenceSolution]) {
        for (const bucket of scene.resources) {
          if (bucket.kind !== 's3-bucket') continue
          // No level starts, or is solved, in a state AWS wouldn't allow.
          expect(bucket.blockPublicAccess && hasPublicStatement(bucket)).toBe(false)
          if (!bucket.blockPublicAccess || hasPublicStatement(bucket)) continue
          const after = setPublicRead(scene, bucket.id, true)
          const stillPrivate = after.resources.find((each) => each.id === bucket.id)
          expect(stillPrivate?.kind === 's3-bucket' && hasPublicStatement(stillPrivate)).toBe(false)
          checked += 1
        }
      }
    }
    // Levels 3 (the reference), 4, 9 and 11 (start and reference), and 8's reference.
    expect(checked).toBeGreaterThanOrEqual(7)
  })
})
