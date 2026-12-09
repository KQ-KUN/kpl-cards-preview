import { drawStock } from './batch.mjs';

export const STORE = 'kplgame.cards.v1';
export const SAVE_VERSION = 2;
const MAX_FILE_LENGTH = 4_000_000;

export const emptySave = () => ({ version: SAVE_VERSION, ledger: [], settings: { sound: true, motion: 'system' }, pack: 'base', market: { window: null, claims: [] } });

export function validateSave(value, catalog) {
  if (!value || ![1, SAVE_VERSION].includes(value.version) || !Array.isArray(value.ledger) || !catalog.packs.has(value.pack)
      || typeof value.settings?.sound !== 'boolean' || !['system', 'full', 'reduced'].includes(value.settings?.motion)) {
    throw new Error('存档格式或版本不匹配');
  }
  const market = value.version === 1 ? emptySave().market : value.market;
  const { claims: quota } = catalog.rules.market;
  if (!market || !Array.isArray(market.claims) || market.claims.length > quota
      || (market.window === null ? market.claims.length !== 0 : !Number.isSafeInteger(market.window) || market.window < 0 || market.window > marketWindow(catalog, 8.64e15))
      || market.claims.some(id => id === 'base' || !catalog.packs.has(id))) throw new Error('存档含有无效市场记录');
  const ids = new Set();
  const spending = new Map();
  const ledger = value.ledger.map(batch => {
    const pack = catalog.packs.get(batch?.pack);
    if (!pack || typeof batch.id !== 'string' || !/^[\w-]{12,64}$/.test(batch.id)
        || ids.has(batch.id) || !Number.isSafeInteger(batch.at) || batch.at < 0 || batch.at > 8.64e15
        || !Array.isArray(batch.cards) || batch.cards.length < 1 || batch.cards.length > 10
        || batch.cards.some(id => !catalog.cards.has(id))) {
      throw new Error('存档含有无效抽卡记录');
    }
    ids.add(batch.id);
    const record = { id: batch.id, pack: batch.pack, at: batch.at, cards: [...batch.cards] };
    if (value.version === SAVE_VERSION && batch.window !== undefined) {
      if (batch.pack === 'base' || batch.window !== marketWindow(catalog, batch.at) || market.window === null || batch.window > market.window) {
        throw new Error('存档含有无效市场抽卡记录');
      }
      const perWindow = spending.get(batch.window) ?? new Map();
      const spent = [...perWindow.values()].reduce((total, count) => total + count, 0) + record.cards.length;
      const packSpent = (perWindow.get(batch.pack) ?? 0) + record.cards.length;
      if (spent > quota || (batch.window === market.window && packSpent > market.claims.filter(id => id === batch.pack).length)) {
        throw new Error('存档含有无效市场抽卡记录');
      }
      perWindow.set(batch.pack, packSpent);
      spending.set(batch.window, perWindow);
      record.window = batch.window;
    }
    return record;
  });
  const pack = catalog.packs.get(value.pack).closed ? 'base' : value.pack;
  return { version: SAVE_VERSION, ledger, settings: { sound: value.settings.sound, motion: value.settings.motion }, pack, market: { window: market.window, claims: [...market.claims] } };
}

export function parseSave(text, catalog) {
  if (text.length > MAX_FILE_LENGTH) throw new Error('存档文件超出大小限制');
  return validateSave(JSON.parse(text), catalog);
}

function validWeights(values, length) {
  return Array.isArray(values) && values.length === length && values.every(n => Number.isFinite(n) && n >= 0)
    && Math.abs(values.reduce((a, b) => a + b, 0) - 100) < 1e-8;
}

