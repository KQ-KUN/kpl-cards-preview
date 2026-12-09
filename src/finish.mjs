// The screen and the two PNG formats use the same printing colors.
export const finishes = {
  N: {
    paper: ['#feffff', '#f3f6f8', '#d5dde3'],
    rim: ['#8d9ba7', '#ffffff', '#bfcbd4', '#8a99a5'],
    ink: '#3b4b57', stamp: '#f3f6f8',
  },
  R: {
    paper: ['#f2f9ff', '#e0f1ff', '#a6cced'],
    rim: ['#36628d', '#a3cdef', '#ecfaff', '#6b9ac5', '#345d8b'],
    ink: '#244d76', stamp: '#e6f5ff',
  },
  SR: {
    paper: ['#fbf6ff', '#eee0fa', '#c6a5e2'],
    rim: ['#6a478f', '#b998d8', '#f4e8ff', '#a87ccf', '#654087'],
    ink: '#583674', stamp: '#f3e6ff',
  },
  SSR: {
    paper: ['#fffbee', '#fff0c7', '#efc468'],
    rim: ['#876025', '#ebbc61', '#fff5bb', '#d59f47', '#7b531d'],
    ink: '#6c4619', stamp: '#ffefb9',
  },
  UR: {
    paper: ['#fff3ec', '#f5ddf4', '#ccebf2', '#f9e5af'],
    rim: ['#7359a3', '#f0a9b3', '#f6db92', '#a9ddd6', '#a8c7f9', '#efafe4', '#745993'],
    ink: '#573970', stamp: '#fae7f4',
  },
};

export function finishStyle(tier) {
  const finish = finishes[tier];
  return `--finish-paper:linear-gradient(150deg,${finish.paper.join(',')});--finish-rim:linear-gradient(139deg,${finish.rim.join(',')});--finish-ink:${finish.ink};--finish-stamp:${finish.stamp};--finish-glow:${finish.paper.at(-1)}`;
}
