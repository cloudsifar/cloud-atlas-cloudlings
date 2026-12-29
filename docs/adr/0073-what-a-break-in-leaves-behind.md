# 0073 — What a break-in leaves behind

**Context.** Level 7 begins with three attacks that work: a stolen password opens a customer's
account, a script is saved in a review, and a flood arrives. The player then builds the defences, and
the level ended there, as if the first two had never happened. Two of the attackers even said so:
"Blocked before I'd tried a single password". Simon, 29 December 2026:

> The new security architecture prevents future DDOS attacks, however "tries stolen passwords" and the
> xss hack have already got through during the earlier steps. Maybe Oktas should say something about
> what happens in the real world after an incident like this. Those hacks can't happen now, but the ones
> in the past executed. Obviously we need to balance cloud practitioner level education against delving
> into too much detail about forensic analysis and remediation, reporting etc. But one paragraph or two
> to acknowledge the stolen passwords and the xss hack is worthwhile. We don't forget cumulative
> positive actions across these levels, and I don't want to pretend that hacks weren't successful.

**Decision.**

1. **Two steps to read, after the flight that completes the level** and before the closing words. One
   for the password (end the session, reset it, read the logs), one for the script (take the review
   down, mend the page, tell the customers). Each says why the new defences don't undo it: WAF reads
   requests as they arrive, not what is already stored.
2. **They are told only if it happened.** The game remembers every attacker who has got in since the
   level began (`GameState.gotIn`), whatever is built afterwards, and a step can depend on it
   (`ifGotIn`). A player who comes back and builds everything before the first flight has had no
   break-in, and isn't told of one.
3. **A Cloudspotter card, "Incident response",** holds the rest at Cloud Practitioner level: the order
   of the work, the logs that have to be there already, GuardDuty, the shared responsibility model, and
   that telling people is often the law, with Brazil's as the example.
4. **The attackers' lines are true either way.** They speak of this attempt, and deny nothing.
5. **Level 8 picks it up:** its auditor was "called in after the break-in".
6. Professor Oktas doesn't have his thumbs up while he tells it.

**Sources.** The order of the work:
[AWS Security Incident Response User Guide](https://docs.aws.amazon.com/security-ir/latest/userguide/operations.html).
Who does what: [shared responsibility](https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/shared-responsibility.html).
[What is Amazon GuardDuty?](https://docs.aws.amazon.com/guardduty/latest/ug/what-is-guardduty.html)
Brazil's rule is Resolution CD/ANPD 15/2024 under Article 48 of the LGPD: the authority and the people
affected are told within three working days, twice that for small businesses, when an incident may bring
them relevant risk or harm
([summary](https://iapp.org/news/a/anpd-s-regulation-on-security-incidents),
[another](https://www.machadomeyer.com.br/en/legal-intelligence/digital-law/anpd-publishes-data-breach-reporting-regulation)).
The card says "may have to" and "usually" for that reason. It isn't legal advice.

**Consequences.**

- Level 7 has eleven steps. A player with no break-in goes from the eighth to the eleventh.
- The flood is left out: once it stops, nothing of it is left to clean up.
- `tests/game/breakIn.test.ts` plays it with both attacks in, with one, and with none.
