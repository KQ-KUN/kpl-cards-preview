import { artFor, sceneLayout } from './art.mjs';
import { finishStyle } from './finish.mjs';

const escapeChars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => escapeChars[char]);
export const number = value => String(value).padStart(3, '0');
export const stars = { N: '✦', R: '✦✦', SR: '✦✦✦', SSR: '✦✦✦✦', UR: '✦✦✦✦✦' };

export function featuredHonor(card) {
  if (card.rarity !== 'UR' && card.rarity !== 'SSR') return '';
  return card.honors.find(honor => honor.includes('最有价值')) ?? card.honors[0] ?? '';
}

export function themeFor(catalog, card) {
  const team = catalog.teams[card.team];
  const period = team.periods[card.seasonId];
  return { ...team, ...period, badge: team.badges[period?.mark ?? team.mark] };
}

export function packTheme(catalog, pack) {
  const team = catalog.teams[pack.team];
  return team ? { color: team.primary, accent: team.secondary, theme: team.background } : pack;
}

export function cardFace(card, catalog, showcase = false) {
  const team = themeFor(catalog, card);
  const art = artFor(catalog, card);
  const layout = art.sprite ? ' data-layout="scene"' : '';
  const percent = value => `${value * 100}%`;
  const spriteStyle = art.sprite ? ` style="--sprite-height:${percent(art.sprite.height)};--sprite-left:${percent(-art.sprite.anchorX)};--sprite-top:${percent(-art.sprite.anchorY)}"` : '';
  const pictureStyle = art.sprite ? ` style="--scene-ratio:${sceneLayout.ratio};--scene-x:${percent(sceneLayout.x)};--scene-y:${percent(sceneLayout.y)}"` : '';
  const colors = `--primary:${team.primary};--secondary:${team.secondary};--team-bg:${team.background};--team-border:${team.border};--team-text:${team.text};${finishStyle(card.rarity)}`;
  const honor = showcase ? '' : featuredHonor(card);
  return `<div class="card-face${showcase ? ' showcase-face' : ''}" data-tier="${esc(card.rarity)}" data-team="${esc(card.team)}"${layout} style="${esc(colors)}">
    <div class="card-top"><span class="card-series">KPL<span>赛季收藏</span></span><span class="tier">${esc(card.rarity)}</span></div>
    <div class="card-picture"${pictureStyle}>
      <img class="arena" src="./${esc(art.image)}" alt="">
      <img class="club-seal" src="./${esc(team.badge)}" alt="">
      <img class="portrait" src="./${esc(art.portrait)}" alt=""${spriteStyle}>
    </div>
    <div class="card-caption">
      <div class="card-identity">${showcase ? `<h1 class="player" id="dialog-title">${esc(card.name)}</h1>` : `<b class="player">${esc(card.name)}</b>`}<span class="card-stars" aria-hidden="true">${stars[card.rarity]}</span></div>
      ${honor ? `<p class="card-honor">${esc(honor)}</p>` : ''}
    </div>
    <div class="card-credit">
      <div class="card-team"><b>${esc(team.name)}</b><span>${esc(card.lane)}</span></div>
      <div class="card-imprint"><span class="card-season">${esc(card.season)}</span><span class="card-code">NO. ${number(card.serial)}</span></div>
    </div>
    ${showcase ? `<div class="showcase-facts"><p class="showcase-games"><span>赛季出场</span><b>${esc(card.games)} 局</b></p>
      ${card.honors.length ? `<ul class="detail-tags detail-awards" aria-label="赛季荣誉">${card.honors.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
      ${card.heroes.length ? `<section><h2>赛季使用英雄</h2><ul class="detail-tags">${card.heroes.map(item => `<li>${esc(item)}</li>`).join('')}</ul></section>` : ''}</div>` : ''}
  </div>`;
}

export function cardTile(card, catalog, status = '') {
  const team = themeFor(catalog, card);
  return `<button class="card-tile" type="button" data-action="detail" data-id="${esc(card.id)}" aria-label="${esc([card.name, team.name, card.season, card.rarity, status].filter(Boolean).join('，'))}">
    ${cardFace(card, catalog)}${status ? `<span class="card-status">${esc(status)}</span>` : ''}
  </button>`;
}

export function packArt(catalog, pack, { mini = false, interactive = false, amount = 1 } = {}) {
  const theme = packTheme(catalog, pack);
  const team = catalog.teams[pack.team];
  const emblem = team?.badges[team.mark] ?? `assets/pack/${pack.mark}.png`;
  const tag = interactive ? 'button' : 'div';
  return `<${tag} class="packet${mini ? ' mini' : ''}" ${interactive ? `type="button" data-action="tear" aria-label="${amount > 1 ? '撕开十包' : '撕开卡包'}，点击封口或向右划动"` : 'aria-hidden="true"'}
    style="--packet-ink:${esc(theme.color)};--packet-foil:${esc(theme.accent)}">
    <span class="packet-body">
      <span class="packet-border">
        <span class="packet-edition">KPL 赛季收藏</span>
        <img src="./${esc(emblem)}" alt="" draggable="false">
        <b>${esc(pack.name)}</b>
        <span class="packet-stars" aria-hidden="true">KPL CARDS</span>
      </span>
    </span>
    ${!mini ? '<span class="packet-back" aria-hidden="true"><span>✦</span><b>赛场卡册</b><small>KPL GAME</small><i></i></span>' : ''}
    <span class="packet-mouth" aria-hidden="true"><i class="packet-crease"></i></span>
    <span class="packet-seal" aria-hidden="true"><span>⇢</span></span>
    ${amount > 1 && !mini ? `<span class="packet-amount" aria-hidden="true">×${amount}</span>` : ''}
  </${tag}>`;
}

export function heading(title, right = '') {
  return `<div class="section-head"><h1>${title}</h1>${right}</div>`;
}

export function detailMarkup(card, catalog, count) {
  const team = themeFor(catalog, card);
  return `<div class="showcase-layout" data-detail-tier="${esc(card.rarity)}" style="--showcase-tint:${esc(team.background)};${finishStyle(card.rarity)}">
    <div class="showcase-tools">
      <button class="secondary" data-action="close" type="button" autofocus>‹ 返回</button>
      <span class="showcase-count">${count ? `收藏 ${count} 张` : '未收录'}</span>
      <button class="text-button" data-action="capture" type="button" aria-label="截图模式，轻点画面恢复控件">截图</button>
      <details class="showcase-export"><summary>导出</summary><div>
        <button type="button" data-action="share" data-id="${esc(card.id)}" data-format="poster">9∶16 海报</button>
        <button type="button" data-action="share" data-id="${esc(card.id)}" data-format="card">3∶4 单卡</button>
      </div></details>
    </div>
    <button class="capture-exit" type="button" data-action="capture" aria-label="退出截图模式" hidden>恢复控件</button>
    <div class="showcase-stage"><div class="showcase-glints" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      ${cardFace(card, catalog, true)}
    </div>
    <p class="showcase-brand">KPL GAME <span>/</span> kplgame.cn</p>
    ${card.story ? `<details class="showcase-more"><summary>赛季故事</summary><p class="story">${esc(card.story)}</p></details>` : ''}
    <p id="share-status" class="showcase-status" role="status"></p>
  </div>`;
}
