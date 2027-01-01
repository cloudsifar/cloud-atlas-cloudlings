# 0068 — The bucket behind glass

**Context.** Simon, 24 December 2026, asking for the art of the shell that flashed when Block
Public Access turned a kite away:

> I think the protective shell needs roughly the same dimensions as the s3 cloud, so it looks
> like the cloud is sat inside a vast bell jar

and that evening:

> Does the skyway connect after s3 public access has been turned off? Wondering whether we can
> generate something for the bucket endpoint, like a glass tube that runs from the vpc into the
> side of the bell jar, just where the straight edge of the jar begins. Visually it's as though S3
> is behind thick impenetrable glass, and theres another glass tube acting as a conduit to the vpc.

The picture has to be true of S3:

- Block Public Access stops public access and nothing else. A request signed for a principal the
  policies allow gets in from anywhere: through a NAT gateway (Level 3), from CloudFront with
  origin access control (Level 12), from a Lambda function (Level 11).
  <https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html>
- A gateway endpoint is a route. It gives no permission, and it works the same whether Block
  Public Access is on or off.
  <https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html>
- To make the endpoint the only way in takes a bucket policy with a condition on
  `aws:SourceVpce`, which no level has.
  <https://docs.aws.amazon.com/AmazonS3/latest/userguide/example-bucket-policies-vpc-endpoint.html>

**Decision.**

1. **The jar is Block Public Access.** It stands over a bucket for as long as that is on, not only
   when it has just worked. It comes down over the cloud when the switch is turned on, and lifts
   away when it is turned off.
2. **A stranger is stopped at the glass**, which lights up, with a red ripple where the kite hit.
3. **A signed request goes through the glass** and leaves a pale ripple. The jar is a guest list,
   not a wall, and this is where the player can see it.
4. **The pipe is the S3 gateway endpoint.** It is worked out from the route tables by the engine's
   own rule (`resolveRoute`), so it is there exactly when traffic would use it, jar or no jar. It
   runs level from the edge of the VPC (item 8), through a brass flange in the jar's side,
   into the cloud. Uploads and their answers go along it.
5. **A server whose role is refused gets as far as the flange.** The road is open; the permission
   is missing.
6. **The painting is never squashed.** Its knob, dome and rim are drawn at their own size and only
   the straight sides are stretched, which look the same all the way down. Level 11's two buckets
   are half height, so theirs are short, and have no knob.
7. **The narrator and the cards say so.** Level 3 names the glass, Level 4 calls the endpoint a
   glass pipe, and Level 8's last step says that the glass lowers. The cards for S3 and for the
   gateway endpoint say what the two stand for, under "Simplified in this game".

8. **The pipe starts at the VPC's border, and each subnet that uses it says so** (1 January 2027).
   It started at the edge of private subnet B, which made the endpoint look like B's. Simon asked
   whether it should reach across to subnet A as well. Drawn that way, it covered the server the
   player moves into B, and made the endpoint look like A's. An endpoint belongs to a VPC, and a
   subnet uses it if its route table has the route, so a private subnet whose table has it is
   labelled "✓ S3: routes to the gateway endpoint", as a public one is labelled for the Internet
   Gateway. Simon chose that from three pictures, and had the brass collars cut to half their
   width: the two fittings at the VPC's border stood too close.
   An upload's drops still cross subnet B on their way from A. Simon decided to leave that: they are
   seen to travel across it, where the pipe looked joined to it.
   <https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html>

**Consequences.**

- `construct.bucket-shell` and `construct.skyway` are gone from the manifest. `construct.bell-jar`,
  `construct.glass-tube`, `construct.tube-flange` and `construct.tube-collar` take their place.
- The breach's smoke on Level 8 lies at the foot of the bucket's cloud, with no glass to hold it.
- `tests/game/glass.test.ts` holds the jar to Block Public Access and the pipe to the route, in
  every level, and each to nothing of the other.
