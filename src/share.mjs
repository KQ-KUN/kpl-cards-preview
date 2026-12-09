import { artFor, sceneLayout } from './art.mjs';
import { number, stars, themeFor } from './render.mjs';

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function makeShare(card, catalog, format = 'card') {
  const team = themeFor(catalog, card);
  const art = artFor(catalog, card);
  const image = new Image();
  const club = new Image();
  const arena = new Image();
  image.src = new URL('../' + art.portrait, import.meta.url).href;
  club.src = new URL('../' + team.badge, import.meta.url).href;
  arena.src = new URL('../' + art.image, import.meta.url).href;
  await Promise.all([image.decode(), club.decode(), arena.decode()]);
  const canvas = document.createElement('canvas');
  const poster = format === 'poster';
  canvas.width = poster ? 1080 : 768;
  canvas.height = poster ? 1920 : 1024;
  const ctx = canvas.getContext('2d');
  const premium = card.rarity === 'UR' || card.rarity === 'SSR';
  const foil = card.rarity === 'UR' ? '#775020' : '#3e5c6a';
  const foilPaper = card.rarity === 'UR' ? '#f6e8bb' : '#ebf0ef';
  const rect = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const line = (color, x, y, w, h, width = 2) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.strokeRect(x, y, w, h); };
  const text = (value, x, y, size, color, { weight = 500, width } = {}) => {
    ctx.font = `${weight} ${size}px system-ui, Microsoft YaHei, sans-serif`;
    ctx.fillStyle = color;
    if (width) ctx.fillText(value, x, y, width);
    else ctx.fillText(value, x, y);
  };
  const star = (x, y, size) => {
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    for (const [dx, dy] of [[.22,-.22],[1,0],[.22,.22],[0,1],[-.22,.22],[-1,0],[-.22,-.22]]) {
      ctx.lineTo(x + dx * size, y + dy * size);
    }
    ctx.closePath();
    ctx.fill();
  };
  const light = ctx.createRadialGradient(canvas.width / 2, canvas.height * .43, 85,
    canvas.width / 2, canvas.height * .47, canvas.height * .61);
  light.addColorStop(0, '#fffdf1');
  light.addColorStop(.66, team.background);
  light.addColorStop(1, '#f5f2e8');
  rect(light, 0, 0, canvas.width, canvas.height);
  if (poster) {
    if (card.rarity === 'UR') {
      const aura = ctx.createConicGradient(.6, 540, 840);
      ['#edd4e076', '#daf1c577', '#d0e8f080', '#fbe9ca82', '#edd4e076'].forEach((color, index) => aura.addColorStop(index / 4, color));
      rect(aura, 0, 0, canvas.width, canvas.height);
    }
    for (const [x, y, size] of [[932,476,24],[135,625,13],[946,1195,13],[130,1285,19],[226,1510,8]]) star(x, y, size);
    ctx.save();
    ctx.translate(540 - 384 * 1.25, 960 - 507 * 1.25);
    ctx.scale(1.25, 1.25);
  }
  const paper = ctx.createLinearGradient(53, 60, 650, 923);
  paper.addColorStop(0, '#fffdfa');
  paper.addColorStop(.57, '#fffcf4');
  paper.addColorStop(1, team.background);
  const frame = ctx.createLinearGradient(53, 60, 715, 923);
  if (card.rarity === 'UR') ['#9c7438', '#f6dcaa', '#bddabf', '#a6bdcf', '#d4afc6', '#a6794a'].forEach((color, index) => frame.addColorStop(index / 5, color));
  else if (premium) ['#728491', '#e6efec', '#788b9a'].forEach((color, index) => frame.addColorStop(index / 2, color));
  else { frame.addColorStop(0, team.border); frame.addColorStop(1, team.primary); }
  ctx.beginPath();
  ctx.roundRect(53, 60, 662, 863, 17);
  ctx.fillStyle = paper;
  ctx.shadowColor = '#243a2b42';
  ctx.shadowBlur = poster ? 39 : 23;
  ctx.shadowOffsetY = 12;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = frame;
  ctx.lineWidth = premium ? 7 : 4;
  ctx.stroke();
  line(premium ? foil : team.border, 67, 74, 634, 835, 1);
  if (premium) {
    line(foil, 73, 80, 622, 823, 1);
    for (const [x, y] of [[67, 74], [701, 74], [67, 909], [701, 909]]) {
      rect(foil, x - 4, y - 4, 8, 8);
    }
  }
  text('KPL  赛季收藏', 87, 124, 28, team.text, { weight: 800 });
  rect(premium ? foilPaper : team.primary, 581, 90, 100, 48);
  if (premium) line(foil, 581, 90, 100, 48);
  text(card.rarity, 598, 124, 30, premium ? foil : '#fffaf0', { weight: 750 });
  ctx.imageSmoothingEnabled = false;
  const artX = 87;
  const artY = 151;
  const artWidth = 594;
  const artHeight = artWidth / sceneLayout.ratio;
  if (art.sprite) {
    const scale = Math.max(artWidth / arena.naturalWidth, artHeight / arena.naturalHeight);
    const cropWidth = artWidth / scale;
    const cropHeight = artHeight / scale;
    ctx.drawImage(arena, (arena.naturalWidth - cropWidth) / 2, (arena.naturalHeight - cropHeight) / 2,
      cropWidth, cropHeight, artX, artY, artWidth, artHeight);
    const center = artX + artWidth * sceneLayout.x;
    const feet = artY + artHeight * sceneLayout.y;
    const height = artHeight * art.sprite.height;
    const width = height * art.sprite.aspect;
    ctx.fillStyle = 'rgba(85, 72, 54, .28)';
    ctx.beginPath();
    ctx.ellipse(center, feet, artWidth * .05, artHeight * .015, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.drawImage(image, Math.round(center - width * art.sprite.anchorX), Math.round(feet - height * art.sprite.anchorY),
      Math.round(width), Math.round(height));
  } else {
    ctx.drawImage(arena, artX, artY, artWidth, artHeight);
    const height = artHeight * .64;
    const width = height * image.naturalWidth / image.naturalHeight;
    ctx.drawImage(image, artX + (artWidth - width) / 2, artY + artHeight * .91 - height, width, height);
  }
  if (['SR', 'SSR', 'UR'].includes(card.rarity)) {
    const glaze = ctx.createLinearGradient(artX, artY, artX + artWidth * .8, artY + artHeight);
    const colors = card.rarity === 'UR' ? ['#f1add124', '#fff1b325', '#d7ffd30c', '#b7dcff3c', '#ffc5ec20'] :
      ['#ffffff00', '#ffffff00', card.rarity === 'SSR' ? '#e5f9ff45' : '#f5faff30', '#ffffff00', '#ffffff00'];
    colors.forEach((color, index) => glaze.addColorStop(index / 4, color));
    rect(glaze, artX, artY, artWidth, artHeight);
  }
  line(team.border, artX, artY, artWidth, artHeight);
  const badgeSize = artWidth * .12;
  ctx.drawImage(club, artX + artWidth * .94 - badgeSize, artY + artHeight * .08, badgeSize, badgeSize);
  text(card.name, 87, 544, 76, team.text, { weight: 850, width: 410 });
  ctx.textAlign = 'right';
  text(stars[card.rarity], 679, 531, 29, premium ? foil : team.primary, { width: 165 });
  ctx.textAlign = 'left';
  rect(team.primary, 87, 567, 594, 60);
  ctx.save();
  ctx.beginPath();
  ctx.rect(87, 567, 594, 60);
  ctx.clip();
  ctx.transform(1, 0, -.43, 1, 0, 0);
  rect('#ffffff1d', 788, 567, 18, 60);
  rect('#ffffff16', 820, 567, 21, 60);
  ctx.restore();
  text(team.name, 105, 608, 33, '#fff', { weight: 800, width: 411 });
  text(card.season, 89, 666, 27, team.text, { weight: 620, width: 438 });
  rect(team.border, 87, 687, 594, 1);
  text('赛季出场', 89, 729, 26, team.text, { weight: 650 });
  ctx.textAlign = 'right';
  text(card.lane, 661, 607, 28, '#fff', { weight: 650, width: 128 });
  text(`NO. ${number(card.serial)}`, 679, 666, 24, team.text, { weight: 720, width: 138 });
  text(`${card.games} 局`, 679, 729, 33, team.text, { weight: 820, width: 132 });
  ctx.textAlign = 'left';
  const tags = (values, y, background, color, size) => {
    let x = 88;
    ctx.font = `650 ${size}px system-ui, Microsoft YaHei, sans-serif`;
    for (const value of values) {
      const width = Math.min(591, Math.ceil(ctx.measureText(value).width) + 22);
      if (x + width > 681) { x = 88; y += size + 13; }
      ctx.beginPath();
      ctx.roundRect(x, y, width, size + 10, 5);
      ctx.fillStyle = background;
      ctx.fill();
      text(value, x + 11, y + size + 1, size, color, { weight: 650, width: width - 22 });
      x += width + 7;
    }
    return y + size + 10;
  };
  const lineEnd = tags(card.honors, 746, '#f8ebc8', '#715220', 23);
  if (card.heroes.length) {
    const afterHonor = Math.max(792, lineEnd + 8);
    text('赛季使用英雄', 89, afterHonor + 16, 21, team.text, { weight: 730 });
    tags(card.heroes, afterHonor + 30, '#ffffffa8', team.text, 20);
  }
  if (poster) ctx.restore();
  ctx.textAlign = 'center';
  text('KPL GAME  /  kplgame.cn', canvas.width / 2, poster ? 1614 : 976, poster ? 29 : 23, '#4e6056', { weight: 800 });
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成 PNG')), 'image/png'));
}
