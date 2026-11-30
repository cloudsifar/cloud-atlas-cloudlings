# 0028 — Security group rules can name Amazon S3's prefix list

**Context.** Simon, 30 November 2026, playing Level 11. He had given the app servers'
role `s3:Write` and added the S3 gateway endpoint to the private route table, and the
upload still stopped at the servers' security group:

> Security group "ec2-app-sg" has no outbound rule allowing HTTPS 443 to Amazon S3.

"Permissions are IAM based and don't need security group changes... at least that was
my understanding. Furthermore adding https 443 to everyone doesn't strike me as very
secure."

- **The stop is right, in AWS too.** IAM decides whether S3 accepts the request; the
  instance's security group decides whether the connection may leave at all. A new
  group's default outbound rule allows all traffic, so the group is usually invisible.
  Level 10 narrowed `ec2-app-sg`'s outbound rules to NFS only (ADR 0024), so S3 traffic
  is refused until a rule allows it.
- **The game's answer was wrong.** Its hint told the player to add HTTPS to anywhere
  (0.0.0.0/0), and the reference solution did the same. AWS recommends an outbound rule
  naming the S3 prefix list instead, whose ranges AWS keeps up to date
  ([S3 gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html),
  [re:Post: connect to S3 through a gateway endpoint](https://repost.aws/knowledge-center/connect-s3-vpc-endpoint)).
  The game had no way to name one.
- **The explanation didn't say why.** A player who knows IAM well, as Simon does, reads
  "no outbound rule" as the game confusing two layers.

**Decision.**

- **A new peer.** `SecurityGroupPeer` gains `{ kind: 'prefix-list', service: 's3' }`.
  It matches a connection to S3 (`ConnectionPeer.service`), by the gateway endpoint or
  a NAT gateway, and nothing else. `CidrPeer`, used by network ACLs, does not gain it:
  network ACLs can't reference prefix lists.
- **In the card,** outbound destinations include "Amazon S3 prefix list (pl-…, managed
  by AWS)" when the scene has a bucket. Inbound sources don't: nothing in the levels
  starts a connection from S3 to an instance.
- **The refusal explains the two layers.** An outbound refusal of S3 traffic adds that
  a role decides whether S3 accepts the request, the group decides whether it may
  leave, the default outbound rule allows everything but this group's was narrowed, and
  it needs a rule to the S3 prefix list.
- **Scoring.** With `judgeOutboundRules`, an outbound rule to anywhere or a range that
  only S3 traffic relied on is a least-privilege finding: "name Amazon S3's prefix list
  instead". HTTPS to anywhere still delivers the frames, as in AWS, so ★1 holds.
- **Level 11** uses the prefix list in its reference solution, and its hints say so.
- **SIMPLIFICATIONS row 80:** the list is named by service, not by its `pl-…` ID.

**Consequences.**

- `tests/engine/security-groups.test.ts` covers the default rule, a narrowed group, both
  routes to S3, and the list matching S3 alone; `tests/engine/scoring.test.ts` covers
  the finding; `tests/game/rainOnDemand.test.ts` plays the level with the prefix list
  and checks HTTPS to anywhere costs ★2.
- The scoring fixture's app servers, which upload through a NAT gateway, now name the
  prefix list. Their earlier rule, HTTPS to anywhere, was accepted as the right answer;
  AWS's recommendation says otherwise.
- Other AWS-managed prefix lists (DynamoDB, CloudFront's origin-facing list) can be
  added the same way. Level 12's CloudFront origin is a bucket, not an instance, so it
  doesn't need one.
