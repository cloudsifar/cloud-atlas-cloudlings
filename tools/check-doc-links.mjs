// Checks that every AWS documentation link on the fact cards still answers.
// Run it where there is network: `npm run check:links`. It exits 1 if any link fails.
// The cards' links are tested for shape offline (tests/levels/factCards.test.ts);
// only this script can tell whether AWS has moved a page.
import { readFile } from 'node:fs/promises'

const cards = JSON.parse(await readFile(new URL('../content/fact-cards.json', import.meta.url)))
const links = new Map()
for (const [id, card] of Object.entries(cards)) {
  for (const doc of card.awsDocs ?? []) {
    links.set(doc.url, [...(links.get(doc.url) ?? []), id])
  }
}

let failures = 0
for (const [url, ids] of links) {
  let status
  try {
    const response = await fetch(url, { redirect: 'follow' })
    status = response.ok ? 'ok' : `HTTP ${response.status}`
    // A moved page often redirects to a landing page rather than failing.
    if (response.ok && response.url !== url) status = `ok, redirected to ${response.url}`
  } catch (error) {
    status = `failed: ${error.message}`
  }
  if (!status.startsWith('ok')) failures += 1
  console.log(`${status.padEnd(12)} ${url} (${ids.join(', ')})`)
}
console.log(`\n${links.size} links, ${failures} failed.`)
process.exit(failures > 0 ? 1 : 0)
