# 0024 — Least privilege judges outbound rules, from Level 10 on

**Context.** Simon, 29 November 2026, looking at Level 10's `alb-sg`: "Outbound rules
(allow only): All traffic to Anywhere (0.0.0.0/0). http 80 to the ec2-sg is the sort of
least privilege principle we are trying to teach in these lessons."

- **Before this, outbound rules were never judged.** The least-privilege star looked at
  inbound security group rules only (SIMPLIFICATIONS row 66, ADR 0022). Every level
  starts its groups with AWS's default "all traffic out" rule, which would otherwise
  always cost the star.
- **AWS recommends more.** For an internet-facing Application Load Balancer with
  instance targets, the recommended outbound rules go to the instance security group,
  on the instance listener port and the health check port
  ([Security groups for your Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-update-security-groups.html)).
- **EFS needs only one side.** The instances need an outbound NFS rule to the mount
  target's group. The mount target's group needs no outbound rule
  ([EFS network access](https://docs.aws.amazon.com/efs/latest/ug/network-access.html)).

**Decision.**

- **A level opts in** with `judgeOutboundRules: true`. Levels 10–12 do; Levels 1–9 are
  unchanged, as Simon has played them and they teach inbound rules first.
- **What counts as a finding** (`scoreScene`, `{ judgeOutbound }`). Outbound rules are
  measured like inbound ones, from what the friendly kites relied on:
  - an outbound rule nothing relied on ("Security groups are stateful: replies need no
    outbound rule");
  - all traffic, where one port would do;
  - an address range, when every connection that relied on it went to another tier
    that wears security groups ("name that tier's security group instead").

  A rule that reaches outside the VPC, such as HTTPS to S3 through a NAT gateway, may
  name a range. The match records whether the other end wears groups
  (`peerWearsGroups`).

- **Level 10's scene.**
  - `alb-sg` is no longer locked, and starts with AWS's default "All traffic to
    Anywhere". The reference narrows it to HTTP 80 to `ec2-app-sg`, which also carries
    the health checks.
  - `efs-sg` arrives from the tray with AWS's default outbound rule. A mount target
    never starts a connection, so the reference removes it.
  - `ec2-app-sg` already starts with no outbound rules; the player adds NFS to
    `efs-sg`. All traffic, or NFS to the VPC's range, would cost ★2.
- **The narrator's last step** says "From here on, outbound rules count for least
  privilege too". The findings name each rule.
- **A locked cloud's card** now says when its security group is still open to edit:
  "This cloud is locked in this level, but its security group is not."

**Consequences.**

- **Level 10's ★2 asks for three outbound changes:** narrow `alb-sg`, remove `efs-sg`'s
  default rule, and keep `ec2-app-sg`'s rule to one port and the mount target's group.
- **Levels 11 and 12** set `judgeOutboundRules` too (LEVEL_PLANS).
- **Tests.**
  - `tests/engine/scoring.test.ts`, "least privilege, outbound": off by default, all
    traffic, a range to another tier, an unused rule, and HTTPS to the internet
    accepted.
  - `tests/game/sharedGround.test.ts`: the playthrough narrows both groups, and the
    servers' outbound rule is judged too.
