# 0022 — Level 10 after Simon's first play: one connection, both ends, no detour

**Context.** Simon played Level 10 on 29 November 2026 and found it incoherent.

- **Partial results.** He added NFS from `ec2-app-sg` on `efs-sg` and flew. Two artists
  got frame 12, and three did not, stopped by `app-acl` in Private subnet A. Nothing
  said why some got through and others didn't.
- **An answer that depended on nothing.** He then let NFS in on `app-acl`. The artist
  fetching colour key 3 got it, while the artist uploading it was still blocked.
- **Rules added, then removed.** The traces led him to add NFS and ephemeral ports on
  `app-acl`. After he added the second mount target, the score said nothing needed them,
  and he only got ★2 back by removing them. "It asks me to add permissions for nfs 2049
  and ephemeral ports, and then remove them."
- **The bubbles.** After an artist had frame 12, its bubble still asked if frame 12 was
  in. One bubble ("Colour key 3: the lilac evening sky over the river") read as said by
  the wrong Cloudling.
- **Kites gone.** The green kites of artists who got their frame disappeared.
- **His question.** If the mount target needs NFS 2049 in, don't the instances need TCP
  2049 out?

**What was actually happening.**

- **Why some, and not others.** With one mount target, in Private subnet A, server A's
  NFS stays inside its subnet, and network ACLs never check traffic within a subnet.
  Server B's crosses into Private subnet A, so `app-acl` checks it both ways. So A's
  artists got through and B's did not. That much was correct AWS behaviour, but the
  level never showed it.
- **The engine bug.** Once NFS was let in, the mount target's replies to server B were
  still turned away, at Private subnet B's inbound. The engine had already recorded the
  colour key as saved before checking those replies. In AWS, NFS runs over TCP, and the
  client "must be able to make a TCP connection to NFS port 2049 of a mount target and
  receive return traffic"
  ([EFS network access](https://docs.aws.amazon.com/efs/latest/ug/network-access.html)).
  A connection whose replies are turned away never opens, so nothing is written. The
  game was wrong.
- **The detour.** Every rule the traces asked for was really needed for the cross-zone
  path. The second mount target made that path, and those rules, unnecessary. The
  scoring was consistent, but the level had steered him into building something it then
  marked down.
- **The outbound rule.** Yes: the instances' group must allow NFS 2049 out to the mount
  target's group (same page). `ec2-app-sg` had AWS's default "all traffic out", so it
  never showed. On `app-acl`, the outbound ephemeral rule (1024–65535) also happened to
  cover 2049.
- **Kites.** The brief (Section 5) says a delivered kite vanishes into the cloud, and
  rain falls on the Cloudling. That left the Cloudlings that got an answer
  empty-handed, like ones that had lost their kites.
- **The bubble.** It sat up and to the left of its speaker, so with Cloudlings 112 px
  apart it hung over the neighbour.
- **Found on the way: the completing flight went stale, in every level.** Since the
  Level 9 fix that marks a flight out of date when a Cloudling moves (ADR 0020), the
  store compared each Cloudling's move step with the id of the step after the current
  one. Past the last step that id is undefined, and so is the move step of every
  Cloudling that never moves. So the flight that completed a level was marked out of
  date at once: the side panel's objectives and stars went blank, and the kites reset.
  This very likely explains the Level 9 run where Simon couldn't see his ★2 and ★3, and
  saw all three on the next flight (28 November).

**Decision.**

- **Engine.** On a shared folder flow, the mount target's replies are checked before
  the file is saved or fetched. If they are turned away, the kite is blocked there, and
  the trace says the connection never opened, so nothing was saved or fetched. A read
  of a file nobody managed to save says that its upload may have been turned away
  earlier in the flight.
- **The level.**
  - **No custom network ACL.** The private subnets use the default one. NFS between a
    server and a mount target in another subnet is still checked by network ACLs: the
    engine, the card and ENGINE section 19 say so.
  - **`ec2-app-sg` starts with no outbound rules** (the studio's app tier is locked
    down; replies to the load balancer need none, because groups are stateful). An NFS
    connection now needs a rule at each end, out from `ec2-app-sg` and in to `efs-sg`.
    Until both exist, no artist gets anything.
  - **Progress is all or nothing.** The first fix moves every kite's stop from the
    servers' group to the mount target's group, and the second gets every artist
    their frame. Server B uses the mount target in zone a, and its trace says so (two
    stars). A mount target in Private subnet B earns the third, and no rule the
    player added becomes unnecessary.
  - **Hints.** The second hint names both ends of the connection; the near answer gives
    both rules and the mount target.
- **Speech.** A kite may have `saysAfter: { delivered, failed }`, said when the
  Cloudling is clicked after its kite has landed. Level 10's artists say what they got,
  or didn't, and their opening lines say "I'm uploading …" where they upload. Bubbles
  in every level are now centred above their speaker and its kite.
- **Kites come back.** In every level, after the rain, a delivered kite fades back
  into its Cloudling's hand. This changes the brief's Section 5 at Simon's request.
- **A failed kite falls to the ground** (added the same evening). With delivered kites
  back in hand, a friendly kite that only sagged back to its Cloudling (26 px lower)
  looked the same: on his first try of the revision, Simon saw "all 5 cloudlings
  received a response and celebrated" at step 1, where artists 3 and 5 fail. His own
  build, run headlessly here, failed them both every time, as do the source and the
  tests; a rerun showed him the same. Now a stopped friendly kite drops to the ground
  beside its Cloudling on a slack string: up is an answer, on the ground is none.
- **The store.** A Cloudling's move is matched only against a real step, and a test
  in `tests/game/store.test.ts` checks that the completing flight stays on show in
  Levels 8, 9 and 10.

**Consequences.**

- **Network ACLs and EFS are no longer in a level.** The cross-zone, cross-ACL
  behaviour is in the engine and its tests: `tests/engine/storage.test.ts` now also
  shows that a connection whose replies are turned away saves nothing.
- **Outbound rules aren't scored.** As in every level, the least-privilege star judges
  only inbound security group rules. "All traffic out" on `ec2-app-sg` would still earn
  ★2 (SIMPLIFICATIONS; a candidate for Levels 11–12 if Simon wants outbound judged).
- **The results card still opens before the endings finish.** It also covers most of
  the kites back in hand until it is closed. "Delay the results card" stays in
  PROGRESS's smaller jobs.

**Addendum, 23 December 2026 (ADR 0061).** An answered kite no longer comes back to the
hand: it stays up where its connection ends, in every level.