export function createCatalog(cards, teams, packs, rules) {
  const unique = rows => {
    const byId = new Map(rows.map(row => [row.id, row]));
    if (byId.size !== rows.length) throw new Error('卡牌或卡包 ID 重复');
    return byId;
  };
  const length = rules.tiers.length;
  const market = rules.market;
  if (length !== 5 || new Set(rules.tiers).size !== length || !validWeights(rules.start, length)
      || !validWeights(rules.mature, length) || rules.xpPerCard?.length !== length || !rules.xpPerCard.every(value => Number.isSafeInteger(value) && value > 0)
      || rules.start.some(n => n === 0) || rules.mature.some(n => n === 0)
      || !Number.isSafeInteger(rules.matureLevel) || rules.matureLevel < 2 || !(rules.curve > 0)
      || !Number.isSafeInteger(rules.xpPerLevel) || rules.xpPerLevel < 1
      || !market || !['hours', 'claims', 'rotationSize', 'minimumCards', 'minimumTiers', 'topRateCap', 'urRateCap', 'xpPerCard']
        .every(key => Number.isSafeInteger(market[key]) && market[key] > 0)
      || drawStock(market.claims) !== market.claims || market.xpPerCard > Math.min(...rules.xpPerCard)) throw new Error('稀有度或市场配置无效');
  if (cards.some(card => !teams[card.team] || !rules.tiers.includes(card.rarity))) throw new Error('卡牌战队或稀有度无效');
  const byPack = packs.map(pack => {
    const { team, lane, honor, throughYear } = pack.filter;
    const eligible = cards.filter(card => (!team || card.team === team) && (!lane || card.lane === lane)
      && (!honor || card.tags.includes(honor)) && (!throughYear || card.year <= throughYear));
    const pools = rules.tiers.map(tier => eligible.filter(card => card.rarity === tier));
    if (pack.id === 'base') {
      if (pools.some(pool => !pool.length)) throw new Error('基础卡包缺少必要稀有度');
      return { ...pack, eligible, pools, closed: '' };
    }
    const supported = pools.filter(pool => pool.length).length;
    let closed = '';
    if (eligible.length < market.minimumCards || supported < market.minimumTiers) closed = '待扩充';
    else if (!validWeights(pack.weights, length) || pack.weights.some((weight, i) => weight > 0 && !pools[i].length)
      || pack.weights[3] + pack.weights[4] > market.topRateCap || pack.weights[4] > market.urRateCap) closed = '概率待配置';
    return { ...pack, eligible: closed ? eligible : pools.flatMap((pool, i) => pack.weights[i] ? pool : []), pools, closed };
  });
  const packMap = unique(byPack);
  if (!packMap.has('base')) throw new Error('缺少基础卡包');
  return { cards: unique(cards), teams, packs: packMap, rules, specials: byPack.filter(pack => pack.id !== 'base' && !pack.closed) };
}

function marketWindow(catalog, at) {
  return Math.floor(at / (catalog.rules.market.hours * 3_600_000));
}

export function marketStatus(save, catalog, at = Date.now()) {
  const rules = catalog.rules.market;
  const window = marketWindow(catalog, at);
  const frozen = save.market.window !== null && save.market.window > window;
  const claims = save.market.window === window ? save.market.claims : [];
  const stock = new Map();
  for (const id of claims) stock.set(id, (stock.get(id) ?? 0) + 1);
  for (const batch of save.ledger) {
    if (batch.window === window) stock.set(batch.pack, (stock.get(batch.pack) ?? 0) - batch.cards.length);
  }
  const count = catalog.specials.length;
  const start = (window % (count || 1)) * rules.rotationSize % (count || 1);
  const offered = new Set(Array.from({ length: Math.min(count, rules.rotationSize) }, (_, index) => catalog.specials[(start + index) % count].id));
  return { window, claims, stock, offered, remaining: frozen ? 0 : rules.claims - claims.length,
    next: Math.min(8.64e15, (Math.max(window, save.market.window ?? window) + 1) * rules.hours * 3_600_000), frozen };
}

