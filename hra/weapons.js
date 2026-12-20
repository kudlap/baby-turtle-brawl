export const weapons = [
  {
    id: "pistol", label: "Pistole", grip: "one", image: "assets/pistole-pickup.png", ammo: 5, cooldown: 0,
    projectile: { speed: 660, spread: [0], size: .21, impact: .42 },
  },
  {
    id: "shotgun", label: "Brokovnice", grip: "two", image: "assets/shotgun-pickup.webp", ammo: 5, cooldown: 245,
    projectile: { className: "shotgun-pellet", speed: 913, spread: [-.095, 0, .095], size: .052, impact: .29 },
  },
  {
    id: "spark", label: "Jiskrová pistole", grip: "one", image: "assets/spark-pickup.webp", ammo: 7, cooldown: 122, tip: "spark",
    projectile: { className: "spark-shot", speed: 1133, spread: [0], size: .12, impact: .33 },
  },
  {
    id: "bubble", label: "Bublinomet", grip: "two", image: "assets/bubble-pickup.webp", ammo: 4, cooldown: 297, tip: "bubble",
    projectile: {
      className: "bubble-shot", speed: 616, spread: [0], size: .18, impact: .55,
      range: .75, growth: 1.9, hitScale: .38,
    },
  },
  {
    id: "acorn", label: "Prak", grip: "acorn", image: "assets/acorn-pickup.webp", ammo: 5, cooldown: 270,
    projectile: {
      className: "acorn-shot", speed: 671, spread: [0], size: .15, impact: .3,
      hop: 115, range: .65, growth: 1, hitScale: .32,
    },
  },
];
