# 0045 — Simon's cloud correspondence for the final art

**Context.** Simon, 10 December 2026, with his first cloud pictures drawn: "the s3 is
cumulonimbus, the internetgateway is stratus, ec2 is altocumulus, and the load balancer
is stratocumulus. please adjust file reference names according to this cloud
correspondence now". Two differed from the game: the Internet Gateway was stratocumulus
and the load balancer cumulus. A picture's entry in `assets/manifest.json` is named for
its genus (`cloud.<genus>.<kind>`), so his file names and the entries would otherwise
disagree.

**Decision.**

1. **The Internet Gateway is stratus** (`cloud.stratus.internet-gateway`): the low cloud
   where kites come in from the ground, the family of Level 12's edge (Route 53 and
   CloudFront).
2. **The load balancer is stratocumulus** (`cloud.stratocumulus.load-balancer`): a broad
   sheet across both public subnets.
3. Unchanged: the S3 bucket is cumulonimbus, an EC2 instance altocumulus. **Auto Scaling
   fleet cloudlets use his EC2 instance picture** (`cloud.altocumulus.fleet-instance`
   names the same file, since the pictures arrived the same night), squashed about 4% to
   the cloudlet's 64 × 40.
4. The NAT Gateway, which Simon didn't mention, stays stratocumulus, now beside the load
   balancer in the public subnets rather than with the Internet Gateway.

`GENUS_OF` in `src/game/layout.ts` maps kinds to genera; the manifest's two entries were
renamed, `docs/ASSET_LIST.md` regenerated, and the placeholders take their new genus's
silhouette until the pictures arrive.

**Consequences.**

- **Cumulus has no service now.** The brief had every one of the ten genera carry a
  service family; the load balancer was cumulus's only one. The genus stays in the code
  (the placeholder start screen draws one), and which service, if any, takes it is
  Simon's call (the NAT Gateway is one candidate).
- The Field Guide to the Sky, still to be written, should list these.
- No player-facing text names a genus, so nothing in the levels changed.

**Addendum (10 December 2026).** Simon: "I think we should think about cloud types so
there is interesting variety. cumulus for the nat gateway is a good idea. cirrus for
roles and cognito is good." The NAT Gateway moves from stratocumulus to a small
fair-weather cumulus (`cloud.cumulus.nat-gateway`), so it no longer reads as a smaller
load balancer, and each of the ten genera now has a service. Where two services share a
genus, their pictures differ by species and by the object each carries.
