import type { FrameRecord } from '../engine'

/**
 * "scene 4, frames 1–311 and 313–480": runs of frame numbers within each scene, so a gap
 * (frame 312) shows rather than hiding inside a long list. Labels that aren't
 * "<scene>, frame <n>" are listed as they are.
 */
export function frameLabels(members: readonly FrameRecord[]): string {
  const byScene = new Map<string, number[]>()
  for (const frame of members) {
    const match = /^(.*), frame (\d+)$/.exec(frame.label)
    if (!match) return members.map((each) => each.label).join(', ')
    const [, scene = '', number = '0'] = match
    byScene.set(scene, [...(byScene.get(scene) ?? []), Number(number)])
  }
  return [...byScene]
    .map(([scene, numbers]) => {
      const runs: string[] = []
      let start = numbers[0] ?? 0
      numbers.forEach((number, index) => {
        const next = numbers[index + 1]
        if (next === number + 1) return
        runs.push(start === number ? String(number) : `${start}–${number}`)
        if (next !== undefined) start = next
      })
      const plural = numbers.length > 1 ? 'frames' : 'frame'
      const list =
        runs.length <= 2 ? runs.join(' and ') : `${runs.slice(0, -1).join(', ')} and ${runs.at(-1)}`
      return `${scene}, ${plural} ${list}`
    })
    .join('; ')
}
