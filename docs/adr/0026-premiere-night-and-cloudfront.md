# 0026 — Level 12: premiere night, a separate VPC, and CloudFront

**Context.** Simon, 29 November 2026, after playtesting Level 10: "A narrative where the
studio is finishing their animated film and distributing it might work well, depending
on the services we use." The Tokyo levels become one arc: Level 10 makes the film,
Level 11 finishes it, Level 12 releases it.

The brief's Level 12 (Section 11, "The Grand Atlas") asks for a site that serves
customers over HTTPS and, when the application tier fails entirely, uses Route 53
failover to send them to an S3 static "back soon" page. Section 16 puts CloudFront out
of scope for v1.

**AWS facts.**

- **S3 website endpoints serve HTTP only.** They do not support HTTPS, and AWS points
  to Amplify Hosting or CloudFront for HTTPS
  ([Website endpoints](https://docs.aws.amazon.com/AmazonS3/latest/userguide/WebsiteEndpoints.html)).
  The brief's two requirements cannot both be met with S3 alone.
- **CloudFront reads a private bucket through origin access control (OAC).** OAC is the
  recommended way, over the legacy origin access identity, and it needs a regular
  bucket, not one configured as a website endpoint
  ([Restrict access to an Amazon S3 origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)).
  So the realistic setup keeps Block Public Access on and does not use S3 website
  hosting at all.
- **Route 53 active-passive failover.** A primary and a secondary record of the same
  name with the Failover routing policy; Route 53 answers with the secondary while the
  primary is unhealthy. An alias record can evaluate its target's health instead of
  using a separate health check
  ([Active-active and active-passive failover](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html)).
- **A certificate for CloudFront comes from US East (N. Virginia)**
  ([Requirements for using SSL/TLS certificates with CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html)).
  The brief assumes certificates, so this is a fact card, not a mechanic.

**Decisions** (Simon, the same evening):

1. **Add CloudFront**, against brief Section 16. "It's an important AWS service and as
   the game functions as broad and simplified tuition for cloud practitioner it's an
   important addition." It joins the edge family beside Route 53 (stratus, low band),
   as Cognito joined the identity family (ADR 0025). Recorded in PROGRESS as the second
   conflict between the brief and AWS documentation.
2. **A new, empty VPC, said in the story.** The studio keeps its production VPC
   (Levels 10–11) apart from the one that serves the public. This keeps the brief's
   empty start.
3. **Left out for now, as fact cards:** audience accounts (Cognito self-sign-up) and
   signed URLs or cookies for critics' preview copies. Open to change after playtesting.
4. **Engine additions are accepted:** Route 53 failover, CloudFront, and a failure of
   the whole application tier. Built in two passes: the engine and its tests first,
   then the level.

**Consequences.**

- **The plan** is in `docs/LEVEL_PLANS.md`, "Level 12, The Grand Atlas".
- **Scope of v1.** Simon plans to release with 12 playable levels, then fund more. The
  engine additions should stay region-agnostic and reusable, so later levels can use
  other regions and scenarios.
- **Not built yet.** Nothing in the engine changes with this ADR.

**Superseded in part by ADR 0036 (4 December 2026).** The story became a festival preview
and 5,000 seats; CloudFront is needed for the first star; the S3 website trap is dropped;
the third star is a cost-optimised bookings fleet with Spot; the level turns from dusk to
night. The AWS facts above stand.
