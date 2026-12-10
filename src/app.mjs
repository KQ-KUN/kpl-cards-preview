import { summarizeDraw } from './batch.mjs';
import { artFor } from './art.mjs';
import { collectionGoals } from './collections.mjs';
import { claimPack, createCatalog, draw, emptySave, levelFor, makeRepository, marketStatus, parseSave, probabilities, STORE, tally } from './engine.mjs';
import { cardTile, detailMarkup, esc, heading, packArt, packTheme, themeFor } from './render.mjs';
import { downloadBlob, makeShare } from './share.mjs';
import { playCue } from './sound.mjs';

const main = document.querySelector('main');
const dialog = document.querySelector('dialog');
const announcer = document.querySelector('#announce');
const toast = document.querySelector('#toast');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const paths = ['open', 'album', 'market'];
const getPage = () => location.hash === '#history' ? 'album' : paths.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'open';
const showcaseId = () => location.hash.match(/^#card\/([a-z0-9-]+)$/)?.[1];
const json = async file => {
  const response = await fetch(new URL('../data/' + file + '.json', import.meta.url));
  if (!response.ok) throw new Error('卡册资料读取失败');
  return response.json();
};
const percent = value => new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 2 }).format(value);
const shortDate = new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const refreshTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dateWithYear = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const clampProgress = value => Math.max(0, Math.min(1, value));

function tearPose(progress) {
  const tip = progress * 100;
  const fold = Math.max(0, tip - 5);
  return {
    angle: `${-7 * (1 - clampProgress(progress * 2))}deg`,
    lift: `translate(${progress * 5}px, ${-progress * 8}px) rotate(${progress * 5}deg)`,
    seal: `polygon(var(--seal-edge), 100% 100%, ${tip}% 100%, ${fold}% ${100 - 24 * progress}%, ${fold * .45}% ${100 - 38 * progress}%, 0 ${100 - 50 * progress}%)`,
    mouth: `polygon(0 12%, ${tip}% 12%, ${fold}% 32%, ${fold * .7}% 78%, 0 92%)`,
  };
}

const catalog = await Promise.all(['cards', 'teams', 'packs', 'rarities', 'art', 'champions'].map(json))
  .then(([cards, teams, packs, rarities, art, champions]) => ({ ...createCatalog(cards, teams, packs, rarities), art, champions }))
  .catch(error => {
    main.innerHTML = `<p role="alert">卡册加载失败。<a href="./">重新加载</a></p>`;
    console.error(error);
    return null;
  });

if (catalog) start(catalog);

