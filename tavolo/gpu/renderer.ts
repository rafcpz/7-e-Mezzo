// Draws the whole table with WebGPU: sets up the device, runs the passes of shaders.js in order and says
// when the picture is final, so the loop can stop. It reads the physics and never changes it.
import type { TableLight } from '../../settings';
import type { CoinWorld } from '../coinPhysics';
import { paintArt } from './art';
import { buildPieces, buildTable, VERTEX_FLOATS, type Mesh, type TableShape } from './meshes';
import { Pace } from './pace';
import { INST, MAX_NOTES, MAX_PIECES, NX, NY, Poses } from './poses';
import * as WGSL from './shaders.js';

/** What to draw, in CSS px of the window. */
export interface View {
  cx: number; cy: number; r: number;                          // the plate
  table: { x: number; y: number; a: number; b: number };      // the tabletop: centre from the plate's, half-axes
  light: TableLight;
}
export interface Quality { scale?: number; stillFrames: number } // a fixed scale turns Pace off
export interface TableRenderer {
  /** Draws a frame; true when nothing moves and the picture is final. */
  frame(world: CoinWorld, dt: number, view: View): boolean;
  /** Resolves when the GPU has finished what was drawn so far. */
  ready(): Promise<void>;
  destroy(): void;
}

const CAMERA = 7.2;           // height of the camera over the plate, in plate radii: a slight perspective
const SHADOW = 2048;
const ENV_SIZE = 256, ENV_LEVELS = 6;
const FULL: Quality = { stillFrames: 48 };
const SUN = (v => { const l = Math.hypot(...v); return v.map(x => x / l); })([-.46, .55, .92]);
// The halogen lamp hangs a little off the centre of the table, so the reliefs read
const LAMP = { x: -.12, y: .22, z: 4.1, bulb: .13, near: .7, far: 5, zoom: 1.5 };
// Bloom, vignette and exposure for each light
const GRADE: Record<TableLight, number[]> = { alogena: [.06, .62, 1.15, 0], diffusa: [.045, .55, 1.22, 0] };

const halton = (i: number, base: number) => { let f = 1, r = 0; while (i) { f /= base; r += f * (i % base); i = Math.floor(i / base); } return r; };

/** Rejects when this device cannot draw it. `onFail` is called at most once, if it breaks later. */
export async function createRenderer(canvas: HTMLCanvasElement, onFail: () => void, quality: Quality = FULL): Promise<TableRenderer> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('WebGPU is not available');
  const dev = await adapter.requestDevice();
  const stop = new AbortController();
  let alive = true;
  const destroy = () => { if (!alive) return; alive = false; stop.abort(); dev.destroy(); };
  let broken = false, started = false;
  const fail = (why: string) => {
    if (!alive || broken) return;
    broken = true;
    console.warn('Table drawing stopped:', why);
    if (started) onFail();
  };
  void dev.lost.then(i => fail(i.message || i.reason));
  dev.onuncapturederror = e => fail(e.error.message);
  try {
    const renderer = await setUp(dev, canvas, quality, stop.signal, destroy);
    if (broken) throw new Error('The device was lost while setting up');
    started = true;
    return renderer;
  } catch (e) {
    destroy();
    throw e;
  }
}

