import { createBodySamples, readContactPixels } from "./sprite-contact.js";

const shader = /* wgsl */ `
struct Sprite {
  position: vec4f,
  region: vec4f,
  motion: vec4f,
  crop: vec4f,
}

struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) corner: vec2f,
}

@group(0) @binding(0) var<uniform> sprite: Sprite;
@group(0) @binding(1) var spriteSampler: sampler;
@group(0) @binding(2) var atlas: texture_2d<f32>;

@vertex
fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
  let corners = array<vec2f, 4>(
    vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(1, 1)
  );
  let corner = corners[index];
  let lean = vec2f(sprite.motion.x * (0.84 - corner.y), 0);
  return Vertex(
    vec4f(sprite.position.xy + corner * sprite.position.zw + lean, 0, 1),
    sprite.region.xy + corner * sprite.region.zw,
    corner
  );
}

@fragment
fn fragment(input: Vertex) -> @location(0) vec4f {
  let visible = 1.0 - smoothstep(sprite.crop.x - sprite.crop.y, sprite.crop.x + sprite.crop.y, input.corner.y);
  let pixel = textureSample(atlas, spriteSampler, input.uv) * (sprite.motion.z * visible);
  if (sprite.motion.y > 0.0) {
    return vec4f(mix(pixel.rgb, vec3f(1.0, 0.83, 0.59) * pixel.a, sprite.motion.y), pixel.a);
  }
  return pixel;
}
`;

export async function createRenderer(canvas, manifest, onError, capacity) {
  let device;
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    device = await adapter?.requestDevice();
  } catch (error) {
    console.warn("WebGPU není dostupné, používám Canvas 2D.", error);
  }
  if (!device) return canvasRenderer(canvas, manifest);
  const context = canvas.getContext("webgpu");
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "premultiplied" });
  device.addEventListener("uncapturederror", ({ error }) => onError(error));
  device.lost.then(() => onError(new Error("Připojení ke grafice se přerušilo. Obnov stránku.")));

  const module = device.createShaderModule({ code: shader });
  const compilation = await module.getCompilationInfo();
  const shaderError = compilation.messages.find(({ type }) => type === "error");
  if (shaderError) throw new Error(shaderError.message);
  const spriteLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { hasDynamicOffset: true, minBindingSize: 64 } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
    ],
  });
  const pipeline = await device.createRenderPipelineAsync({
    layout: device.createPipelineLayout({ bindGroupLayouts: [spriteLayout] }),
    vertex: { module, entryPoint: "vertex" },
    fragment: {
      module,
      entryPoint: "fragment",
      targets: [{
        format,
        blend: {
          color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
          alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
        },
      }],
    },
    primitive: { topology: "triangle-strip" },
  });

  const alignment = device.limits.minUniformBufferOffsetAlignment;
  const stride = Math.ceil(64 / alignment) * alignment;
  const uniforms = device.createBuffer({
    size: stride * capacity * 4, // A corner crossing can show four pieces of one sprite.
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  const atlases = Object.fromEntries(await Promise.all(
    Object.keys(manifest.clips).map(async (name) => {
      const filename = manifest.atlases?.[name] ?? `${name}.webp`;
      const response = await fetch(`assets/${filename}`);
      if (!response.ok) throw new Error(`Animaci ${name} se nepodařilo načíst.`);
      const bitmap = await createImageBitmap(await response.blob());
      const contactPixels = readContactPixels(bitmap, manifest.cell);
      const size = [bitmap.width, bitmap.height];
      const texture = device.createTexture({
        size,
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      device.queue.copyExternalImageToTexture({ source: bitmap }, { texture, premultipliedAlpha: true }, size);
      bitmap.close();
      const bindGroup = device.createBindGroup({
      layout: spriteLayout,
        entries: [
          { binding: 0, resource: { buffer: uniforms, size: 64 } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: texture.createView() },
        ],
      });
      return [name, { bindGroup, width: size[0], height: size[1], contactPixels }];
    })
  ));

  const portalContact = await portalPixels(manifest);
  const values = new Float32Array(16);
  const { cell, columns } = manifest;

  return {
    bodySamples: createBodySamples(atlases, manifest, portalContact),
    resize(width, height) {
      const scale = Math.min(window.devicePixelRatio || 1, 2, device.limits.maxTextureDimension2D / Math.max(width, height));
      const pixelWidth = Math.max(1, Math.round(width * scale));
      const pixelHeight = Math.max(1, Math.round(height * scale));
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    },
    draw(sprites, width, height) {
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: "clear",
          storeOp: "store",
        }],
      });
      pass.setPipeline(pipeline);
      sprites.forEach(({ name, frame, x, y, size, stretch, sway, flash, opacity = 1, clipY }, index) => {
        const atlas = atlases[name];
        const spriteHeight = size * stretch;
        const top = y - size / 2 + (size - spriteHeight) * .84;
        values.set([
          (x - size / 2) * 2 / width - 1, 1 - top * 2 / height, size * 2 / width, -spriteHeight * 2 / height,
          (frame % columns * cell + .5) / atlas.width, (Math.floor(frame / columns) * cell + .5) / atlas.height,
          (cell - 1) / atlas.width, (cell - 1) / atlas.height,
          sway * 2 / width, flash, opacity, 0,
          clipY === undefined ? 2 : (clipY - top) / spriteHeight, 1.5 / spriteHeight, 0, 0,
        ]);
        const offset = index * stride;
        device.queue.writeBuffer(uniforms, offset, values);
        pass.setBindGroup(0, atlas.bindGroup, [offset]);
        pass.draw(4);
      });
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}


async function portalPixels(manifest) {
  const masks = await fetch("assets/portal-contact.webp");
  if (!masks.ok) throw new Error("Chybí masky pro kontakt s portálem.");
  const bitmap = await createImageBitmap(await masks.blob());
  const portalContact = readContactPixels(bitmap, manifest.cell);
  bitmap.close();
  return portalContact;
}

async function canvasRenderer(canvas, manifest) {
  const { cell, columns } = manifest;
  const atlases = Object.fromEntries(await Promise.all(Object.keys(manifest.clips).map(async name => {
    const image = new Image();
    image.src = "assets/" + (manifest.atlases?.[name] ?? name + ".webp");
    await image.decode();
    return [name, { image, contactPixels: readContactPixels(image, cell) }];
  })));
  const portalContact = await portalPixels(manifest);
  const ctx = canvas.getContext("2d");
  return {
    bodySamples: createBodySamples(atlases, manifest, portalContact),
    resize(w, h) { canvas.width = w; canvas.height = h; },
    draw(sprites, width, height) {
      ctx.clearRect(0, 0, width, height);
      for (const { name, x, y, size, stretch, frame, opacity = 1, sway = 0, clipY, flash } of sprites) {
        ctx.save();
        if (clipY !== undefined) {
          ctx.beginPath();
          ctx.rect(0, 0, width, clipY);
          ctx.clip();
        }
        ctx.globalAlpha = opacity;
        if (flash) ctx.filter = `brightness(${1 + flash})`;
        const heightPx = size * stretch;
        if (sway) ctx.transform(1, 0, -sway / heightPx, 1, sway * (y + .34 * size) / heightPx, 0);
        ctx.drawImage(atlases[name].image, frame % columns * cell, Math.floor(frame / columns) * cell,
          cell, cell, x - size / 2, y - size / 2 + (size - heightPx) * .84, size, heightPx);
        ctx.restore();
      }
    },
  };
}