function start(catalog) {
  const repository = makeRepository(catalog);
  let save = emptySave();
  let storageProblem = false;
  try { save = repository.read(); } catch { storageProblem = true; }
  let stats = tally(save, catalog);
  let page = catalog.cards.has(showcaseId()) ? 'album' : getPage();
  let phase = 'idle';
  let preparedCount = 1;
  let freshPack = false;
  let busy = false;
  let externalChange = false;
  let receipt = null;
  let index = 0;
  let toastTimer;
  let detailReturn = null;
  let showcaseScroll = 0;
  let historyLimit = 12;
  let marketSection = '上架';
  let marketTimer;
  let market;
  let albumSection = location.hash === '#history' ? '抽卡记录' : '卡牌';
  let album = { owned: 'all', rarity: 'all', team: 'all' };
  let drag = null;
  let tearFrame = 0;
  let tearProgress = 0;
  let suppressPacketClick = false;
  let touchFlip = null;
  let suppressFlipClick = false;
  let packTurned = false;
  let packAngle = 0;
  const stock = id => id === 'base' ? Infinity : market.stock.get(id) ?? 0;
  const selected = () => catalog.packs.get(stock(save.pack) > 0 ? save.pack : 'base');
  const openingPack = () => receipt ? catalog.packs.get(receipt.batch.pack) : selected();
  const level = () => levelFor(stats.xp, catalog.rules);
  const reduced = () => save.settings.motion === 'reduced' || (save.settings.motion === 'system' && systemMotion.matches);
  const sound = key => playCue(key, save.settings.sound);

  function setPackAngle(angle) {
    packAngle = angle;
    packTurned = Math.abs(Math.round(angle / 180)) % 2 === 1;
    const stage = main.querySelector('.is-idle');
    stage?.style.setProperty('--pack-turn', `${angle}deg`);
    stage?.classList.toggle('pack-turned', packTurned);
    main.querySelector('.rotate-pack')?.setAttribute('aria-pressed', String(packTurned));
  }

  function atSeal(packet, y) {
    const box = packet.getBoundingClientRect();
    return !packTurned && y < box.top + Math.min(56, box.height * .2);
  }

  function reload(next) {
    save = next;
    stats = tally(save, catalog);
  }

  function synchronize() {
    externalChange = false;
    try { reload(repository.read()); storageProblem = false; }
    catch { storageProblem = true; }
  }

  function say(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    announcer.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3600);
  }

  function focus(selector) {
    main.querySelector(selector)?.focus({ preventScroll: true });
  }

  function go(route) {
    if (route === page) render();
    else location.hash = route;
  }

  function lvBadge() {
    const progress = stats.xp % catalog.rules.xpPerLevel;
    return `<div class="level-meter">
      <div><div class="level-label"><b>Lv. ${level()}</b><span>${progress} / ${catalog.rules.xpPerLevel} XP</span></div>
      <progress aria-label="本级经验" max="${catalog.rules.xpPerLevel}" value="${progress}"></progress></div>
    </div>`;
  }

  function home() {
    const pack = openingPack();
    const theme = packTheme(catalog, pack);
    const common = `style="--stage:${esc(theme.theme)};--stage-ink:${esc(theme.color)};--pack-turn:${packAngle}deg"`;
    if (phase === 'summary') return resultsPage(pack, common);
    const back = '<span aria-hidden="true">✦</span><b>赛场卡册</b><small>KPL SEASON SERIES</small>';
    if (phase === 'tearing' || phase === 'idle') {
      const tearing = phase === 'tearing';
      const batchReady = preparedCount === 10 && pack.id === 'base';
      const openingRare = tearing && receipt.results.some(({ card }) => ['SSR', 'UR'].includes(card.rarity));
      return `<section class="opening-layout pack-home" aria-label="${esc(pack.name)}">
          <h1 class="sr-only">赛场卡册</h1>
          <div class="stage ${tearing ? 'is-tearing' : 'is-idle'}${freshPack && !tearing ? ' is-fresh' : ''}${packTurned && !tearing ? ' pack-turned' : ''}${openingRare ? ' opening-rare' : ''}" ${common}>
            ${!tearing ? '<div class="pack-sparkles" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i><i>✧</i></div>' : ''}
            ${tearing ? `<div class="emerging-deck${receipt.results.length > 1 ? ' stacked' : ''}" aria-hidden="true"><div class="emerging-card card-back">${back}</div></div>` : ''}
            <div class="stage-pack">${packArt(catalog, pack, { interactive: !tearing && !storageProblem, amount: tearing ? receipt.results.length : batchReady ? 10 : 1 })}
              ${tearing ? '<span class="rip-trace" aria-hidden="true"></span><span class="foil-flecks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' : ''}
            </div>
            ${!tearing ? '<p class="stage-hint">向右划开封口 · 拖动包身旋转</p>' : ''}
          </div>
          <div class="opening-panel${tearing ? ' during-tear' : ''}">
            <div class="opening-actions">
              ${storageProblem ? '<p role="alert" class="error">原存档无法读取。可从设置导入备份。</p>' : ''}
              ${batchReady ? `<button type="button" class="primary" data-action="ten" ${tearing || storageProblem ? 'disabled' : ''}>撕开十包</button>
                <button type="button" class="secondary" data-action="single" ${tearing || storageProblem ? 'disabled' : ''}>开一包</button>` : `
                <button type="button" class="primary" data-action="single" ${tearing || storageProblem ? 'disabled' : ''}>开一包</button>
                ${pack.id === 'base' ? `<button type="button" class="secondary" data-action="ten" ${tearing || storageProblem ? 'disabled' : ''}>开十包</button>` :
                  stock(pack.id) >= 2 ? `<button type="button" class="secondary" data-action="both" ${tearing || storageProblem ? 'disabled' : ''}>开两包</button>` : ''}`}
            </div>
            <div class="pack-links"><button type="button" class="text-button rotate-pack" data-action="rotate-pack" aria-pressed="${packTurned}" ${tearing ? 'disabled' : ''}>旋转卡包</button><button type="button" class="text-button" data-action="odds">抽卡概率</button>${!tearing && pack.id !== 'base' ? `<span>余 ${stock(pack.id)} 包</span>` : ''}</div>
          </div>
        </section>`;
    }
    const result = receipt.results[index];
    const revealed = phase === 'revealed' || phase === 'revealing';
    const frozen = phase === 'revealing' ? ' disabled' : '';
    const multiple = receipt.results.length > 1;
    const rare = ['SSR', 'UR'].includes(result.card.rarity) && revealed;
    const status = result.copies === 1 ? '新卡' : `已收录 ×${result.copies}`;
    const front = cardTile(result.card, catalog, status);
    const card = phase === 'revealing'
      ? `<div class="turn-back card-back" inert>${back}</div><div class="turn-front" inert>${front}</div>`
      : revealed ? front : `<button class="card-back" type="button" data-action="flip" aria-label="翻开第 ${index + 1} 张卡">${back}</button>`;
    return `<section class="opening-layout" aria-label="开包结果">
        <div class="stage reveal-stage ${phase === 'revealing' ? 'is-revealing' : ''} ${rare ? 'rare-reveal' : ''}" data-reveal-tier="${esc(result.card.rarity)}" ${common}>
          ${rare && phase === 'revealing' ? '<div class="rarity-effect" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : ''}
          <div class="reveal-card">${card}</div>
        </div>
        <div class="opening-panel">
          ${multiple ? `<p class="pack-progress">${index + 1} / ${receipt.results.length}</p>` : ''}
          <div class="opening-actions">
            ${!revealed ? '<button type="button" class="primary" data-action="flip">翻开卡片 <span aria-hidden="true">↗</span></button>' :
              multiple ? `<button type="button" class="primary" data-action="next"${frozen}>${index + 1 < receipt.results.length ? '下一张' : '查看本次结果'} <span aria-hidden="true">→</span></button>` :
                `<button type="button" class="primary" data-action="prepare-one"${frozen}>再开一包 <span aria-hidden="true">↗</span></button>`}
            ${multiple ? `<button type="button" class="secondary" data-action="skip"${frozen}>全部翻开</button>` : ''}
          </div>
        </div>
      </section>`;
  }

  function resultsPage(pack, common) {
    const { order, counts } = summarizeDraw(receipt.results.map(result => result.card), catalog.rules.tiers);
    const newCount = receipt.results.filter(result => result.copies === 1).length;
    return `${heading(pack.id === 'base' ? '十连结果' : '本次开包', `<span>${esc(pack.name)} · ${newCount} 张新卡</span>`)}
      <div class="result-controls" ${common}>
        <p>${counts.flatMap((count, i) => count ? [`<span>${catalog.rules.tiers[i]} ×${count}</span>`] : []).join('')}</p>
        <div><button type="button" class="primary" data-action="${pack.id === 'base' ? 'prepare-ten' : 'prepare-one'}">${pack.id === 'base' ? '再开十包' : '再开一包'}</button></div>
      </div>
      <div class="cards-grid result-spread">${order.map(({ card, index }) => cardTile(card, catalog, receipt.results[index].copies === 1 ? '新卡' : '重复')).join('')}</div>`;
  }

  function chooseOption(value, current, label) {
    return `<option value="${esc(value)}"${current === value ? ' selected' : ''}>${esc(label)}</option>`;
  }

  function albumPage() {
    const pages = ['卡牌', '冠军阵容', '选手生涯', '成就', '抽卡记录'];
    const tabs = `<div class="collection-tabs" aria-label="图鉴分类">${pages.map(section =>
      `<button type="button" data-action="album-section" data-id="${section}" aria-pressed="${section === albumSection}">${section === '抽卡记录' ? '记录' : section}</button>`).join('')}</div>`;
    const title = `<div class="section-head archive-head"><h1>收藏图鉴</h1><div class="archive-progress"><span><b>${stats.counts.size} / ${catalog.cards.size}</b> 已收录</span><progress aria-label="卡牌收录进度" max="${catalog.cards.size}" value="${stats.counts.size}"></progress></div></div>`;
    if (albumSection === '抽卡记录') return `${title}${tabs}${historyPage()}`;
    if (albumSection !== '卡牌') return `${title}${tabs}${collectionPage()}`;
    const output = [...catalog.cards.values()].filter(card => (album.rarity === 'all' || card.rarity === album.rarity)
      && (album.team === 'all' || card.team === album.team) && (album.owned === 'all' || stats.counts.has(card.id)));
    const toolbar = `<div class="filters" aria-label="图鉴筛选">
      <label>收录<select data-filter="owned">${chooseOption('all', album.owned, '全部')}${chooseOption('owned', album.owned, '已收录')}</select></label>
      <label>稀有度<select data-filter="rarity">${chooseOption('all', album.rarity, '全部')}${catalog.rules.tiers.map(tier => chooseOption(tier, album.rarity, tier)).join('')}</select></label>
      <label>战队<select data-filter="team">${chooseOption('all', album.team, '全部')}${Object.entries(catalog.teams).map(([id, team]) => chooseOption(id, album.team, team.name)).join('')}</select></label>
    </div>`;
    return `${title}${tabs}
      ${toolbar}<div class="cards-grid">${output.map(card => cardTile(card, catalog, stats.counts.has(card.id) ? '×' + stats.counts.get(card.id) : '未收录')).join('')}</div>
      ${output.length ? '' : '<p class="empty">这个筛选下还没有卡片。<a href="#open">去开包</a></p>'}`;
  }

  function collectionPage() {
    const { roster, careers, achievements } = collectionGoals(catalog, stats.counts);
    const owned = (cardId, label) => `<button class="collection-entry" type="button" data-action="detail" data-id="${esc(cardId)}"><b>${esc(label)}</b><span>${stats.counts.has(cardId) ? '已收录' : '未收录'}</span></button>`;
    if (albumSection === '冠军阵容') return `<div class="collection-list">${roster.map(event => `<section class="collection-group">
      <h2>${esc(event.name)} <small>${esc(event.team)}</small></h2>
      <p>${event.owned} / ${event.available} 已收录 · 本期开放 ${event.available} / 5 位</p>
      <ul>${event.players.map(player => `<li>${player.card ? owned(player.card, player.name) : `<span class="collection-entry"><b>${esc(player.name)}</b><span>待发行</span></span>`}</li>`).join('')}</ul></section>`).join('')}</div>`;
    if (albumSection === '选手生涯') return `<div class="collection-list">${careers.map(career => `<section class="collection-group">
      <h2>${esc(career.name)}</h2><p>${career.owned} / ${career.cards.length} 已收录</p>
      <ul>${career.cards.map(card => `<li>${owned(card.id, `${card.season} · ${themeFor(catalog, card).name}`)}</li>`).join('')}</ul></section>`).join('')}</div>`;
    return `<ul class="collection-list achievements">${achievements.map(row => `<li class="collection-group"${row.unlocked ? ' data-unlocked="true"' : ''}>
      <h2>${esc(row.title)}</h2><p>${esc(row.task)}</p><span>${row.unlocked ? '已达成' : `${Math.min(row.goal, row.value)} / ${row.goal}`}</span></li>`).join('')}</ul>`;
  }

  function marketPage() {
    const all = [...catalog.packs.values()];
    const sections = ['上架', '全部', '特辑', '战队', '分路'];
    const hasBase = marketSection === '上架' || marketSection === '全部';
    const themes = all.filter(pack => pack.id !== 'base' && (
      marketSection === '全部' || (marketSection === '上架' ? market.offered.has(pack.id) : pack.section === marketSection)
    ));
    const count = catalog.rules.market.claims;
    return `<div class="section-head market-head">
      <h1>卡包市场</h1><button type="button" class="market-quota" data-action="market-rules" aria-label="领取规则，本轮可领取 ${market.remaining} / ${count}"><span>可领 <b>${market.remaining}/${count}</b></span><i aria-hidden="true">i</i></button>
      </div>
      <div class="market-filters" aria-label="卡包分类">${sections.map(section =>
        `<button type="button" data-action="market-filter" data-id="${section}" aria-pressed="${section === marketSection}">${section}</button>`).join('')}</div>
      ${hasBase ? marketPack(catalog.packs.get('base'), true) : ''}
      <section class="shelf">
        <div class="shelf-heading"><h2>${hasBase ? '主题卡包' : marketSection}</h2><span>${market.frozen ? '校准设备时间后可领' : `${refreshTime.format(market.next)} 轮换`}</span></div>
        <div class="packs-grid">${themes.map(pack => marketPack(pack)).join('')}</div>
      </section>`;
  }

  function marketPack(pack, base = false) {
    const theme = packTheme(catalog, pack);
    const quantity = stock(pack.id);
    const offered = market.offered.has(pack.id);
    const claimable = offered && market.remaining > 0 && !pack.closed;
    const available = base || quantity > 0;
    const name = esc(pack.name);
    const id = esc(pack.id);
    const disabled = storageProblem ? ' disabled' : '';
    const status = base ? '不限量' : quantity ? `已领 ${quantity} 包` : pack.closed || (offered ? claimable ? '本轮上架' : '本轮领完' : '等候轮换');
    const claim = `<button type="button" data-action="claim" data-id="${id}"${disabled}${available ? ' aria-label="领取一包"' : ''}>${available ? '<span aria-hidden="true">+</span>' : '领取一包'}</button>`;
    return `<article class="market-pack${base ? ' base-shelf' : ''}" data-market-state="${available ? 'owned' : claimable ? 'available' : 'unavailable'}" style="--mini:${esc(theme.theme)};--shelf-ink:${esc(theme.color)}">
      <div class="mini-stage">${packArt(catalog, pack, { mini: true })}</div>
      <div class="market-caption"><h3>${name}</h3><span>${esc(status)}</span></div>
      <div class="market-actions">
        ${available ? `<button type="button" data-action="choose" data-id="${id}"${disabled}>去开包 <span aria-hidden="true">›</span></button>` : ''}
        ${claimable && !base ? claim : ''}
      </div>
    </article>`;
  }

  function historyPage() {
    const rows = save.ledger.slice(-historyLimit).reverse();
    const batches = rows.map(batch => `<li class="history-row">
      <div><b>${esc(catalog.packs.get(batch.pack).name)}</b><time datetime="${new Date(batch.at).toISOString()}">${shortDate.format(batch.at)}</time></div>
      <div class="history-cards">${batch.cards.map(id => {
        const card = catalog.cards.get(id);
        return `<button type="button" class="record-chip" data-action="detail" data-id="${esc(id)}"><b>${esc(card.name)}</b><span>${card.rarity}</span></button>`;
      }).join('')}</div>
    </li>`).join('');
    return `<p class="record-total">${stats.total} 张 · ${stats.duplicates} 张重复 · ${save.ledger.length} 次开包</p>
      ${rows.length ? `<ol class="history-list">${batches}</ol>` : '<p class="empty">还没有抽卡记录。<a href="#open">开第一包</a></p>'}
      ${save.ledger.length > historyLimit ? '<button type="button" class="secondary" data-action="more">加载更早记录</button>' : ''}`;
  }

  function render() {
    cancelAnimationFrame(tearFrame);
    tearFrame = 0;
    tearProgress = 0;
    drag = null;
    touchFlip = null;
    market = marketStatus(save, catalog);
    clearTimeout(marketTimer);
    marketTimer = setTimeout(() => {
      if (busy || dialog.open) { scheduleRefresh(); return; }
      render();
    }, Math.max(250, Math.min(2_147_000_000, market.next - Date.now() + 100)));
    document.documentElement.dataset.motion = reduced() ? 'reduced' : 'full';
    document.body.dataset.page = page;
    document.querySelector('#player-level').innerHTML = lvBadge();
    for (const link of document.querySelectorAll('[data-route]')) {
      if (link.dataset.route === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    main.innerHTML = { open: home, album: albumPage, market: marketPage }[page]();
  }

  function scheduleRefresh() {
    marketTimer = setTimeout(() => busy || dialog.open ? scheduleRefresh() : render(), 1000);
  }

  function present(markup, opener) {
    detailReturn = opener;
    dialog.className = '';
    dialog.innerHTML = `<button class="close" type="button" data-action="close" aria-label="关闭" autofocus>×</button>${markup}`;
    dialog.showModal();
  }

  function showCard(card, opener) {
    if (opener) {
      history.pushState({ cardsShowcase: true }, '', '#card/' + card.id);
    }
    detailReturn = opener;
    showcaseScroll = window.scrollY;
    dialog.className = 'showcase';
    dialog.innerHTML = detailMarkup(card, catalog, stats.counts.get(card.id));
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  function closeCard() {
    if (history.state?.cardsShowcase) history.back();
    else {
      history.replaceState(null, '', '#' + page);
      dialog.close();
    }
  }

  function captureMode(active) {
    dialog.classList.toggle('capture-mode', active);
    const exit = dialog.querySelector('.capture-exit');
    exit.hidden = !active;
    if (active) {
      dialog.scrollTop = 0;
      dialog.querySelector('.showcase-export').open = false;
      exit.focus({ preventScroll: true });
    } else dialog.querySelector('[data-action=capture]').focus({ preventScroll: true });
  }

  function overlays(action, opener) {
    if (action === 'detail') {
      const card = catalog.cards.get(opener.dataset.id);
      showCard(card, opener);
    } else if (action === 'odds') {
      const pack = catalog.packs.get(opener.dataset.id) ?? selected();
      const odds = probabilities(catalog, pack, level());
      present(`<div class="dialog-content"><h2 id="dialog-title">抽卡概率</h2><p>${esc(pack.name)} · Lv. ${level()}</p>
        <dl class="odds-list">${catalog.rules.tiers.map((tier, i) => `<div><dt>${tier}</dt><dd>${percent(odds[i])}</dd></div>`).join('')}</dl>
        <p class="feedback">${pack.id === 'base' ? '基础包会随等级提高稀有卡掉率。' : '本包使用固定掉率，每张提供 1 XP。'}</p></div>`, opener);
    } else if (action === 'market-rules') {
      present(`<div class="dialog-content"><h2 id="dialog-title">领取规则</h2><p>基础包免费不限量。主题包每 ${catalog.rules.market.hours} 小时轮换，每轮可免费领取 ${catalog.rules.market.claims} 包，已领取的包当轮有效。</p><p>主题卡每张提供 ${catalog.rules.market.xpPerCard} XP。空卡池的档位不参与抽取，卡池太小的主题包会暂停上架。</p></div>`, opener);
    } else {
      const last = save.ledger.at(-1);
      present(`<div class="dialog-content"><h2 id="dialog-title">设置与存档</h2>
        <label class="check-row"><input type="checkbox" data-setting="sound" ${save.settings.sound ? 'checked' : ''}> 交互音效</label>
        <label class="motion-row">开包动画<select data-setting="motion">
          ${chooseOption('system', save.settings.motion, systemMotion.matches ? '跟随系统（简化）' : '跟随系统（完整）')}
          ${chooseOption('full', save.settings.motion, '完整动画')}
          ${chooseOption('reduced', save.settings.motion, '减少动画')}
        </select></label>
        <h3>本地存档</h3>
        <p class="feedback">${last ? `最近开包 ${esc(dateWithYear.format(last.at))}` : '进度保存在当前浏览器。'}</p>
        <div class="dialog-actions"><button type="button" class="secondary" data-action="export" ${storageProblem ? 'disabled' : ''}>导出存档</button>
        <button type="button" class="secondary" data-action="file">选择存档</button></div>
        <input id="import-file" type="file" accept=".json,application/json" aria-label="选择存档文件" hidden>
        <p id="import-feedback" class="feedback" role="status"></p>
        <button type="button" id="replace" class="primary" hidden>覆盖当前存档</button>
        <details class="about-game"><summary>关于游戏</summary><p class="feedback">KPL 非官方粉丝游戏</p></details>
      </div>`, opener);
    }
  }

  async function waitAnimation(selector, fallbackMs = 0) {
    if (reduced()) return;
    const element = main.querySelector(selector);
    if (!element) return;
    // Force style resolution after replacing the DOM, including on repeat opens.
    element.getBoundingClientRect();
    const animations = element.getAnimations?.() ?? [];
    if (animations.length) await Promise.allSettled(animations.map(animation => animation.finished));
    else if (fallbackMs) await new Promise(resolve => setTimeout(resolve, fallbackMs));
  }

  function paintTear(packet, progress) {
    tearProgress = progress;
    const wrapper = packet.closest('.stage-pack');
    const seal = packet.querySelector('.packet-seal');
    const mouth = packet.querySelector('.packet-mouth');
    if (progress === 0) {
      if (!drag) packet.closest('.stage')?.classList.remove('is-gripped');
      seal.style.removeProperty('clip-path');
      seal.style.removeProperty('transform');
      mouth.style.removeProperty('clip-path');
      wrapper.style.removeProperty('transform');
      packet.classList.remove('under-tension');
      return;
    }
    const pose = tearPose(progress);
    packet.classList.add('under-tension');
    wrapper.style.transform = `rotate(${pose.angle})`;
    seal.style.clipPath = pose.seal;
    seal.style.transform = pose.lift;
    mouth.style.clipPath = pose.mouth;
  }

  function relaxTear(packet) {
    cancelAnimationFrame(tearFrame);
    const from = tearProgress;
    if (reduced() || from === 0) { paintTear(packet, 0); return; }
    const start = performance.now();
    const settle = now => {
      const progress = from * (1 - clampProgress((now - start) / 180)) ** 3;
      paintTear(packet, progress);
      tearFrame = progress > 0 ? requestAnimationFrame(settle) : 0;
    };
    tearFrame = requestAnimationFrame(settle);
  }

  function startOpening(from) {
    const stage = main.querySelector('.is-tearing');
    if (!stage || reduced()) return;
    const first = tearPose(from);
    const last = tearPose(1);
    stage.style.setProperty('--tear-from', from);
    stage.style.setProperty('--tear-angle', first.angle);
    stage.style.setProperty('--seal-pose', first.lift);
    stage.style.setProperty('--seal-start', first.seal);
    stage.style.setProperty('--seal-end', last.seal);
    stage.style.setProperty('--mouth-start', first.mouth);
    stage.style.setProperty('--mouth-end', last.mouth);
  }

  function prepareCard(card) {
    const art = artFor(catalog, card);
    for (const path of [art.image, art.portrait, themeFor(catalog, card).badge]) {
      const image = new Image();
      image.src = new URL('../' + path, import.meta.url).href;
      void image.decode().catch(() => {});
    }
  }

  async function open(count, keyboard = false) {
    if (busy || storageProblem || phase !== 'idle') return;
    const from = tearProgress;
    cancelAnimationFrame(tearFrame);
    busy = true;
    const packId = selected().id;
    const beforeLevel = level();
    try {
      if (packTurned) {
        setPackAngle(packAngle - 180);
        await waitAnimation('.is-idle .packet');
      }
      packTurned = false;
      packAngle = 0;
      sound('tear');
      let completed;
      const next = await repository.update(fresh => {
        completed = draw(fresh, catalog, { packId, count });
        return completed.save;
      });
      reload(next);
      receipt = completed;
      index = 0;
      prepareCard(receipt.results[0].card);
      phase = 'tearing';
      render();
      startOpening(from);
      await waitAnimation('.is-tearing .emerging-deck', 980);
      phase = 'sealed-card';
      if (externalChange) synchronize();
      render();
      if (keyboard) focus('.card-back');
      announcer.textContent = `已开启 ${count} 包。${level() > beforeLevel ? '升至 ' + level() + ' 级。' : ''}`;
    } catch (error) {
      const packet = main.querySelector('button.packet.under-tension');
      if (packet) relaxTear(packet);
      else main.querySelector('.is-gripped')?.classList.remove('is-gripped');
      if (externalChange) { synchronize(); render(); }
      say(error.message || '写入存档失败，请重试');
    } finally { busy = false; }
  }

  async function flip(keyboard = false) {
    if (busy || phase !== 'sealed-card') return;
    busy = true;
    const { card, copies } = receipt.results[index];
    if (receipt.results[index + 1]) prepareCard(receipt.results[index + 1].card);
    sound(card.rarity === 'UR' ? 'ultra' : card.rarity === 'SSR' ? 'rare' : 'flip');
    phase = 'revealing';
    render();
    await waitAnimation('.is-revealing .reveal-card', 385);
    phase = 'revealed';
    busy = false;
    if (externalChange) synchronize();
    render();
    if (keyboard) focus('.reveal-card .card-tile');
    announcer.textContent = `${card.name}，${card.rarity}，${copies === 1 ? '新卡' : '已收录 ' + copies + ' 张'}`;
  }

  async function choosePack(id) {
    if (busy || storageProblem) return;
    busy = true;
    try {
      reload(await repository.update(fresh => {
        if (id !== 'base' && (marketStatus(fresh, catalog).stock.get(id) ?? 0) < 1) throw new Error('这个卡包尚未领取');
        return { ...fresh, pack: id };
      }));
      reset();
      go('open');
    } catch (error) {
      say(error.message || '无法选用卡包');
    } finally { busy = false; }
  }

  async function claim(id) {
    if (busy || storageProblem) return;
    const index = `[data-action="choose"][data-id="${id}"]`;
    busy = true;
    try {
      reload(await repository.update(fresh => claimPack(fresh, catalog, id)));
      reset();
      if (externalChange) synchronize();
      render();
      focus(index);
      say('已领取一包');
    } catch (error) {
      synchronize();
      render();
      say(error.message || '领取失败');
    } finally { busy = false; }
  }

  function reset() {
    receipt = null;
    phase = 'idle';
    index = 0;
    packTurned = false;
    packAngle = 0;
    preparedCount = 1;
    freshPack = false;
  }

  function prepareNext(count, keyboard) {
    if (busy) return;
    reset();
    preparedCount = count;
    freshPack = true;
    render();
    if (keyboard) focus('.packet');
  }

  function act(action, control, keyboard) {
    if (['settings', 'odds', 'detail', 'market-rules'].includes(action)) { if (!busy) overlays(action, control); return; }
    switch (action) {
      case 'close': if (dialog.matches('.showcase')) closeCard(); else dialog.close(); break;
      case 'capture': captureMode(!dialog.matches('.capture-mode')); break;
      case 'rotate-pack': {
        if (busy || phase !== 'idle') break;
        setPackAngle(packAngle + (packTurned ? -180 : 180));
        break;
      }
      case 'tear': void open(selected().id === 'base' ? preparedCount : 1, keyboard); break;
      case 'single': void open(1, keyboard); break;
      case 'prepare-one': prepareNext(1, keyboard); break;
      case 'prepare-ten': prepareNext(10, keyboard); break;
      case 'ten': void open(10, keyboard); break;
      case 'both': void open(2, keyboard); break;
      case 'flip': void flip(keyboard); break;
      case 'next':
        if (busy) break;
        sound('next');
        if (index + 1 === receipt.results.length) { phase = 'summary'; render(); focus('.result-controls button'); }
        else {
          index++;
          phase = 'sealed-card';
          render();
          if (!reduced()) main.querySelector('.reveal-card')?.classList.add('next-card');
          if (keyboard) focus('.card-back');
        }
        break;
      case 'skip': if (!busy) { sound('flip'); phase = 'summary'; render(); focus('.result-controls button'); } break;
      case 'choose': void choosePack(control.dataset.id); break;
      case 'claim': void claim(control.dataset.id); break;
      case 'market-filter': marketSection = control.dataset.id; render(); focus('[aria-pressed="true"]'); break;
      case 'album-section': albumSection = control.dataset.id; render(); focus('[aria-pressed="true"]'); break;
      case 'more': historyLimit += 12; render(); focus('.history-row:nth-child(' + (historyLimit - 11) + ') button'); break;
      case 'export':
        downloadBlob(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }), 'kpl-cards-save.json');
        break;
      case 'file': dialog.querySelector('#import-file').click(); break;
      case 'share': {
        const card = catalog.cards.get(control.dataset.id);
        const status = dialog.querySelector('#share-status');
        const format = control.dataset.format;
        control.disabled = true;
        makeShare(card, catalog, format).then(blob => {
          downloadBlob(blob, `kpl-card-${String(card.serial).padStart(3, '0')}${format === 'poster' ? '-poster' : ''}.png`);
          control.closest('details').open = false;
          status.textContent = '分享图已生成';
        }).catch(() => { status.textContent = '分享图生成失败，请重试'; }).finally(() => { control.disabled = false; });
        break;
      }
    }
  }

  document.addEventListener('click', event => {
    if (event.target.closest('.skip')) {
      event.preventDefault();
      main.focus();
      return;
    }
    if (suppressFlipClick && event.detail && event.target.closest('.reveal-card')) {
      suppressFlipClick = false;
      return;
    }
    const control = event.target.closest('[data-action]');
    if (control?.matches('.packet') && event.detail) {
      if (suppressPacketClick) { suppressPacketClick = false; return; }
      if (!atSeal(control, event.clientY)) {
        if (!busy) setPackAngle(packAngle + (packTurned ? -180 : 180));
        return;
      }
    }
    if (control) act(control.dataset.action, control, event.detail === 0);
  });
  document.addEventListener('change', async event => {
    const changed = event.target;
    const filter = changed.dataset.filter;
    const setting = changed.dataset.setting;
    if (filter) {
      album[filter] = changed.value;
      render();
      focus(`[data-filter="${filter}"]`);
    }
    if (setting) {
      const value = setting === 'sound' ? changed.checked : changed.value;
      try {
        reload(await repository.update(fresh => ({ ...fresh, settings: { ...fresh.settings, [setting]: value } })));
        render();
      } catch {
        if (setting === 'sound') changed.checked = save.settings.sound;
        else changed.value = save.settings.motion;
        dialog.querySelector('#import-feedback').textContent = '无法保存设置';
      }
    }
    if (changed.id === 'import-file') {
      const feedback = dialog.querySelector('#import-feedback');
      const replace = dialog.querySelector('#replace');
      replace.hidden = true;
      replace.onclick = null;
      const file = changed.files[0];
      if (!file) return;
      try {
        if (file.size > 4_000_000) throw new Error('存档文件过大');
        const imported = parseSave(await file.text(), catalog);
        feedback.textContent = `导入将覆盖当前进度。该存档有 ${tally(imported, catalog).total} 张卡。`;
        replace.hidden = false;
        replace.onclick = async () => {
          replace.disabled = true;
          try {
            reload(await repository.update(() => imported, { replacing: true }));
            storageProblem = false;
            reset();
            dialog.close();
            render();
            say('存档已导入');
          } catch (error) { feedback.textContent = error.message; }
          finally { replace.disabled = false; }
        };
      } catch (error) { feedback.textContent = '无法读取此存档。' + (error instanceof SyntaxError ? '请选择有效的 JSON 文件。' : error.message); }
      finally { changed.value = ''; }
    }
  });
  main.addEventListener('pointerdown', event => {
    suppressFlipClick = false;
    const back = event.target.closest('button.card-back');
    if (back && event.pointerType === 'touch' && event.isPrimary) {
      touchFlip = { id: event.pointerId, x: event.clientX, y: event.clientY, button: back };
      return;
    }
    const packet = event.target.closest('button.packet');
    if (!packet || event.button !== 0 || !event.isPrimary || busy || drag) return;
    suppressPacketClick = false;
    cancelAnimationFrame(tearFrame);
    tearFrame = 0;
    const mode = atSeal(packet, event.clientY) ? 'tear' : 'rotate';
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, base: tearProgress, travel: packet.offsetWidth * .60, packet, mode };
    packet.setPointerCapture(event.pointerId);
  });
  main.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) {
      if (event.pointerType !== 'mouse' || reduced()) return;
      const packet = event.target.closest('.is-idle .packet');
      if (packet) {
        const rect = packet.closest('.stage-pack').getBoundingClientRect();
        packet.style.setProperty('--tilt-y', `${Math.max(-1, Math.min(1, (event.clientX - rect.left) / rect.width * 2 - 1)) * 14}deg`);
        packet.style.setProperty('--tilt-x', `${Math.max(-1, Math.min(1, 1 - (event.clientY - rect.top) / rect.height * 2)) * 10}deg`);
      }
      return;
    }
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) {
      const grip = drag;
      drag = null;
      if (grip.mode === 'rotate') settleRotation(grip.packet, 0);
      else relaxTear(grip.packet);
      suppressPacketClick = true;
      return;
    }
    if (reduced()) return;
    const { packet, base, travel, mode } = drag;
    if (mode === 'rotate') {
      if (Math.abs(dx) < 5) return;
      const stage = packet.closest('.stage');
      stage.classList.add('is-rotating');
      const offset = Math.max(-195, Math.min(195, dx / travel * 160));
      packet.style.setProperty('--pack-drag', `${offset}deg`);
      return;
    }
    if (dx < 5 && !base && !tearProgress) return;
    packet.closest('.stage').classList.add('is-gripped');
    cancelAnimationFrame(tearFrame);
    tearFrame = requestAnimationFrame(() => { tearFrame = 0; paintTear(packet, clampProgress(base + dx / travel)); });
  });
  main.addEventListener('pointerup', event => {
    if (touchFlip?.id === event.pointerId) {
      const { x, y, button } = touchFlip;
      touchFlip = null;
      if (button.contains(event.target) && Math.hypot(event.clientX - x, event.clientY - y) < 12) {
        // A reduced-motion flip immediately swaps the button under this touch.
        suppressFlipClick = true;
        void flip();
      }
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const { packet, startX, startY, mode } = drag;
    drag = null;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    suppressPacketClick = Math.hypot(dx, dy) > 10;
    if (mode === 'rotate') {
      settleRotation(packet, Math.abs(dx) >= 44 && Math.abs(dy) < 48 ? Math.sign(dx) * 180 : 0);
    } else if (dx > 44 && Math.abs(dy) < 48) {
      void open(selected().id === 'base' ? preparedCount : 1);
    } else {
      relaxTear(packet);
    }
  });
  function settleRotation(packet, offset) {
    const stage = packet.closest('.stage');
    stage?.classList.remove('is-rotating');
    packet.style.removeProperty('--pack-drag');
    setPackAngle(packAngle + offset);
  }
  function cancelGrip(event) {
    if (touchFlip?.id === event.pointerId) touchFlip = null;
    if (drag?.id === event.pointerId) {
      const { packet, mode } = drag;
      drag = null;
      if (mode === 'rotate') settleRotation(packet, 0);
      else relaxTear(packet);
    }
  }
  main.addEventListener('pointerout', event => {
    const packet = event.target.closest('.is-idle .packet');
    if (packet && !packet.contains(event.relatedTarget)) {
      packet.style.removeProperty('--tilt-x');
      packet.style.removeProperty('--tilt-y');
    }
  });
  function tiltCard(event) {
    const card = event.target.closest('.showcase-face');
    if (!card || reduced() || dialog.matches('.capture-mode')) return;
    const rect = card.parentElement.getBoundingClientRect();
    const x = clampProgress((event.clientX - rect.left) / rect.width);
    const y = clampProgress((event.clientY - rect.top) / rect.height);
    card.style.setProperty('--card-y', `${(x - .5) * 20}deg`);
    card.style.setProperty('--card-x', `${(.5 - y) * 16}deg`);
    card.style.setProperty('--foil-x', `${x * 100}%`);
    card.style.setProperty('--foil-y', `${y * 100}%`);
    card.style.setProperty('--foil-angle', `${111 + x * 61 - y * 18}deg`);
  }
  function releaseCard(event) {
    const card = event.target.closest('.showcase-face');
    if (card && !card.contains(event.relatedTarget)) {
      card.style.removeProperty('--card-x');
      card.style.removeProperty('--card-y');
      card.style.removeProperty('--foil-x');
      card.style.removeProperty('--foil-y');
      card.style.removeProperty('--foil-angle');
    }
  }
  dialog.addEventListener('pointerdown', tiltCard);
  dialog.addEventListener('pointermove', tiltCard);
  dialog.addEventListener('pointerout', releaseCard);
  dialog.addEventListener('pointercancel', releaseCard);
  dialog.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') releaseCard(event); });
  main.addEventListener('pointercancel', cancelGrip);
  main.addEventListener('lostpointercapture', cancelGrip);
  dialog.addEventListener('cancel', event => {
    if (!dialog.matches('.showcase')) return;
    event.preventDefault();
    if (dialog.matches('.capture-mode')) captureMode(false);
    else closeCard();
  });
  dialog.addEventListener('close', () => {
    if (detailReturn?.isConnected) detailReturn.focus({ preventScroll: true });
    if (dialog.matches('.showcase')) window.scrollTo(0, showcaseScroll);
    dialog.className = '';
  });
  window.addEventListener('hashchange', () => {
    const card = catalog.cards.get(showcaseId());
    if (card) { showCard(card); return; }
    if (dialog.matches('.showcase') && dialog.open) {
      dialog.close();
      if (page === getPage()) return;
    }
    if (location.hash === '#history') albumSection = '抽卡记录';
    toast.hidden = true;
    page = getPage();
    render();
    main.focus();
    window.scrollTo(0, 0);
  });
  window.addEventListener('storage', event => {
    if (event.key !== STORE) return;
    if (busy || dialog.matches('.showcase[open]')) { externalChange = true; return; }
    synchronize();
    render();
  });
  systemMotion.addEventListener('change', () => { document.documentElement.dataset.motion = reduced() ? 'reduced' : 'full'; });
  render();
  if (catalog.cards.has(showcaseId())) showCard(catalog.cards.get(showcaseId()));
}
