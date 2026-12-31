// Every shipped level must be valid, unsolved at the start, and solvable.

import { describe, expect, it } from 'vitest'
import { isPublicSubnet } from '../../src/engine'
import { FACT_CARDS, LEVELS, populationAt, runLevel, validateLevel } from '../../src/levels'

/** Levels 1–3 are the beginner levels: every setting the narrator asks for pulses. */
const BEGINNER_LEVELS = 3

/** The words as shown: a fact card link as its words, a figure as up to seven characters. */
const shownLength = (text: string) =>
  text.replace(/\[([^\]]*)\]\(card:[^)]*\)/g, '$1').replace(/\{[a-z-]+\}/g, '1234567').length

describe('shipped levels', () => {
  it('has levels numbered from 1 with no gaps', () => {
    expect(LEVELS.map((level) => level.id)).toEqual(LEVELS.map((_, index) => index + 1))
  })

  for (const level of LEVELS) {
    describe(`Level ${level.id}: ${level.title}`, () => {
      it('validates against the schema', () => {
        expect(validateLevel(level, Object.keys(FACT_CARDS))).toEqual([])
      })

      it('starts unsolved: the initial scene fails at least one objective', () => {
        const run = runLevel(level, level.initialScene)
        expect(run.objectives.some((objective) => !objective.met)).toBe(true)
        expect(run.starCount).toBe(0)
      })

      it('is solvable: the reference solution meets every objective and earns three stars', () => {
        const run = runLevel(level, level.referenceSolution)
        expect(run.objectives.filter((objective) => !objective.met)).toEqual([])
        expect(run.findings).toEqual([])
        expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: true })
        // Nor does it hold a rule that only repeats another (ADR 0041).
        expect(run.notes).toEqual([])
      })

      it('has narrator steps the reference solution can complete', () => {
        // Every "scene" trigger must be true in the finished scene, or the narrator would stick.
        const run = runLevel(level, level.referenceSolution)
        level.narration.forEach((step, index) => {
          // A flight that must show something ("add this rule and fly") must show it in
          // the reference solution too, or, for a step whose flight shows something the
          // finished level no longer has (Level 9's bastion host), in the scene the level
          // names for that step, flown with the Cloudlings where they stand at that step.
          const predicate =
            step.advanceWhen.kind === 'scene' || step.advanceWhen.kind === 'run-finished'
              ? step.advanceWhen.predicate
              : undefined
          if (!predicate) return
          const checkpoint =
            step.advanceWhen.kind === 'run-finished'
              ? level.narrationCheckpoints?.[step.id]
              : undefined
          // A flight is flown with the Cloudlings as they stand at its step (a moved one, one
          // on its next turn, one not there yet), as the player flies it.
          const result = runLevel(
            { ...level, objectives: [{ id: step.id, text: step.id, predicate }] },
            checkpoint ?? level.referenceSolution,
            checkpoint || step.advanceWhen.kind === 'run-finished' ? index : undefined,
          ).objectives[0]
          expect(result?.met, `narration step "${step.id}"`).toBe(true)
        })
        expect(run.kiteRuns.length).toBe(level.population.length)
      })

      it('aims every red kite at something the internet can actually reach', () => {
        // An attacker on the internet can only address a public endpoint: an
        // internet-facing load balancer, S3, an instance with a public address (Level
        // 9's bastion host, which the player builds from the tray), a NAT Gateway's
        // Elastic IP address (Level 4: it carries nothing in), or, in Level 12, an address
        // in a public hosted zone (Route 53 answers anyone) or a CloudFront distribution
        // (its edge locations answer anyone). An EC2 instance in a private subnet has no
        // route from an internet gateway and only a private address, so a red kite never
        // aims at one (docs/THREATS.md). A Cloudling's later turns count too.
        // https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html
        // https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html
        // https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/CreatingHostedZone.html
        for (const kite of level.population) {
          const journeys = [kite, ...(kite.then ?? [])]
          let kind = kite.kind
          let destinationId = kite.destinationId
          for (const journey of journeys) {
            kind = journey.kind ?? kind
            destinationId = journey.destinationId ?? destinationId
            if (kind !== 'hostile') continue
            // Level 4's NAT Gateway is in the starting sky, gone from the solution.
            const target = [
              ...level.referenceSolution.resources,
              ...level.palette.map((entry) => entry.resource),
              ...level.initialScene.resources,
            ].find((resource) => resource.id === destinationId)
            const publicSubnet = (subnetId: string) => {
              const subnet = level.initialScene.subnets.find((each) => each.id === subnetId)
              return subnet !== undefined && isPublicSubnet(level.initialScene, subnet)
            }
            const reachable =
              target?.kind === 'load-balancer' ||
              target?.kind === 's3-bucket' ||
              target?.kind === 'route53-zone' ||
              target?.kind === 'cloudfront-distribution' ||
              (target?.kind === 'nat-gateway' && publicSubnet(target.subnetId)) ||
              (target?.kind === 'ec2-instance' && target.publicAddress === true)
            expect(reachable, `red kite "${kite.id}" aims at ${target?.kind}`).toBe(true)
          }
        }
      })

      it('tells the player to fly in every step that waits for a flight', () => {
        // A step that moves on only after a run shows no Next button, so its text must
        // say what to do once the change is made (Simon, Level 7 step 5).
        for (const step of level.narration) {
          if (!['run-finished', 'level-complete'].includes(step.advanceWhen.kind)) continue
          expect(step.text, `narration step "${step.id}"`).toMatch(/\bfly\b/i)
          // Its "not yet" words replace the text after a flight that fell short (ADR 0031).
          if (step.notYet !== undefined)
            expect(step.notYet, `narration step "${step.id}", not yet`).toMatch(/\bfly\b/i)
        }
      })

      it('keeps every narrator step to about 330 characters, so the step counter stays in view', () => {
        for (const step of level.narration) {
          for (const words of [step.text, step.notYet]) {
            if (words === undefined) continue
            expect(shownLength(words), `narration step "${step.id}"`).toBeLessThanOrEqual(330)
          }
        }
      })

      if (level.id <= BEGINNER_LEVELS) {
        it('points at the card section for every step that asks for a setting to change', () => {
          // Beginner levels pulse the section heading the player has to change (ADR 0008).
          // Placing a cloud is not a setting: the tray highlight covers that.
          for (const step of level.narration) {
            if (step.advanceWhen.kind !== 'scene') continue
            if (step.advanceWhen.predicate.kind === 'resource-exists') continue
            expect(step.pulse?.length ?? 0, `narration step "${step.id}"`).toBeGreaterThan(0)
          }
        })
      }
    })
  }
})

