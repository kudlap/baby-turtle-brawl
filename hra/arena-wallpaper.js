const regions = [
  [.15, .27, .16], [.29, .16, .08], [.11, .60, .12], [.23, .79, .19],
  [.43, .86, .08], [.53, .13, .12], [.75, .19, .14], [.91, .30, .11],
];
const palettes = [
  ["#a84f261c", "#94552c3b"], ["#8b775125", "#8670443b"],
  ["#c1863d1c", "#9d693a36"], ["#7e82551a", "#77744934"],
];
const sidesByShape = [0, 3, 4, 5, 6];
const randomWord = new Uint32Array(1);

function random() {
  return crypto.getRandomValues(randomWord)[0] / 2 ** 32;
}

function polygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
}

function silhouette(ctx, shape, width, height, unit) {
  const [fill, stroke] = palettes[shape.palette];
  const radius = shape.radius * unit;
  ctx.save();
  ctx.translate(shape.x * width, shape.y * height);
  ctx.rotate(shape.angle);
  ctx.lineWidth = Math.max(.75, unit / 750);
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  for (let echo = shape.echoes; echo >= 0; echo--) {
    ctx.save();
    ctx.translate(-echo * radius * .26, echo * radius * .20);
    ctx.globalAlpha = 1 - echo * .27;
    if (shape.sides === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    } else {
      polygon(ctx, Array.from({ length: shape.sides }, (_, i) => {
        const angle = -Math.PI / 2 + i * Math.PI * 2 / shape.sides;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius];
      }));
    }
    if (echo === 0) ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function cube(ctx, x, y, radius) {
  const top = [0, -1.02], left = [-.91, -.5], front = [0, 0], right = [.91, -.5];
  const lowerLeft = [-.91, .55], lowerFront = [0, 1.05], lowerRight = [.91, .55];
  const faces = [
    { points: [top, right, front, left], fill: "#d2a16645" },
    { points: [left, front, lowerFront, lowerLeft], fill: "#af6b4148" },
    { points: [front, right, lowerRight, lowerFront], fill: "#85543750" },
  ];
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 1 / radius;
  ctx.scale(radius, radius);
  ctx.strokeStyle = "#8b503b61";
  for (let echo = 3; echo >= 0; echo--) {
    ctx.save();
    ctx.translate(-echo * .43, echo * .15);
    ctx.scale(1 - echo * .08, 1 - echo * .08);
    ctx.globalAlpha = echo ? .61 - echo * .13 : 1;
    for (const { points, fill } of faces) {
      polygon(ctx, points);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function createArenaWallpaper(canvases) {
  const layers = Array.from(canvases, canvas => ({
    canvas, ctx: canvas.getContext("2d"),
  }));
  let shapes = [];
  let prism = { x: .79, y: .74, radius: .155 };
  let width = 0;
  let height = 0;

  function draw() {
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const unit = Math.min(width, height);
    layers.forEach(({ canvas, ctx }, index) => {
      if (!ctx) return;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      for (const shape of shapes) {
        if (shape.layer === index) silhouette(ctx, shape, width, height, unit);
      }
      if (index === 0) {
        ctx.strokeStyle = "#a36a4430";
        ctx.beginPath();
        ctx.arc(prism.x * width, prism.y * height, unit * prism.radius * 1.55, 0, 2 * Math.PI);
        ctx.stroke();
      } else {
        cube(ctx, prism.x * width, prism.y * height, unit * prism.radius);
      }
    });
  }

  return {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      draw();
    },
    snapshot: () => ({ shapes, prism }),
    restore(scene) {
      if (!Array.isArray(scene.shapes) || scene.shapes.length > regions.length ||
          scene.shapes.some(s => !sidesByShape.includes(s.sides) || !palettes[s.palette] ||
            !Number.isInteger(s.echoes) || s.echoes < 0 || s.echoes > 2)) return;
      shapes = scene.shapes;
      prism = scene.prism;
      draw();
    },
    randomize() {
      shapes = regions.map(([x, y, radius]) => ({
        x: x + (random() - .5) * .10,
        y: y + (random() - .5) * .11,
        radius: radius * (.39 + random() * .28),
        angle: random() * Math.PI,
        sides: sidesByShape[Math.floor(random() * sidesByShape.length)],
        palette: Math.floor(random() * palettes.length),
        echoes: Math.floor(random() * 3),
        layer: random() < .58 ? 0 : 1,
      }));
      // Keep at least one paper silhouette on each plane even after an unusual draw.
      shapes[0].layer = 0;
      shapes[1].layer = 1;
      prism = {
        x: (random() < .5 ? .23 : .78) + (random() - .5) * .10,
        y: .71 + random() * .14,
        radius: .124 + random() * .036,
      };
      draw();
    },
  };
}
