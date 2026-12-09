export const sceneLayout = { ratio: 1.9, x: .52, y: .78, sprite: .28 };

export function artFor(catalog, card) {
  const custom = catalog.art?.cards[card.id];
  if (!custom) return { image: `assets/scenes/${card.team}.png`, portrait: card.portrait };
  const [width, height, left, top, right, bottom] = custom.box;
  return {
    ...catalog.art.scenes[custom.scene],
    portrait: custom.portrait ?? card.portrait,
    sprite: {
      height: sceneLayout.sprite * height / (bottom - top),
      aspect: width / height,
      anchorX: (left + right) / (2 * width),
      anchorY: bottom / height,
    },
  };
}