describe('validateLevel', () => {
  const broken = (change: (level: Record<string, unknown>) => void) => {
    const copy = structuredClone(LEVELS[0]) as unknown as Record<string, unknown>
    change(copy)
    return validateLevel(copy, Object.keys(FACT_CARDS))
  }

  it('rejects a value that is not an object', () => {
    expect(validateLevel('nope', [])).toEqual(['level: expected an object'])
  })

  it('names the field when a required field is missing or mistyped', () => {
    expect(broken((level) => delete level.title)).toContain('title: expected a string')
    expect(broken((level) => (level.region = 'mars-1'))[0]).toMatch('region:')
  })

  it('rejects a kite aimed at something the level can never contain', () => {
    const errors = broken(
      (level) => ((level.population as { destinationId: string }[])[0]!.destinationId = 'nowhere'),
    )
    expect(errors[0]).toMatch('population[0].destinationId')
  })

  it('rejects a Cloudling address outside the documentation ranges', () => {
    const errors = broken((level) => ((level.population as { ip: string }[])[0]!.ip = '8.8.8.8'))
    expect(errors[0]).toMatch('population[0].ip')
  })

  // A Cloudling's look names its pictures, cloudling.<look>.<mood> (ADR 0057).
  it('rejects a look that is not lower-case words joined by hyphens, or is a side’s own', () => {
    for (const look of ['Lena', 'lena smith', '', 'friendly', 'costume', 7]) {
      const errors = broken((level) => ((level.population as { look: unknown }[])[0]!.look = look))
      expect(errors[0], String(look)).toMatch('population[0].look: expected a look')
    }
    expect(
      broken((level) => ((level.population as { look: unknown }[])[0]!.look = 'virginia-1')),
    ).toEqual([])
  })

  it('rejects anonymous Cloudlings for a crowd the level does not have', () => {
    expect(broken((level) => (level.crowdLooks = ['visitor-woman']))).toContain(
      'crowdLooks: the level has no crowd to give them to',
    )
  })

  it('rejects a reference solution that changes something locked', () => {
    const errors = broken((level) => {
      const scene = level.referenceSolution as {
        securityGroups: { id: string; inbound: unknown[] }[]
      }
      scene.securityGroups.find((group) => group.id === 'sg-app')!.inbound = []
    })
    expect(errors).toContain(
      'referenceSolution: "sg-app" is locked but differs from the initial scene',
    )
  })

  it('rejects a reference solution that uses a cloud the palette does not offer', () => {
    const errors = broken((level) => (level.palette = []))
    expect(
      errors.some((error) => error.includes('neither in the initial scene nor in the palette')),
    ).toBe(true)
  })

  describe('crowds and events', () => {
    // Level 5's crowd, which comes in waves; Level 4's is steady and short, and has none.
    const crowdLevel = LEVELS.find((level) =>
      level.events.some((event) => event.kind === 'crowd-arrives'),
    )
    const brokenCrowd = (change: (level: Record<string, unknown>) => void) => {
      const copy = structuredClone(crowdLevel) as unknown as Record<string, unknown>
      change(copy)
      return validateLevel(copy, Object.keys(FACT_CARDS))
    }
    // The shipped crowd level uses waves. The surge rules are checked on a copy of it
    // with a valid surge in place of its waves, then broken one rule at a time.
    type Surge = { atTick: number; peakKitesPerTick: number; kind: string }
    const withSurge = (level: Record<string, unknown>) => {
      level.events = [
        { kind: 'crowd-surge', atTick: 3, rampTicks: 4, holdTicks: 6, peakKitesPerTick: 30 },
      ]
      return (level.events as Surge[])[0]!
    }
    type Wave = { kind: string; atTick: number; cloudlings: number }
    const wavesOf = (level: Record<string, unknown>) => level.events as Wave[]

    it('accepts the copy with a valid surge, so the surge checks below start from a valid level', () => {
      expect(brokenCrowd((level) => withSurge(level))).toEqual([])
    })

    it('ships at least one level with a crowd, so these checks are exercised', () => {
      expect(crowdLevel).toBeDefined()
    })

    it('rejects anonymous Cloudlings for the crowd that are not looks', () => {
      expect(brokenCrowd((level) => (level.crowdLooks = []))).toContain(
        'crowdLooks: expected a list of looks',
      )
      expect(brokenCrowd((level) => (level.crowdLooks = ['visitor-woman', 'Visitor']))).toContain(
        'crowdLooks[1]: expected a look: lower-case words joined by hyphens ("lena", "virginia-1"), not friendly, hostile, operator, hood-down, costume',
      )
    })

    it('rejects a crowd aimed at something that is not a load balancer', () => {
      const errors = brokenCrowd(
        (level) => ((level.crowd as { loadBalancerId: string }).loadBalancerId = 'nowhere'),
      )
      expect(errors[0]).toMatch('crowd.loadBalancerId')
    })

    it('rejects people only asking in a crowd that comes and goes, or more than there are', () => {
      const asking = (many: number, events: unknown) =>
        brokenCrowd((level) => {
          level.events = events
          Object.assign(level.crowd as object, {
            onlyAsking: many,
            backendCall: { destinationId: 'photos', action: 's3:Write' },
          })
        }).filter((error) => error.startsWith('crowd.onlyAsking'))
      expect(asking(2, [])).toEqual([])
      expect(asking(2, crowdLevel!.events)).toEqual([
        'crowd.onlyAsking: only for a crowd that never changes, with no events',
      ])
      for (const many of [0, 1.5, crowdLevel!.crowd!.kitesPerTick + 1])
        expect(asking(many, [])).toEqual([
          'crowd.onlyAsking: expected a whole number of the crowd, from 1',
        ])
    })

    it('rejects a crowd address outside the documentation ranges', () => {
      const errors = brokenCrowd((level) => ((level.crowd as { ip: string }).ip = '8.8.8.8'))
      expect(errors[0]).toMatch('crowd.ip')
    })

    it('rejects a surge that is still going when the run ends', () => {
      const errors = brokenCrowd((level) => (withSurge(level).atTick = 25))
      expect(errors.some((error) => error.includes('must be over before the run ends'))).toBe(true)
    })

    it('rejects a surge no bigger than the usual crowd', () => {
      const errors = brokenCrowd((level) => (withSurge(level).peakKitesPerTick = 2))
      expect(errors[0]).toMatch('peakKitesPerTick')
    })

    it('rejects an event it does not know', () => {
      const errors = brokenCrowd((level) => (wavesOf(level)[0]!.kind = 'meteor-strike'))
      expect(errors[0]).toMatch('events[0].kind')
    })

    it('rejects a surge or a wave in a level with no crowd', () => {
      const noCrowd = (keepSurge: boolean) =>
        brokenCrowd((level) => {
          if (keepSurge) withSurge(level)
          delete level.crowd
        })
      expect(
        noCrowd(true).some((error) => error.includes('surge needs the level to have a crowd')),
      ).toBe(true)
      expect(
        noCrowd(false).some((error) => error.includes('wave needs the level to have a crowd')),
      ).toBe(true)
    })

    it('rejects an objective about the surge in a level that has none', () => {
      const errors = brokenCrowd((level) => {
        const [objective] = level.objectives as { predicate: Record<string, unknown> }[]
        objective!.predicate = { kind: 'crowd-delivered-at-least', percent: 95, during: 'surge' }
      })
      expect(errors.some((error) => error.includes('has no crowd surge'))).toBe(true)
    })

    it('rejects a wave outside the run or with nobody in it', () => {
      expect(brokenCrowd((level) => (wavesOf(level)[0]!.atTick = 99))[0]).toMatch(
        'events[0].atTick',
      )
      expect(brokenCrowd((level) => (wavesOf(level)[0]!.cloudlings = 0))[0]).toMatch(
        'events[0].cloudlings',
      )
    })

    it('rejects more Cloudlings leaving than have arrived', () => {
      const errors = brokenCrowd((level) => {
        const leaving = wavesOf(level).find((wave) => wave.kind === 'crowd-leaves')
        if (leaving) leaving.cloudlings += 30
      })
      expect(errors.some((error) => error.includes('more Cloudlings have left than arrived'))).toBe(
        true,
      )
    })

    it('rejects a crowd bigger than the ground has room for', () => {
      const errors = brokenCrowd((level) => (wavesOf(level)[0]!.cloudlings = 60))
      expect(errors.some((error) => error.includes('the ground has room for'))).toBe(true)
    })

    it('rejects a quiet-start star in a level whose crowd is busy from the first tick', () => {
      const errors = brokenCrowd((level) => (wavesOf(level)[0]!.atTick = 0))
      expect(errors.some((error) => error.includes('quiet start'))).toBe(true)
    })
  })

  it('rejects a pulse that names an unknown section or id', () => {
    const errors = broken((level) => {
      const steps = level.narration as { pulse?: string[] }[]
      if (steps[0]) steps[0].pulse = ['listener:no-such-thing']
    })
    expect(errors[0]).toMatch('narration[0].pulse')
  })

  it('rejects a narration link to a fact card that does not exist', () => {
    const errors = broken((level) => {
      const steps = level.narration as { text: string }[]
      if (steps[0]) steps[0].text = 'Read about [bastion hosts](card:no-such-card) first.'
    })
    expect(errors[0]).toMatch('narration[0].text')
    expect(errors[0]).toMatch('no-such-card')
  })

  it('accepts a narration link to a fact card that exists', () => {
    const errors = broken((level) => {
      const steps = level.narration as { text: string }[]
      if (steps[0]) steps[0].text = 'Read about [bastion hosts](card:concept-bastion-host) first.'
    })
    expect(errors).toEqual([])
  })

  for (const field of ['hint', 'earned'] as const)
    it(`checks Professor Oktas's words on the third star: ${field} (ADR 0070)`, () => {
      type Star = Record<'hint' | 'earned', string | undefined>
      const withWords = (words: string | undefined) =>
        broken((level) => {
          ;(level.stars as { wellArchitected: Star }).wellArchitected[field] = words
        })
      expect(withWords(undefined)).toEqual([
        'stars.wellArchitected: expected { text, predicates, hint, earned }',
      ])
      expect(withWords(' ')[0]).toMatch(`stars.wellArchitected.${field}`)
      expect(withWords('See [this](card:no-such-card).')[0]).toMatch('no-such-card')
      expect(withWords('See [this](card:concept-bastion-host).')).toEqual([])
    })

  it('refuses closing words that a failed flight could bring on (ADR 0071)', () => {
    // Levels 4 to 7 went on to them after any flight at all (29 December 2026).
    type Step = { advanceWhen: { kind: string } }
    const refused = (errors: string[]) => {
      expect(errors).toHaveLength(1)
      expect(errors[0]).toMatch('must wait for "level-complete"')
    }
    const anyFlight = broken((level) => {
      const steps = level.narration as Step[]
      steps.at(-2)!.advanceWhen = { kind: 'run-finished' }
    })
    refused(anyFlight)
    const itself = broken((level) => {
      const steps = level.narration as Step[]
      steps.at(-1)!.advanceWhen = { kind: 'level-complete' }
    })
    refused(itself)
  })

  describe('"not yet" words, after a flight that fell short (ADR 0031)', () => {
    const rain = LEVELS.find((level) => level.slug === 'rain-on-demand')
    type Step = { id: string; notYet?: string; advanceWhen: { kind: string } }
    const brokenRain = (change: (steps: Step[]) => void) => {
      const copy = structuredClone(rain) as unknown as Record<string, unknown>
      change(copy.narration as Step[])
      return validateLevel(copy, Object.keys(FACT_CARDS))
    }
    const index = (steps: Step[], id: string) => steps.findIndex((step) => step.id === id)

    it('accepts them on a step that waits for a flight with a predicate', () => {
      expect(brokenRain(() => undefined)).toEqual([])
    })

    it('rejects them on a step that moves on with Next, or after any flight', () => {
      const onNext = brokenRain((steps) => {
        steps[index(steps, 'welcome')]!.notYet = 'Not yet: fly the kites again.'
      })
      expect(onNext).toEqual([
        'narration[0].notYet: only a step that waits for a flight with a predicate, or for the level to be complete, can say "not yet"',
      ])
      const anyFlight = brokenRain((steps) => {
        steps[index(steps, 'first-flight')]!.notYet = 'Not yet: fly the kites again.'
      })
      expect(anyFlight[0]).toMatch('narration[3].notYet: only a step that waits')
    })

    it('rejects empty words, and a link to a fact card that does not exist', () => {
      expect(
        brokenRain((steps) => {
          steps[index(steps, 'upload')]!.notYet = ' '
        }),
      ).toEqual(["narration[4].notYet: expected the narrator's words"])
      const errors = brokenRain((steps) => {
        steps[index(steps, 'upload')]!.notYet = 'See [endpoints](card:no-such-card), then fly.'
      })
      expect(errors[0]).toMatch('narration[4].notYet: links to a fact card "no-such-card"')
    })
  })

  describe('a night by the clock, spread over the minutes (ADR 0033)', () => {
    const rain = LEVELS.find((level) => level.slug === 'rain-on-demand')
    type Night = { ticks: number; startsAt?: string; uploads: Record<string, unknown>[] }
    const brokenNight = (change: (night: Night) => void) => {
      const copy = structuredClone(rain) as unknown as { pipeline: { nights: Night[] } }
      change(copy.pipeline.nights[1]!)
      return validateLevel(copy, Object.keys(FACT_CARDS))
    }

    it('accepts eight hours from 22:00, a frame a minute', () => {
      expect(brokenNight(() => undefined)).toEqual([])
    })

    it('rejects a clock time that is not one', () => {
      for (const startsAt of ['24:00', '9pm', '22:60'])
        expect(
          brokenNight((night) => {
            night.startsAt = startsAt
          }),
          startsAt,
        ).toEqual(['pipeline.nights[1].startsAt: expected a clock time, "22:00"'])
    })

    it('rejects frames spread past the end of the night', () => {
      const errors = brokenNight((night) => {
        night.ticks = 400
        night.uploads = [{ atTick: 0, count: 480, label: 'scene 4', perTick: 1 }]
      })
      expect(errors.some((error) => error.startsWith('pipeline.nights[1].uploads[0]:'))).toBe(true)
    })

    it('allows a night of up to a day of minutes', () => {
      expect(
        brokenNight((night) => {
          night.ticks = 1441
        }),
      ).toContain(
        'pipeline.nights[1].ticks: expected a whole number from 1 to 1440 (a day of minutes)',
      )
    })
  })

  describe('the festival: addresses, turns, the night and its figures (ADR 0036)', () => {
    const festival = LEVELS.find((level) => level.slug === 'opening-night')
    const brokenFestival = (change: (level: Record<string, unknown>) => void) => {
      const copy = structuredClone(festival) as unknown as Record<string, unknown>
      change(copy)
      return validateLevel(copy, Object.keys(FACT_CARDS))
    }
    type KiteJson = Record<string, unknown> & { id: string; then?: Record<string, unknown>[] }
    const kite = (level: Record<string, unknown>, id: string) =>
      (level.population as KiteJson[]).find((each) => each.id === id)!

    it('accepts Level 12 as it ships', () => {
      expect(brokenFestival(() => undefined)).toEqual([])
    })

    it('rejects a kite at a hosted zone asking for an address it has no record for', () => {
      const errors = brokenFestival((level) => (kite(level, 'mei').address = 'tickets'))
      expect(errors.some((error) => error.includes('population[1].address'))).toBe(true)
    })

    it('rejects an address on a kite that isn’t aimed at a hosted zone', () => {
      const errors = brokenFestival((level) => {
        kite(level, 'mei').destinationId = 'preview-bucket'
      })
      expect(errors.some((error) => error.includes('only a kite aimed at a Route 53'))).toBe(true)
    })

    it('rejects turns out of the narrator’s order, or at a step that doesn’t exist', () => {
      const backwards = brokenFestival((level) => kite(level, 'anonymous').then!.reverse())
      expect(backwards.some((error) => error.includes('turns must follow'))).toBe(true)
      const nowhere = brokenFestival(
        (level) => (kite(level, 'anonymous').then![0]!.atStep = 'nope'),
      )
      expect(nowhere.some((error) => error.includes('there is no narrator step "nope"'))).toBe(true)
    })

    it('checks the address after each turn: a turn to a hosted zone must ask for a record', () => {
      const errors = brokenFestival(
        (level) => (kite(level, 'anonymous').then![1]!.address = 'tickets'),
      )
      expect(errors.some((error) => error.includes('population[3].then[1].address'))).toBe(true)
    })

    it('lowers the anonymous Cloudling’s hood at the night, green kite in hand, and gives her name: a paying customer has one', () => {
      const night = festival!.narration.findIndex((step) => step.id === 'night')
      const before = populationAt(festival!, night - 1).find((each) => each.id === 'anonymous')!
      expect(before).toMatchObject({
        hood: 'up',
        kind: 'hostile',
        name: 'Anonymous',
        look: 'akane-hooded',
      })
      const after = populationAt(festival!, night).find((each) => each.id === 'anonymous')!
      expect(after).toMatchObject({
        hood: 'down',
        kind: 'friendly',
        name: 'Akane, ticket holder',
        look: 'akane',
      })
      // She keeps all three to the end of the level.
      const last = populationAt(festival!, festival!.narration.length - 1)
      expect(last.find((each) => each.id === 'anonymous')).toMatchObject({
        hood: 'down',
        name: 'Akane, ticket holder',
        look: 'akane',
      })
    })

    it('rejects a turn to a look that is not one', () => {
      const errors = brokenFestival(
        (level) => (kite(level, 'anonymous').then![2]!.look = 'hood-down'),
      )
      expect(
        errors.some((error) => error.startsWith('population[3].then[2].look: expected a look')),
      ).toBe(true)
    })

    it('rejects a hood that is neither up nor down, and a turn naming no one', () => {
      const hood = brokenFestival((level) => (kite(level, 'anonymous').hood = 'off'))
      expect(hood).toContain('population[3].hood: expected "up" or "down"')
      const turnHood = brokenFestival(
        (level) => (kite(level, 'anonymous').then![2]!.hood = 'sideways'),
      )
      expect(turnHood).toContain('population[3].then[2].hood: expected "up" or "down"')
      const nameless = brokenFestival((level) => (kite(level, 'anonymous').then![2]!.name = ' '))
      expect(nameless).toContain('population[3].then[2].name: expected a name')
    })

    it('rejects a crowd starting step, a time of day or a figure that doesn’t exist', () => {
      expect(brokenFestival((level) => (level.crowdFrom = 'later'))).toContain(
        'crowdFrom: there is no narrator step "later"',
      )
      const late = brokenFestival(
        (level) => ((level.timeOfDay as { time: string }[])[0]!.time = '25:00'),
      )
      expect(late).toContain('timeOfDay[0].time: expected a time of day like "16:00"')
      const figure = brokenFestival(
        (level) => ((level.narration as { text: string }[])[0]!.text = 'Sold: {tickets-sold}.'),
      )
      expect(figure).toContain('narration[0].text: there is no figure "{tickets-sold}"')
    })

    it('rejects a figure quoted before the night has flown', () => {
      const errors = brokenFestival(
        (level) => ((level.narration as { text: string }[])[0]!.text = '{seats-sold} so far.'),
      )
      expect(errors.some((error) => error.includes('quotes the night'))).toBe(true)
    })

    it('rejects an application failure or a Spot reclaim outside the night', () => {
      const failure = brokenFestival((level) => {
        const events = level.events as { kind: string; atTick: number; loadBalancerId?: string }[]
        events.find((each) => each.kind === 'app-failure')!.loadBalancerId = 'nowhere'
      })
      expect(
        failure.some((error) => error.includes('loadBalancerId: expected a load balancer')),
      ).toBe(true)
      const reclaim = brokenFestival((level) => {
        const events = level.events as { kind: string; atTick: number }[]
        events.find((each) => each.kind === 'spot-reclaim')!.atTick = 415
      })
      expect(reclaim.some((error) => error.includes('the reclaim must be over'))).toBe(true)
    })

    it('allows a night with a clock up to 480 minutes, and a crowd without one only 120', () => {
      const long = brokenFestival((level) => ((level.crowd as { ticks: number }).ticks = 481))
      expect(
        long.some((error) =>
          error.startsWith('crowd.ticks: expected a whole number from 1 to 480'),
        ),
      ).toBe(true)
      const unclocked = brokenFestival(
        (level) => delete (level.crowd as { startsAt?: string }).startsAt,
      )
      expect(
        unclocked.some((error) =>
          error.startsWith('crowd.ticks: expected a whole number from 1 to 120'),
        ),
      ).toBe(true)
    })

    it('rejects an audience at an address the reference solution has no record for', () => {
      const errors = brokenFestival(
        (level) => ((level.audience as { address: string }).address = 'films'),
      )
      expect(errors).toContain(
        'audience.address: expected a record in a hosted zone of the reference solution',
      )
    })
  })

  it('rejects a Cloudling with nothing to say', () => {
    const errors = broken((level) => {
      const kites = level.population as { says: string }[]
      if (kites[0]) kites[0].says = ''
    })
    expect(errors[0]).toMatch('population[0].says')
  })

  it('rejects a removable cloud that is not in the starting sky, or is in the palette too', () => {
    // Taken out, it goes into the tray as it was at the start (ADR 0044): it must have a
    // start, and only one place in the tray.
    expect(broken((level) => (level.removableIds = ['nowhere']))).toContain(
      'removableIds: "nowhere" is not a cloud in the initial scene',
    )
    expect(
      broken((level) => {
        // Level 1's Internet Gateway, from its palette, in its starting sky as well.
        level.removableIds = ['igw']
        const palette = level.palette as { resource: { id: string } }[]
        const gateway = palette.find((entry) => entry.resource.id === 'igw')?.resource
        ;(level.initialScene as { resources: unknown[] }).resources.push(structuredClone(gateway))
      }),
    ).toContain('removableIds: "igw" is in the palette too, so the tray would hold it twice')
  })

  it('rejects a removal warning for a cloud the player cannot remove', () => {
    const errors = broken((level) => (level.removalWarnings = { 'app-a': 'Careful!' }))
    expect(errors[0]).toMatch('removalWarnings.app-a')
  })

  it('rejects an advisor note with no Trusted Advisor, for an unknown check, or unwritten', () => {
    expect(broken((level) => (level.advisorNotes = { 'ec2-az-balance': 'move one.' }))[0]).toBe(
      'advisorNotes.ec2-az-balance: the level has no Trusted Advisor to show it',
    )
    const skyway = (notes: Record<string, string>) => {
      const level = LEVELS.find((each) => each.slug === 'skyway')
      const copy = structuredClone(level) as unknown as Record<string, unknown>
      copy.advisorNotes = notes
      return validateLevel(copy, Object.keys(FACT_CARDS))
    }
    expect(skyway({ 'high-utilization-ec2': 'resize them.' })).toEqual([
      'advisorNotes.high-utilization-ec2: "high-utilization-ec2" is not a Trusted Advisor check',
    ])
    expect(skyway({ 'ec2-az-balance': ' ' })).toEqual([
      "advisorNotes.ec2-az-balance: expected the note's text",
    ])
    // It follows "In this level:", so it starts in lower case.
    expect(skyway({ 'ec2-az-balance': 'Move one.' })).toEqual([
      'advisorNotes.ec2-az-balance: starts in lower case, after "In this level:"',
    ])
    expect(skyway({ 'ec2-az-balance': 'move one.' })).toEqual([])
  })

  it('rejects an objective with no hint and an unknown fact card', () => {
    expect(broken((level) => (level.hints = [])).some((error) => error.startsWith('hints:'))).toBe(
      true,
    )
    expect(broken((level) => (level.factCards = ['missing']))[0]).toMatch('factCards[0]')
  })
})