export function claimPack(save, catalog, packId, at = Date.now()) {
  const status = marketStatus(save, catalog, at);
  if (!status.offered.has(packId)) throw new Error('本轮没有开放这个卡包');
  if (!status.remaining) throw new Error('本轮领取额度已用完');
  return { ...save, pack: packId, market: { window: status.window, claims: [...status.claims, packId] } };
}

export function tally(save, catalog, limit = save.ledger.length) {
  const counts = new Map();
  let xp = 0;
  let total = 0;
  for (let i = 0; i < limit; i++) {
    const batch = save.ledger[i];
    for (const id of batch.cards) {
      const rarity = catalog.cards.get(id).rarity;
      xp += batch.window === undefined ? catalog.rules.xpPerCard[catalog.rules.tiers.indexOf(rarity)] : catalog.rules.market.xpPerCard;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      total++;
    }
  }
  return { counts, xp, total, duplicates: total - counts.size };
}

export function levelFor(xp, rules) {
  return 1 + Math.floor(xp / rules.xpPerLevel);
}

export function probabilities(catalog, pack, level) {
  if (pack.closed) return catalog.rules.tiers.map(() => 0);
  if (pack.id !== 'base') return pack.weights.map(weight => weight / 100);
  const { start, mature, matureLevel, curve } = catalog.rules;
  const progress = -Math.expm1(-curve * (Math.max(1, Math.min(level, matureLevel)) - 1)) / -Math.expm1(-curve * (matureLevel - 1));
  return start.map((weight, i) => (weight + (mature[i] - weight) * progress) / 100);
}

function pickTier(weights, random) {
  let cursor = random();
  for (let i = 0; i < weights.length; i++) {
    cursor -= weights[i];
    if (cursor < 0) return i;
  }
  return weights.findLastIndex(weight => weight > 0);
}

export function sampleCard(pack, odds, random) {
  const tier = pickTier(odds, random);
  const pool = pack.pools[tier];
  return { tier, card: pool[Math.floor(random() * pool.length)] };
}

export function draw(save, catalog, { packId, count, random = Math.random, id = crypto.randomUUID(), at = Date.now() }) {
  const pack = catalog.packs.get(packId);
  if (!pack || !Number.isSafeInteger(count) || count < 1 || drawStock(count) !== count || save.ledger.some(batch => batch.id === id)) {
    throw new Error('无效抽卡请求');
  }
  if (pack.closed) throw new Error('此卡包暂未开放');
  const market = pack.id === 'base' ? null : marketStatus(save, catalog, at);
  if (market && (market.stock.get(packId) ?? 0) < count) throw new Error('本轮已领取卡包不足，请前往市场');
  const { counts, xp } = tally(save, catalog);
  let runningXp = xp;
  const results = Array.from({ length: count }, () => {
    const { tier, card } = sampleCard(pack, probabilities(catalog, pack, levelFor(runningXp, catalog.rules)), random);
    const copies = (counts.get(card.id) ?? 0) + 1;
    counts.set(card.id, copies);
    runningXp += market ? catalog.rules.market.xpPerCard : catalog.rules.xpPerCard[tier];
    return { card, copies };
  });
  const batch = { id, pack: pack.id, at, cards: results.map(result => result.card.id) };
  if (market) batch.window = market.window;
  return { save: { ...save, pack: pack.id, ledger: [...save.ledger, batch] }, batch, results };
}

export function makeRepository(catalog) {
  const read = () => {
    const data = localStorage.getItem(STORE);
    return data ? parseSave(data, catalog) : emptySave();
  };
  const update = (change, { replacing = false } = {}) => {
    const transaction = () => {
      const next = change(replacing ? null : read());
      const serialized = JSON.stringify(next);
      if (serialized.length > MAX_FILE_LENGTH) throw new Error('存档空间已满，请先导出存档');
      localStorage.setItem(STORE, serialized);
      return next;
    };
    return navigator.locks?.request ? navigator.locks.request(STORE, transaction) : Promise.resolve().then(transaction);
  };
  return { read, update };
}
