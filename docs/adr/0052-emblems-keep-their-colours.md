# 0052 — A cloud's emblem keeps its own colours

**Context.** Every cloud's picture is multiplied by its band's blue (the art README), so
near-neutral pencil work keeps its look while the bands read apart. A strongly coloured
emblem does not survive it: Simon's brass KMS key, under the high band's blue, came out a
bronze-olive (ADR 0050), and no colour multiplied by blue comes out brass or yellow. His
redesigned Lambda function carries a thick yellow lightning bolt in the shape of a lambda,
in the Regional column's blue, where it would turn a muddy yellow-green. Simon, 14
December 2026: "Ok good idea to cut things out and preserve colour."

On the bolt itself, since lightning in the sky means a zone failing (ADR 0014): "This is
more symbolic - a quick flash process inside the cloud, rather than the catastrophic
weather event outage". An emblem drawn on a cloud is not an effect in the sky, and Level
11, the only level with Lambda, has no zone failure.

**Decision.**

1. **A cloud may have an emblem layer** (`emblem` in the manifest): its coloured emblem,
   cut out of its picture, the same size, drawn over the tinted cloud in its own colours.
2. **Grey and red still tint the emblem**, so a failing or compromised cloud reads as one
   all over (`stateTint` in `src/game/render.ts`, `emblemTint` on a cloud's look).
3. **The emblem is cut out by its colour**: its hue and saturation, with the dark ink
   outlining it, small holes filled, and only large pieces kept. It goes through the same
   trim, feathering and fitting as its picture, so the two line up.
4. **The first is the KMS key's brass** (`cirrostratus-kms-key-emblem.webp`), which now
   matches the gold halo of the key and of every cloud it encrypts. The Lambda bolt will
   be the second.

**Alternatives considered.**

- **No band tint on such clouds**: the KMS veil and the Lambda lens would lose the blue
  that says where they belong.
- **Recolouring the emblem so the tint lands on its colour**: blue can only darken and
  cool, so there is no brass or yellow that multiplies to brass or yellow.
- **Asking Simon for each emblem as a separate picture**: more work for him, when an
  emblem of a distinct colour can be cut from the picture he has made.

**Consequences.**

- The NAT Gateway's red PO box keeps the tint: red survives the palest blue.
- The emblem is drawn wherever the cloud is: in the sky, in the tray and while dragged.
- Tests: `tests/game/art.test.ts` checks that an emblem belongs to a cloud with a picture,
  at the picture's size.
- To verify by a person: the brass key in Levels 8 and 9 (PROGRESS, "Not verified").
