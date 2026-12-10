# 0050 — The first service clouds: fitted, and shown in the tray and the drag too

**Context.** Simon, 10 December 2026, after the prompts for the first five of the
remaining clouds (with the NAT Gateway's turnstile changed to his PO box) and his own
Cognito picture: "Ok they are there. Now complete the substitutions". All six have real
transparency. None was drawn at its box's proportions:

| Picture                         | Painting, as drawn  | Box      | Box shape |
| ------------------------------- | ------------------- | -------- | --------- |
| NAT Gateway (cumulus, a PO box) | 2277 × 1069, 2.13:1 | 104 × 50 | 2.08:1    |
| IAM role (cirrus, a hard hat)   | 2742 × 803, 3.41:1  | 130 × 50 | 2.60:1    |
| RDS database (altostratus)      | 3545 × 690, 5.14:1  | 124 × 34 | 3.65:1    |
| AWS WAF net                     | 5539 × 634, 8.74:1  | 300 × 30 | 10:1      |
| KMS key (cirrostratus)          | 2692 × 708, 3.80:1  | 120 × 40 | 3.00:1    |
| Cognito user pool (cirrus)      | 2638 × 1260, 2.09:1 | 130 × 50 | 2.60:1    |

The IAM role's and the KMS key's wisps ran off the sides of their pictures. Elsewhere,
three things drew clouds without their pictures' shapes: the tray stretched every
cloud's icon but the S3 tower's to 60 × 30 (the load balancer, about 4:1, to 2:1; the
WAF net, 10:1, to a sack), the cloud being dragged was always the placeholder, and the
KMS key's veil had a key drawn on it in code, "so it reads as a key before the final
art".

**Decision.**

1. **Each picture is fitted as the first clouds were** (`public/art/README.md`, "The
   clouds"): trimmed to its painting, fitted inside twice its box without stretching,
   centred, the spare left transparent. No box changed, so the layout didn't. The RDS
   sheet and the KMS veil read flatter than their boxes, the Cognito figure narrower,
   and the net hangs about 262 pixels wide under the load balancer's 300.
2. **The cut-off wisps fade out** over the last 4% at each side of the IAM role and the
   KMS key, instead of ending in a straight edge.
3. **The Auto Scaling group's picture is made from the EC2 instance's**: three of its
   cloudlets, two behind and one in front (`altocumulus-auto-scaling-group.webp`). It is
   drawn only in the tray and while the group is dragged; in the sky a group is still
   one fleet cloudlet per instance.
4. **The tray keeps each cloud's shape** (`trayIconSize` in `src/ui/panels.ts`): its box,
   scaled to fit the icon's 64 × 34 without stretching. A box flatter than 4:1 (the WAF
   net, the EFS mist) is drawn 4:1, deeper than it is, or it would be a line.
5. **The cloud being dragged is its picture**, pale and see-through as the placeholder
   ghost was, once the picture has arrived.
6. **The key drawn in code goes once the KMS key's picture is there**: its brass key is
   painted on the veil. The gold halo round the key, which every cloud it encrypts also
   wears, stays.

**Alternatives considered.**

- **Stretching each picture to its box**, as Simon chose for the S3 bucket: the hard hat,
  the database's disks, the key and the face would be squashed by a quarter or more.
- **Changing the boxes to the pictures' shapes**: the layout, its tests and the captions
  were placed around these boxes, and the fitted pictures sit inside them as they are.
- **Keeping the tray's 60 × 30 stretch**: the icons were the same size, but the load
  balancer's and the database's pictures were squeezed to half their width.

**Consequences.**

- The flat clouds (the load balancer, the database, the KMS key, CloudFront) are thinner
  strips in the tray than they were; the tall S3 tower is narrower.
- A cloud's colours are multiplied by its band's blue (the README), so the brass key,
  under the high band's, is a bronze-olive; the NAT Gateway's red PO box, under the
  palest, stays red. A detail drawn untinted over the cloud would keep the brass; not
  built.
- Tests: `tests/ui/trayIcon.test.ts`.
- To verify by a person (PROGRESS, "Not verified"): the six in their levels on Simon's
  screen, the tray, and a drag.
