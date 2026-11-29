# 0025 — Level 10: the studio's web app, its artists, and Cognito sign-in

**Context.** Simon, 29 November 2026, after playing Level 10 through:

- **Too simplified.** "Imagine a small animation studio with a bunch of digital artists"
  with different jobs (storyboards, characters, colour, animation, supervisors), and
  "you need something that coordinates all of this."
- **The load balancer isn't the app.** "The ALB is simply the entry point. It doesn't
  provide a user interface, authentication or file management."
- **His suggestions:** a web front end, Amazon Cognito, a database and CloudWatch,
  "balanced against what comfortably fits on the screen". "Without a front end and some
  authentication it simplifies the scenario to the extent that it becomes misleading."

The most misleading part was security. Anyone on the internet could reach the asset
servers and fetch frames of an unreleased film.

**AWS facts.**

- **An ALB can sign people in.** An Application Load Balancer can authenticate users
  through an OIDC identity provider or an Amazon Cognito user pool, with an
  `authenticate-cognito` action on a listener rule.
- **HTTPS only.** That action works only on HTTPS listeners.
- **Visitors who aren't signed in** are sent to sign in, or refused, before anything is
  forwarded.
- **Tokyo is covered.** The integration is available in Asia Pacific (Tokyo)
  ([Authenticate users using an Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html)).
- **What stays with the app.** The load balancer gives no user interface and no file
  management.

**Decision: split across Levels 10 and 11** (agreed with Simon the same evening).

- **Level 10 gets sign-in and the story.**
  - **The app servers.** The asset servers become "Studio app A/B": the studio's web
    app, serving the pages the artists use and the logic behind them.
  - **Named artists with jobs and goals.** Each has a morning job and an afternoon job:

    | Artist                   | Morning                            | Afternoon            |
    | ------------------------ | ---------------------------------- | -------------------- |
    | Aoi, key animator        | uploads key frame 12               | key frame 13         |
    | Haruto, colour artist    | colours frame 12                   | frame 13             |
    | Mei, in-between animator | needs frame 12 for the in-betweens | still needs it       |
    | Ren, colour designer     | uploads colour key 3               | colour key 4         |
    | Sora, background painter | paints to colour key 3             | still waiting for it |

    Key frames, rather than storyboard frames, keep the animation pipeline accurate: an
    in-betweener draws between key frames.

  - **A sixth narrator step, "Evening".** Word of the short has got out, and a stranger,
    a red kite, has found the app's address. It arrives at that step (a kite's
    `appearsAt`), so it doesn't muddle the morning's lesson about lost frames.
  - **A second objective:** "The winter short stays secret: anyone who isn't a studio
    artist is stopped at sign-in" (`flows-stopped`, by `sign-in`).
  - **The fix.** An Amazon Cognito user pool, `studio-artists`, comes from the tray into
    the top band. On the load balancer's card, the listener's Sign-in setting is set to
    it. The artists are members (`signedIn`) and pass; the stranger has no account and
    never gets past the sign-in page.
  - **Hints.** The narrator names Cognito and the load balancer; the hints point at the
    listener.
- **Level 11 gets the coordination** (LEVEL_PLANS):
  - Cognito groups give each artist's sign-in a role, and the app decides what each
    role may do. Only a supervisor's approval goes through.
  - DynamoDB holds file metadata and workflow status.
  - A CloudWatch alarm watches the queue when the night's renders pile up.
- **Level 12:** the premiere site is the separate front end: S3 and CloudFront.

**The engine** (ENGINE section 20):

- **New resource.** `cognito-user-pool`, Regional, drawn as cirrus in the top band
  beside IAM, with a thread down to the load balancer that signs people in with it.
- **Listener sign-in.** A load balancer's `signInUserPoolId` adds a `sign-in` check after
  the listener (and WAF): pass for a `signedIn` flow, fail otherwise. It also fails when
  the pool is gone or the listener is HTTP.
- **Health checks are untouched.**
- **Edits.** Switching the listener to HTTP drops the sign-in, and so does removing the
  pool. A breach by a kite with a `file` says that nothing asked who they were.
- **Kites.**
  - `name` (who they are, shown under the trace's heading and in the pool's members);
  - `signedIn`;
  - `appearsAt`, which also marks the last flight out of date, as `moves` and `changes`
    do.
- **After the flight.** A breach counts as getting through for a kite's words and label
  afterwards (`gotThrough`).

**Consequences.**

- **Level 10 now has six narrator steps and two objectives.** The load balancer is open
  to edit, for its Sign-in setting and its security group, but cannot be removed.
- **Simplifications.** Sign-in is one check: a Cloudling has an account or it doesn't.
  Sign-in pages, tokens, app clients, MFA, authorisation inside the app, and Cognito's
  pricing are left out (SIMPLIFICATIONS rows 68–70).
- **Threats.** Level 10 gains a red kite: an outsider after unreleased work (THREATS).
- **Tests.**
  - `tests/engine/sign-in.test.ts`: open, signed in, no account, HTTPS only, a missing
    pool, health checks untouched.
  - `tests/game/sharedGround.test.ts`: the stranger's breach, then sign-in, then the
    stars.
  - `tests/game/store.test.ts`: the completing flight stays on show, now starting from
    the stranger's step.

**Addendum, 29 November 2026: names in the sky.** The artists' names were only in the
trace's small print, so the player met "Green kite" where the story said "Aoi". A named
Cloudling now shows its first name (the part of `name` before the first comma,
`splitName` in `src/game/labels.ts`) under it on the ground, in bold at the top of its
speech bubble, and at the start of its trace's heading (`traceTitles`). The role and the
kite's colour move to the trace's small print. Unnamed Cloudlings keep "Green kite",
"Red kite" or "Box kite". Tested in `tests/game/names.test.ts`.
