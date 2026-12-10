# 0048 — Level 1's instances let in the load balancer alone

**Context.** Simon, 10 December 2026: "On level 1 we need to change the security rules
for the private ec2. It is not configured on this level, but the default is bad
practise. It allows port 80 traffic from anywhere, which is a security risk. If any
attacked were to compromise anything inside the vpc then it could move laterally and
connect with those servers. Using 0.0.0.0/0 is always a red flag in security audits.
It's only level 1 and a learner might not notice, but a more experienced engineer
will - as I just did."

Level 1's two instances wear `ec2-app-sg`, locked, which let in HTTP 80 from Anywhere in
both the starting and the finished sky, while step 2 told the player that "each kind of
component opens only what it needs". AWS's guidance for a load balancer's targets:
"restrict the security groups associated with your targets to accept traffic solely
from the load balancer" ([Security groups for your Application Load
Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-update-security-groups.html)).
A rule from the VPC's own range would not do either: anything in the VPC could still
call the instances.

An audit of every level found no other such rule. Everything else that lets something
in from anywhere is an internet-facing load balancer on HTTPS 443, and Level 2's
`ec2-app-sg` starts open on purpose: closing it is that level's lesson, and its finished
sky is closed.

**Decision.**

1. **`ec2-app-sg` lets in HTTP 80 from `alb-sg` alone**, from the start, the
   security-group chaining Level 2 teaches. Only something wearing `alb-sg`, the load
   balancer, may call the instances; the other instance may not.
2. **`alb-sg` is in the starting sky**, worn by nothing until the load balancer is
   placed, because a rule can only name a group that exists (on AWS as here: the card
   reads `HTTP 80 from security group "alb-sg" (worn by nothing yet)`). The tray's load
   balancer no longer brings its own copy; placed, it wears this one, and step 6 still
   asks for its HTTPS rule.
3. **Step 2 says so**: "Their security group, ec2-app-sg, lets in HTTP 80 only from
   alb-sg, which the load balancer you are about to add will wear, so nothing else in the
   VPC can reach them." 325 characters, and it still fits the window.
4. **Taken out of the sky, the load balancer leaves `alb-sg` behind**, rules and all,
   because a rule in `ec2-app-sg` names it: on AWS a security group "can't be referenced
   by a rule in another security group" when it is deleted ([Delete an Amazon EC2
   security group](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/deleting-security-group.html)).
   `removeResource` already kept such a group (Level 12's `bookings-alb-sg`, which the
   fleet's group names). The tray's message now says when that happens: "Its security
   group, alb-sg, stays in the sky with its rules: a rule in ec2-app-sg names it." Put
   back, the load balancer wears it again.

**Alternatives considered.**

- **HTTP 80 from the VPC's range (10.0.0.0/16)** or from the public subnets' ranges:
  narrower than Anywhere, but anything there could still reach the instances, the
  lateral movement Simon names.
- **A rule naming `alb-sg` before it exists**: the card would read `security group "?"`
  until the load balancer arrived, and AWS refuses such a rule.
- **Resetting `alb-sg`'s rules when the load balancer goes back to the tray**, as its own
  settings are. A security group is a resource of its own, which AWS keeps while another
  group names it; the message says so instead.
- **Opening Level 2 with the group closed too.** Its lesson is closing it; it is its own
  sky (its targets need registering again), so Level 1 can show the pattern and Level 2
  why it matters.

**Consequences.**

- `tests/levels/securityGroupSources.test.ts`: in every finished sky only an
  internet-facing load balancer lets anything in from anywhere, and in every starting sky
  but Level 2's; Level 1's chained rule, its group in the sky from the start, the green
  kites through it with every star, one instance refused by the other, and the group that
  stays. With the old rule, six of its seven tests fail. `tests/ui/tray.test.ts`: the
  message.
- ADR 0044 gains a note on the group that stays.
