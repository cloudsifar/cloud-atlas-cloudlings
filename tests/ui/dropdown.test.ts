// A dropdown must hold the choice it shows. Level 9 found the bug this guards against:
// after the admin's address changed, the network ACL card's Source still remembered the
// old address, which was no longer an option. The browser showed "Anywhere", and "Add
// rule" added a rule from the old address, so the session could never open.

import { describe, expect, it } from 'vitest'
import { resolveChoice } from '../../src/ui/dom'

const sources = [
  { value: 'anywhere', label: 'Anywhere (0.0.0.0/0)' },
  { value: 'cidr:10.0.0.0/16', label: 'The VPC (10.0.0.0/16)' },
  { value: 'cidr:192.0.2.77/32', label: "The admin's address (192.0.2.77/32)" },
]

describe('resolveChoice', () => {
  it('keeps a remembered choice that is still an option', () => {
    expect(resolveChoice(sources, 'cidr:10.0.0.0/16')).toEqual({
      value: 'cidr:10.0.0.0/16',
      stale: false,
    })
  })

  it('replaces a choice that is no longer an option with the one a browser shows', () => {
    // The admin's old address, chosen before the twist.
    expect(resolveChoice(sources, 'cidr:203.0.113.25/32')).toEqual({
      value: 'anywhere',
      stale: true,
    })
  })

  it('leaves a value alone when there are no options at all', () => {
    expect(resolveChoice([], 'anything')).toEqual({ value: 'anything', stale: false })
  })
})
