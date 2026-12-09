export function collectionGoals(catalog, counts) {
  const roster = catalog.champions.map(event => ({
    ...event,
    available: event.players.filter(player => player.card).length,
    owned: event.players.filter(player => counts.has(player.card)).length,
  }));
  const cards = [...catalog.cards.values()];
  const byPlayer = new Map();
  for (const card of cards) {
    const versions = byPlayer.get(card.playerId) ?? [];
    versions.push(card);
    byPlayer.set(card.playerId, versions);
  }
  const careers = [...byPlayer.values()].filter(versions => versions.length > 1).map(versions => ({
    name: versions[0].name,
    cards: versions.sort((a, b) => a.year - b.year || a.serial - b.serial),
    owned: versions.filter(card => counts.has(card.id)).length,
  }));
  const unique = cards.filter(card => counts.has(card.id));
  const rosterCount = new Set(unique.map(card => card.source.championEvent).filter(Boolean)).size;
  const achievements = [
    { title: '首次登场', task: '收录 1 张赛季卡', value: unique.length, goal: 1 },
    { title: '五路齐发', task: '收录覆盖五条分路的卡牌', value: new Set(unique.map(card => card.lane)).size, goal: 5 },
    { title: '故人重逢', task: '集齐 1 位选手本期所有生涯卡', value: careers.filter(career => career.owned === career.cards.length).length, goal: 1 },
    { title: '银龙印记', task: '收录来自 3 届冠军阵容的卡牌', value: rosterCount, goal: 3 },
    { title: '决胜时刻', task: '收录 1 张 UR 卡', value: unique.filter(card => card.rarity === 'UR').length, goal: 1 },
    { title: '赛场全景', task: `集齐本期 ${cards.length} 张卡`, value: unique.length, goal: cards.length },
  ].map(entry => ({ ...entry, unlocked: entry.value >= entry.goal }));
  return { roster, careers, achievements };
}