async function setUp(dev: GPUDevice, canvas: HTMLCanvasElement, quality: Quality, signal: AbortSignal, destroy: () => void): Promise<TableRenderer> {
  const ctx = canvas.getContext('webgpu');
  if (!ctx) throw new Error('No WebGPU canvas');
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device: dev, format, alphaMode: 'opaque' });

  const T = GPUTextureUsage, B = GPUBufferUsage, S = GPUShaderStage;
  const buffer = (size: number, usage: number) => dev.createBuffer({ size, usage: usage | B.COPY_DST });
  const texture = (w: number, h: number, format: GPUTextureFormat, usage: number, mipLevelCount = 1) =>
    dev.createTexture({ size: [Math.max(1, w), Math.max(1, h)], format, usage, mipLevelCount });

  // ---- What every pass reads
  const frameB = buffer(368, B.UNIFORM), gradeB = buffer(16, B.UNIFORM);
  const instB = buffer(INST * 4 * (MAX_PIECES + 1), B.STORAGE), heightB = buffer(NX * NY * 4 * MAX_NOTES, B.STORAGE);
  const linear = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const trilinear = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 4 });
  const compare = dev.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });

  const tex = (binding: number, visibility: number, sampleType: GPUTextureSampleType = 'float', viewDimension: GPUTextureViewDimension = '2d'): GPUBindGroupLayoutEntry =>
    ({ binding, visibility, texture: { sampleType, viewDimension } });
  const store = (binding: number, format: GPUTextureFormat): GPUBindGroupLayoutEntry => ({ binding, visibility: S.COMPUTE, storageTexture: { format } });
  const ALL = S.VERTEX | S.FRAGMENT | S.COMPUTE;
  const frameL = dev.createBindGroupLayout({ entries: [
    { binding: 0, visibility: ALL, buffer: {} },
    { binding: 1, visibility: ALL, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: ALL, buffer: { type: 'read-only-storage' } },
  ] });
  const sceneL = dev.createBindGroupLayout({ entries: [
    { binding: 0, visibility: S.FRAGMENT, sampler: {} }, tex(1, S.FRAGMENT), tex(2, S.FRAGMENT, 'float', '2d-array'), tex(3, S.FRAGMENT, 'float', '2d-array'),
    tex(4, S.FRAGMENT, 'float', '2d-array'), tex(5, S.FRAGMENT), tex(6, S.FRAGMENT, 'depth'), { binding: 7, visibility: S.FRAGMENT, sampler: { type: 'comparison' } },
    tex(8, S.FRAGMENT, 'unfilterable-float'),
  ] });
  const aoL = dev.createBindGroupLayout({ entries: [tex(0, S.COMPUTE, 'depth'), tex(1, S.COMPUTE), store(2, 'r32float')] });
  const taaL = dev.createBindGroupLayout({ entries: [
    tex(0, S.COMPUTE), tex(1, S.COMPUTE), tex(2, S.COMPUTE), store(3, 'rgba16float'), { binding: 4, visibility: S.COMPUTE, sampler: {} }, tex(5, S.COMPUTE, 'depth'),
  ] });

  // ---- Pipelines, compiled off the main thread
  const layout = (...bindGroupLayouts: GPUBindGroupLayout[]) => dev.createPipelineLayout({ bindGroupLayouts });
  const vertexBuffer: GPUVertexBufferLayout = { arrayStride: VERTEX_FLOATS * 4, attributes: [
    { shaderLocation: 0, format: 'float32x3', offset: 0 }, { shaderLocation: 1, format: 'float32x3', offset: 12 },
    { shaderLocation: 2, format: 'float32x2', offset: 24 }, { shaderLocation: 3, format: 'float32', offset: 32 },
  ] };
  const drawing = (code: string, layout: GPUPipelineLayout, formats: GPUTextureFormat[], depthStencil: GPUDepthStencilState) => {
    const module = dev.createShaderModule({ code });
    return dev.createRenderPipelineAsync({
      layout, vertex: { module, buffers: [vertexBuffer] }, primitive: { topology: 'triangle-list' }, depthStencil,
      ...(formats.length > 0 && { fragment: { module, targets: formats.map(format => ({ format })) } }),
    });
  };
  const computing = (code: string, layout: GPUPipelineLayout | 'auto', entryPoint = 'main') =>
    dev.createComputePipelineAsync({ layout, compute: { module: dev.createShaderModule({ code }), entryPoint } });
  const DEPTH = 'depth32float' as const, HDR = 'rgba16float' as const;
  const screenModule = dev.createShaderModule({ code: WGSL.screenWGSL });
  const [shadowP, prepassP, sceneP, aoP, taaP, downP, upP, envP, screenP, art] = await Promise.all([
    drawing(WGSL.shadowWGSL, layout(frameL), [], { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 1, depthBiasSlopeScale: 1.5 }),
    drawing(WGSL.prepassWGSL, layout(frameL), ['rgba8unorm', 'rg16float'], { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less' }),
    drawing(WGSL.sceneWGSL, layout(frameL, sceneL), [HDR], { format: DEPTH, depthWriteEnabled: false, depthCompare: 'equal' }),
    computing(WGSL.aoWGSL, layout(frameL, aoL)),
    computing(WGSL.taaWGSL, layout(frameL, taaL)),
    computing(WGSL.bloomWGSL, 'auto', 'down'),
    computing(WGSL.bloomWGSL, 'auto', 'up'),
    computing(WGSL.envWGSL, 'auto'),
    dev.createRenderPipelineAsync({ layout: 'auto', vertex: { module: screenModule }, fragment: { module: screenModule, targets: [{ format }] } }),
    paintArt(dev, signal),
  ]);
  const group = (layout: GPUBindGroupLayout, ...resources: GPUBindingResource[]) =>
    dev.createBindGroup({ layout, entries: resources.map((resource, binding) => ({ binding, resource })) });
  const frameG = group(frameL, { buffer: frameB }, { buffer: instB }, { buffer: heightB });

  // ---- The room each light makes, blurred for each roughness
  const room = (halogen: number) => {
    const env = texture(ENV_SIZE, ENV_SIZE, HDR, T.TEXTURE_BINDING | T.STORAGE_BINDING, ENV_LEVELS);
    const e = dev.createCommandEncoder(), p = e.beginComputePass();
    p.setPipeline(envP);
    for (let mip = 0; mip < ENV_LEVELS; mip++) {
      const params = buffer(16, B.UNIFORM), n = Math.ceil((ENV_SIZE >> mip) / 8);
      dev.queue.writeBuffer(params, 0, new Float32Array([mip / (ENV_LEVELS - 1), halogen, 0, 0]));
      p.setBindGroup(0, group(envP.getBindGroupLayout(0), env.createView({ baseMipLevel: mip, mipLevelCount: 1 }), { buffer: params }));
      p.dispatchWorkgroups(n, n);
    }
    p.end();
    dev.queue.submit([e.finish()]);
    return env;
  };
  const rooms: Record<TableLight, GPUTexture> = { alogena: room(1), diffusa: room(0) };
  const shadowMap = texture(SHADOW, SHADOW, DEPTH, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING).createView();

  // ---- Shapes
  const upload = <K extends string>(mesh: Mesh<K>) => {
    const vertices = buffer(mesh.vertices.byteLength, B.VERTEX), indices = buffer(mesh.indices.byteLength, B.INDEX);
    dev.queue.writeBuffer(vertices, 0, mesh.vertices);
    dev.queue.writeBuffer(indices, 0, mesh.indices);
    return { vertices, indices, ranges: mesh.ranges };
  };
  const pieces = upload(buildPieces());
  let shape: TableShape | null = null;
  let table: ReturnType<typeof upload<'table'>> | null = null;

  // ---- Everything that depends on the size of the drawing
  const targets = (w: number, h: number) => {
    const all: GPUTexture[] = [];
    const make = (w: number, h: number, format: GPUTextureFormat, usage: number) => { const t = texture(w, h, format, usage | T.TEXTURE_BINDING); all.push(t); return t; };
    const drawn = (format: GPUTextureFormat) => make(w, h, format, T.RENDER_ATTACHMENT).createView();
    const depth = drawn(DEPTH), normals = drawn('rgba8unorm'), velocity = drawn('rg16float'), hdr = drawn(HDR);
    const ao = make(w, h, 'r32float', T.STORAGE_BINDING).createView();
    const history = [0, 1].map(() => make(w, h, HDR, T.STORAGE_BINDING).createView());
    const small = (k: number) => make(w >> k, h >> k, HDR, T.STORAGE_BINDING);
    const downs = [1, 2, 3, 4, 5].map(small), ups = [1, 2, 3, 4].map(small);
    const scene = (light: TableLight) => group(sceneL, trilinear, rooms[light].createView(), art.relief.createView(), art.metal.createView(), art.paper.createView(), art.felt.createView(), shadowMap, compare, ao);
    const downL = downP.getBindGroupLayout(0), upL = upP.getBindGroupLayout(0);
    return {
      w, h, depth, normals, velocity, hdr,
      scene: { alogena: scene('alogena'), diffusa: scene('diffusa') } satisfies Record<TableLight, GPUBindGroup>,
      ao: group(aoL, depth, normals, ao),
      taa: [0, 1].map(i => group(taaL, hdr, history[1 - i], velocity, history[i], linear, depth)),
      down: [0, 1].map(i => downs.map((to, k) => ({
        // `add` (binding 1) is not used on the way down, so the automatic layout leaves it out
        g: dev.createBindGroup({ layout: downL, entries: [{ binding: 0, resource: k ? downs[k - 1].createView() : history[i] }, { binding: 2, resource: to.createView() }, { binding: 3, resource: linear }] }), to,
      }))),
      up: [3, 2, 1, 0].map(k => ({ g: group(upL, (k === 3 ? downs[4] : ups[k + 1]).createView(), downs[k].createView(), ups[k].createView(), linear), to: ups[k] })),
      screen: [0, 1].map(i => group(screenP.getBindGroupLayout(0), history[i], ups[0].createView(), linear, { buffer: gradeB })),
      destroy: () => { for (const t of all) t.destroy(); },
    };
  };
  let R: ReturnType<typeof targets> | null = null;

  const poses = new Poses(), pace = new Pace();
  const inst = new Float32Array(INST * (MAX_PIECES + 1)), heights = new Float32Array(NX * NY * MAX_NOTES);
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  inst.set([...identity, ...identity, 0, 0, 0, 0, 1]);        // the table: still, opaque
  const F = new Float32Array(92);
  let frame = 0, still = 0, last = 0, seen = '';

  function uniforms(view: View, w: number, h: number, table: TableShape) {
    const { w: PW, h: PH } = R!, H = CAMERA;
    // The camera sits over the plate: the plate's plane (z = 0) falls exactly where the page has it
    const sx = 2 * view.r / w, sy = 2 * view.r / h, ox = 2 * view.cx / w - 1, oy = 1 - 2 * view.cy / h;
    const near = 1 - 4 / H, far = 1 + 1 / H, zb = 1 / (1 / far - 1 / near), za = -zb / near;
    const j = frame % 64 + 1, jx = (halton(j, 2) - .5) * 2 / PW, jy = (halton(j, 3) - .5) * 2 / PH;
    const camera = (x: number, y: number) => [sx, 0, 0, 0, 0, sy, 0, 0, -x / H, -y / H, -za / H, -1 / H, x, y, za + zb, 1];
    const now = camera(ox, oy);
    F.copyWithin(76, 16, 32);                                   // viewOld: what viewStill was
    if (frame === 0) F.set(now, 76);
    F.set(camera(ox + jx, oy + jy), 0);
    F.set(now, 16);
    const halogen = view.light === 'alogena', S = 1 / 2.75, D = 8;
    const lamp = [table.x + LAMP.x, table.y + LAMP.y, LAMP.z], lb = 1 / (1 / LAMP.far - 1 / LAMP.near), la = -lb / LAMP.near, f = LAMP.zoom;
    if (halogen) F.set([f, 0, 0, 0, 0, f, 0, 0, 0, 0, -la, -1, -lamp[0] * f, -lamp[1] * f, la * lamp[2] + lb, lamp[2]], 32);
    else {
      const n = SUN, l = Math.hypot(n[2], n[0]), x = [n[2] / l, 0, -n[0] / l];
      const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
      F.set([x[0] * S, y[0] * S, -n[0] / D, 0, x[1] * S, y[1] * S, -n[1] / D, 0, x[2] * S, y[2] * S, -n[2] / D, 0, 0, 0, .5, 1], 32);
    }
    F.set([256 * PW / w, 0, H, H, ...SUN, D * S * .5, sx, sy, ox, oy, za, zb, jx, jy, ...lamp, halogen ? 1 : 0, la, lb, f, LAMP.bulb, PW, PH, frame, still], 48);
    dev.queue.writeBuffer(frameB, 0, F);
    dev.queue.writeBuffer(gradeB, 0, new Float32Array(GRADE[view.light]));
  }

  function draw(light: TableLight, coins: number, notes: number) {
    const t = R!, i = frame & 1, e = dev.createCommandEncoder();
    const things = (p: GPURenderPassEncoder) => {
      p.setBindGroup(0, frameG);
      p.setVertexBuffer(0, table!.vertices); p.setIndexBuffer(table!.indices, 'uint32');
      p.drawIndexed(table!.ranges.table.count);
      p.setVertexBuffer(0, pieces.vertices); p.setIndexBuffer(pieces.indices, 'uint32');
      const each = (name: keyof typeof pieces.ranges, count: number, from: number) => { const m = pieces.ranges[name]; if (count) p.drawIndexed(m.count, count, m.first, 0, from); };
      each('plate', 1, 0); each('coin', coins, 1); each('note', notes, 1 + coins);
      p.end();
    };
    const over = (p: GPUComputePassEncoder, w: number, h: number) => p.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
    const clear = (view: GPUTextureView): GPURenderPassColorAttachment => ({ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] });
    const newDepth = (view: GPUTextureView): GPURenderPassDepthStencilAttachment => ({ view, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' });

    const shadow = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: newDepth(shadowMap) });
    shadow.setPipeline(shadowP); things(shadow);
    const prepass = e.beginRenderPass({ colorAttachments: [clear(t.normals), clear(t.velocity)], depthStencilAttachment: newDepth(t.depth) });
    prepass.setPipeline(prepassP); things(prepass);
    const ao = e.beginComputePass();
    ao.setPipeline(aoP); ao.setBindGroup(0, frameG); ao.setBindGroup(1, t.ao); over(ao, t.w, t.h); ao.end();
    const scene = e.beginRenderPass({ colorAttachments: [clear(t.hdr)], depthStencilAttachment: { view: t.depth, depthReadOnly: true } });
    scene.setPipeline(sceneP); scene.setBindGroup(1, t.scene[light]); things(scene);
    const post = e.beginComputePass();
    post.setPipeline(taaP); post.setBindGroup(0, frameG); post.setBindGroup(1, t.taa[i]); over(post, t.w, t.h);
    post.setPipeline(downP); for (const { g, to } of t.down[i]) { post.setBindGroup(0, g); over(post, to.width, to.height); }
    post.setPipeline(upP); for (const { g, to } of t.up) { post.setBindGroup(0, g); over(post, to.width, to.height); }
    post.end();
    const screen = e.beginRenderPass({ colorAttachments: [clear(ctx!.getCurrentTexture().createView())] });
    screen.setPipeline(screenP); screen.setBindGroup(0, t.screen[i]); screen.draw(3); screen.end();
    dev.queue.submit([e.finish()]);
  }

  return {
    frame(world, dt, view) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h || !view.r) return true;
      const now = performance.now();
      if (last && !quality.scale) pace.sample(now - last);
      last = now;

      const scale = quality.scale ?? Math.min(pace.scale, devicePixelRatio || 1);
      const PW = Math.max(1, Math.round(w * scale)), PH = Math.max(1, Math.round(h * scale));
      if (!R || R.w !== PW || R.h !== PH) {
        R?.destroy();
        canvas.width = PW; canvas.height = PH;
        R = targets(PW, PH);
        frame = 0;
      }
      const tab: TableShape = { x: view.table.x / view.r, y: -view.table.y / view.r, a: view.table.a / view.r, b: view.table.b / view.r };
      if (!shape || (['x', 'y', 'a', 'b'] as const).some(k => Math.abs(tab[k] - shape![k]) > 1e-4)) {
        table?.vertices.destroy(); table?.indices.destroy();
        table = upload(buildTable(tab));
        shape = tab; frame = 0;
      }

      const s = poses.update(world, dt, inst, heights), key = [view.cx, view.cy, view.r, view.light, w, h].join();
      still = frame === 0 || s.moved || key !== seen || world.hasMoving() ? 0 : still + 1;
      seen = key;
      for (let i = 0; i < s.notes; i++) inst[(1 + s.coins + i) * INST + 37] = pieces.ranges.note.vertex; // where its grid starts
      dev.queue.writeBuffer(instB, 0, inst, 0, INST * (1 + s.coins + s.notes));
      if (s.notes) dev.queue.writeBuffer(heightB, 0, heights, 0, NX * NY * s.notes);
      uniforms(view, w, h, tab);
      draw(view.light, s.coins, s.notes);
      frame++;
      const done = still >= quality.stillFrames;
      if (done) last = 0;
      return done;
    },
    ready: async () => { await dev.queue.onSubmittedWorkDone(); },
    destroy,
  };
}
