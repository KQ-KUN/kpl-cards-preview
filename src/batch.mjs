// Functions adapted from the community-authored multi-draw edition.
// eric-thy/100bcards, 3deb859. MIT. See licenses/eric-thy-MIT.txt.
export function drawStock(available) {
  return Math.min(10, available);
}

export function summarizeDraw(cards, tiers) {
  const order = cards.map((card, index) => ({ card, index, tier: tiers.indexOf(card.rarity) }))
    .sort((a, b) => b.tier - a.tier || a.index - b.index);
  const counts = tiers.map(() => 0);
  for (const { tier } of order) counts[tier]++;
  return { order, counts };
}
