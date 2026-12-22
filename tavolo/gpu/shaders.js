// Every WGSL shader of the table, in the order renderer.ts runs them: the room around the table (compute,
// once per light) → shadow map → depth, normals and velocities → ambient occlusion (compute) → HDR colour
// → temporal antialiasing, TAA (compute) → bloom (compute) → screen.
// Units: plate radii, with the plate's centre at the origin and z towards the camera.

const FRAME = /* wgsl */`
struct Frame {
  view: mat4x4f,       // with the TAA jitter
  viewStill: mat4x4f,  // without it, for the velocities
  light: mat4x4f,
  cam: vec4f,          // x = pixels in one repeat of the cloth texture; w = camera height (it sits on the z axis)
  sun: vec4f,          // direction of the diffuse light; w = shadow uv per unit of depth
  proj: vec4f,         // sx, sy, ox, oy
  depthAB: vec4f,      // A, B, jitter x, jitter y
  lamp: vec4f,         // halogen lamp: position; w = 1 when it is on
  lampAB: vec4f,       // depth of the lamp's space (A, B), aperture, bulb radius
  size: vec4f,         // width, height, frame number, still frames in a row
  viewOld: mat4x4f,    // the last frame's viewStill: the page may have scrolled
};
struct Inst { model: mat4x4f, prev: mat4x4f, data: vec4f, extra: vec4f };
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> inst: array<Inst>;
@group(0) @binding(2) var<storage, read> heights: array<f32>;

const NX = 25u; const NY = 13u;   // points of a banknote's sheet (poses.ts)
const PI = 3.14159265;

fn hash2(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn ign(p: vec2f, f: f32) -> f32 { let q = p + 5.588238 * (f % 64.); return fract(52.9829189 * fract(dot(q, vec2f(.06711056, .00583715)))); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(hash2(i), hash2(i + vec2f(1, 0)), u.x), mix(hash2(i + vec2f(0, 1)), hash2(i + vec2f(1, 1)), u.x), u.y);
}
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = .5; var s = 0.; for (var i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
`;

const VERTEX = /* wgsl */`
struct VIn { @location(0) pos: vec3f, @location(1) nor: vec3f, @location(2) uv: vec2f, @location(3) mat: f32,
  @builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32 };
struct Local { p: vec3f, n: vec3f };
fn hAt(base: u32, x: i32, y: i32) -> f32 { return heights[base + u32(clamp(y, 0, i32(NY) - 1)) * NX + u32(clamp(x, 0, i32(NX) - 1))]; }
// Banknotes take their shape from the heights computed in poses.ts
fn local(v: VIn) -> Local {
  let it = inst[v.ii];
  if (it.data.x < .5) { return Local(v.pos, v.nor); }
  let base = u32(it.data.w); let k = v.vi - u32(it.extra.y);
  let x = i32(k % NX); let y = i32(k / NX);
  let dx = (hAt(base, x + 1, y) - hAt(base, x - 1, y)) / (2. / f32(NX - 1u) * 2. * it.extra.z);
  let dy = (hAt(base, x, y + 1) - hAt(base, x, y - 1)) / (2. / f32(NY - 1u) * 2. * it.extra.w);
  return Local(vec3f(v.pos.x * it.extra.z, v.pos.y * it.extra.w, hAt(base, x, y)), normalize(vec3f(-dx, -dy, 1.)));
}
fn rotN(m: mat4x4f, n: vec3f) -> vec3f {
  return normalize(m[0].xyz * n.x / dot(m[0].xyz, m[0].xyz) + m[1].xyz * n.y / dot(m[1].xyz, m[1].xyz) + m[2].xyz * n.z / dot(m[2].xyz, m[2].xyz));
}
`;

export const shadowWGSL = FRAME + VERTEX + /* wgsl */`
@vertex fn vs(v: VIn) -> @builtin(position) vec4f { let l = local(v); return F.light * (inst[v.ii].model * vec4f(l.p, 1.)); }
`;

const SCENE_VS = /* wgsl */`
struct VOut {
  @builtin(position) @invariant clip: vec4f,
  @location(0) w: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f,
  @location(3) @interpolate(flat) mat: u32, @location(4) @interpolate(flat) ii: u32,
  @location(5) cur: vec3f, @location(6) old: vec3f, @location(7) ln: f32,
};
@vertex fn vs(v: VIn) -> VOut {
  let l = local(v); let it = inst[v.ii]; let w = it.model * vec4f(l.p, 1.);
  var o: VOut; o.clip = F.view * w; o.w = w.xyz; o.n = rotN(it.model, l.n); o.uv = v.uv; o.mat = u32(v.mat + .5); o.ii = v.ii; o.ln = v.nor.z;
  o.cur = (F.viewStill * w).xyw; o.old = (F.viewOld * (it.prev * vec4f(l.p, 1.))).xyw; return o;
}
`;

export const prepassWGSL = FRAME + VERTEX + SCENE_VS + /* wgsl */`
struct GOut { @location(0) n: vec4f, @location(1) vel: vec2f };
@fragment fn fs(i: VOut) -> GOut {
  let a = inst[i.ii].extra.x;
  if (a < .999 && ign(i.clip.xy, F.size.z) > a) { discard; }   // dithered fade, the TAA blends it
  var n = normalize(i.n); if (dot(n, vec3f(0., 0., F.cam.w) - i.w) < 0.) { n = -n; }
  let d = i.cur.xy / i.cur.z - i.old.xy / i.old.z;
  return GOut(vec4f(n * .5 + .5, 1.), d * vec2f(.5, -.5));
}
`;

// The room the pieces reflect: a wide lamp over the table and a cold window on one side, or, with the
// halogen lamp, a dark room with its lit shade.
const ENV = /* wgsl */`
fn box(d: vec3f, c: vec3f, up: vec3f, half: vec2f, soft: f32) -> f32 {
  let k = dot(d, c); if (k <= 0.) { return 0.; }
  let x = normalize(cross(up, c)); let y = cross(c, x); let p = abs(vec2f(dot(d, x), dot(d, y)) / k) - half;
  return smoothstep(soft, -soft, max(p.x, p.y));
}
fn room(d: vec3f) -> vec3f {
  if (P.y > .5) {                                          // dark room: the lit shade and little else
    var c = mix(vec3f(.012, .016, .007), vec3f(.075, .052, .030), smoothstep(-.1, 1., d.z)); let r = length(d.xy) / max(d.z, .01);
    if (d.z > 0.) { c += vec3f(.52, .345, .175) * smoothstep(.62, .10, r) + vec3f(.55, .36, .18) * smoothstep(.05, .0, abs(r - .60)); }
    c += vec3f(.55, .33, .15) * box(d, normalize(vec3f(-.9, .35, .35)), vec3f(0, 0, 1), vec2f(.16, .24), .08); return c * (.85 + .3 * sin(d.x * 6. + 1.) * sin(d.y * 5.));
  }
  let up = d.z * .5 + .5;
  var c = mix(vec3f(.05, .038, .028), vec3f(.36, .32, .27), smoothstep(.35, 1., up));
  c += vec3f(1.25, 1.10, .90) * pow(max(0., dot(d, normalize(vec3f(-.25, .3, 1.)))), 9.);
  c *= .8 + .35 * sin(d.x * 5. + 1.) * sin(d.y * 4. + .4);          // uneven ceiling: metals need something to reflect
  c += vec3f(13., 11.2, 8.8) * box(d, normalize(vec3f(-.46, .55, .92)), vec3f(0, 1, 0), vec2f(.23, .17), .03);
  c += vec3f(1.5, 2.0, 2.7) * box(d, normalize(vec3f(.95, .1, .62)), vec3f(0, 0, 1), vec2f(.30, .42), .06);
  c += vec3f(1.1, .8, .5) * box(d, normalize(vec3f(-.2, -.95, .7)), vec3f(0, 0, 1), vec2f(.5, .12), .1);
  return c;
}
fn octDec(e: vec2f) -> vec3f { var v = vec3f(e, 1. - abs(e.x) - abs(e.y)); if (v.z < 0.) { v = vec3f((1. - abs(v.yx)) * select(vec2f(-1.), vec2f(1.), v.xy >= vec2f(0.)), v.z); } return normalize(v); }
`;

export const envWGSL = /* wgsl */`
@group(0) @binding(0) var out: texture_storage_2d<rgba16float, write>;
@group(0) @binding(1) var<uniform> P: vec4f;  // roughness, halogen
` + ENV + /* wgsl */`
fn ham(i: u32, n: u32) -> vec2f { return vec2f(f32(i) / f32(n), f32(reverseBits(i)) * 2.3283064365386963e-10); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let s = vec2f(textureDimensions(out)); if (any(vec2f(id.xy) >= s)) { return; }
  let n = octDec((vec2f(id.xy) + .5) / s * 2. - 1.); let r = P.x; var c = vec3f(0.);
  if (r < .01) { c = room(n); } else {
    let a = r * r; let h0 = select(vec3f(0, 0, 1), vec3f(1, 0, 0), abs(n.z) > .9); let t = normalize(cross(h0, n)); let b = cross(n, t); var w = 0.;
    for (var i = 0u; i < 256u; i++) {
      let x = ham(i, 256u); let ph = 6.2831853 * x.x; let ct = sqrt((1. - x.y) / (1. + (a * a - 1.) * x.y)); let st = sqrt(1. - ct * ct);
      let h = t * cos(ph) * st + b * sin(ph) * st + n * ct; let l = 2. * dot(n, h) * h - n; let nl = dot(n, l);
      if (nl > 0.) { c += min(room(l), vec3f(20.)) * nl; w += nl; }
    }
    c /= max(w, .001);
  }
  textureStore(out, id.xy, vec4f(c, 1.));
}
`;

// Ambient occlusion: how much the surroundings shut out the ambient light (the dark where things touch)
export const aoWGSL = FRAME + /* wgsl */`
@group(1) @binding(0) var depth: texture_depth_2d;
@group(1) @binding(1) var nor: texture_2d<f32>;
@group(1) @binding(2) var out: texture_storage_2d<r32float, write>;
fn posAt(p: vec2i) -> vec3f {
  let q = clamp(p, vec2i(0), vec2i(F.size.xy) - 1); let d = textureLoad(depth, q, 0);
  let w = F.depthAB.y / (d - F.depthAB.x); let ndc = (vec2f(q) + .5) / F.size.xy * vec2f(2., -2.) + vec2f(-1., 1.);
  return vec3f((ndc - F.proj.zw - F.depthAB.zw) * w / F.proj.xy, (1. - w) * F.cam.w);
}
fn occ(p: vec3f, n: vec3f, px: vec2f, R: f32, count: i32, rot: f32) -> f32 {
  var s = 0.; let rp = R * F.proj.x * .5 * F.size.x;
  for (var i = 0; i < count; i++) {
    let k = (f32(i) + fract(rot * 7.31)) / f32(count); let a = rot * 6.2831853 + f32(i) * 2.39996;
    let q = posAt(vec2i(px + vec2f(cos(a), sin(a)) * max(rp * k, 1.5)));
    let v = q - p; let vv = dot(v, v); let f = max(0., 1. - vv / (R * R));
    s += f * f * max(0., dot(v, n) - .0015) / (sqrt(vv) + .002);
  }
  return s / f32(count);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let px = vec2i(id.xy); if (any(vec2f(id.xy) >= F.size.xy)) { return; }
  let p = posAt(px); let n = normalize(textureLoad(nor, px, 0).xyz * 2. - 1.); let r = ign(vec2f(px), F.size.z);
  let o = occ(p, n, vec2f(px), .34, 10, r) * 1.7 + occ(p, n, vec2f(px), .07, 6, fract(r + .37)) * 1.2;
  textureStore(out, px, vec4f(clamp(1. - o, 0.04, 1.)));
}
`;

export const sceneWGSL = FRAME + VERTEX + SCENE_VS + /* wgsl */`
@group(1) @binding(0) var smp: sampler;
@group(1) @binding(1) var env: texture_2d<f32>;
@group(1) @binding(2) var coinN: texture_2d_array<f32>;
@group(1) @binding(3) var coinC: texture_2d_array<f32>;
@group(1) @binding(4) var noteC: texture_2d_array<f32>;
@group(1) @binding(5) var felt: texture_2d<f32>;
@group(1) @binding(6) var shadowMap: texture_depth_2d;
@group(1) @binding(7) var cmp: sampler_comparison;
@group(1) @binding(8) var aoTex: texture_2d<f32>;

fn octEnc(v: vec3f) -> vec2f { let p = v.xy / (abs(v.x) + abs(v.y) + abs(v.z)); return select((1. - abs(p.yx)) * select(vec2f(-1.), vec2f(1.), p >= vec2f(0.)), p, v.z >= 0.); }
fn envAt(d: vec3f, rough: f32) -> vec3f { return textureSampleLevel(env, smp, octEnc(d) * .497 + .5, rough * 5.).rgb; }

// Shadow with penumbra: the farther the thing that covers, the softer the edge (PCSS)
fn shadow(w: vec3f, n: vec3f, px: vec2f) -> f32 {
  let q = F.light * vec4f(w + n * .006, 1.); let uv = q.xy * vec2f(.5, -.5) + .5; let z = q.z - .0008;
  if (any(uv < vec2f(0.)) || any(uv > vec2f(1.))) { return 1.; }
  let dim = f32(textureDimensions(shadowMap).x); let rot = ign(px, F.size.z) * 6.2831853;
  let spread = .13 * F.sun.w;       // width of the lamp, in uv per unit of depth
  var sum = 0.; var cnt = 0.;
  for (var i = 0; i < 12; i++) {
    let r = sqrt((f32(i) + .5) / 12.) * .030; let a = rot + f32(i) * 2.39996;
    let d = textureLoad(shadowMap, vec2i(clamp(uv + vec2f(cos(a), sin(a)) * r, vec2f(0.), vec2f(.9999)) * dim), 0);
    if (d < z) { sum += d; cnt += 1.; }
  }
  if (cnt < .5) { return 1.; }
  let rad = clamp((z - sum / cnt) * spread, .0007, .035); var s = 0.;
  for (var i = 0; i < 16; i++) {
    let r = sqrt((f32(i) + .5) / 16.) * rad; let a = rot + 1.3 + f32(i) * 2.39996;
    s += textureSampleCompareLevel(shadowMap, cmp, uv + vec2f(cos(a), sin(a)) * r, z - rad * .15);
  }
  return s / 16.;
}
fn lampShadow(w: vec3f, n: vec3f, px: vec2f) -> f32 {
  let q = F.light * vec4f(w + n * .008, 1.); let uv = q.xy / q.w * vec2f(.5, -.5) + .5; if (any(uv < vec2f(0.)) || any(uv > vec2f(1.))) { return 1.; }
  let A = F.lampAB.x; let B = F.lampAB.y; let me = q.w - .010; let z = A + B / me; let dim = f32(textureDimensions(shadowMap).x); let rot = ign(px, F.size.z) * 6.2831853;
  let k = F.lampAB.w * F.lampAB.z * .5; var sum = 0.; var cnt = 0.;
  for (var i = 0; i < 12; i++) {
    let r = sqrt((f32(i) + .5) / 12.) * k * .5 / me * 1.6; let a = rot + f32(i) * 2.39996;
    let d = textureLoad(shadowMap, vec2i(clamp(uv + vec2f(cos(a), sin(a)) * r, vec2f(0.), vec2f(.9999)) * dim), 0); if (d < z) { sum += B / (d - A); cnt += 1.; }
  }
  if (cnt < .5) { return 1.; }
  let b = sum / cnt; let rad = clamp(k * (me - b) / (b * me), .0006, .03); var s = 0.;
  for (var i = 0; i < 16; i++) { let r = sqrt((f32(i) + .5) / 16.) * rad; let a = rot + 1.3 + f32(i) * 2.39996; s += textureSampleCompareLevel(shadowMap, cmp, uv + vec2f(cos(a), sin(a)) * r, z); }
  return s / 16.;
}
// The bulb's highlight: small and bright, widened by the bulb's size (GGX)
fn glint(n: vec3f, v: vec3f, l: vec3f, rough: f32, f0: vec3f, dist: f32) -> vec3f {
  let h = normalize(v + l); let nh = saturate(dot(n, h)); let nl = saturate(dot(n, l)); let nv = max(.02, dot(n, v)); let a = max(rough * rough, .004); let a1 = min(1., a + F.lampAB.w / (2. * dist));
  let d = nh * nh * (a1 * a1 - 1.) + 1.; let D = a1 * a1 / (PI * d * d); let g = .5 / (nl * sqrt(nv * nv * (1. - a * a) + a * a) + nv * sqrt(nl * nl * (1. - a * a) + a * a) + .0001);
  return (f0 + (1. - f0) * pow(1. - saturate(dot(v, h)), 5.)) * D * g * nl * PI * .20;                       // the opal glass dims it
}
struct Surf { base: vec3f, metal: f32, rough: f32, n: vec3f, spec: f32, sheen: f32, coat: f32, cav: f32, trans: f32 };

@fragment fn fs(i: VOut) -> @location(0) vec4f {
  let v = normalize(vec3f(0., 0., F.cam.w) - i.w); var ng = normalize(i.n); var flipped = false;
  if (dot(ng, v) < 0.) { ng = -ng; flipped = true; }
  let it = inst[i.ii]; let dx = dpdx(i.uv); let dy = dpdy(i.uv); let wx = dpdx(i.w.xy); let wy = dpdy(i.w.xy); let uvw = fwidth(length(i.uv));
  var s = Surf(vec3f(.5), 0., .5, ng, .04, 0., 0., 1., 0.);
  switch (i.mat) {
    case 0u, 1u: {                                         // cloth
      let k = F.proj.x * F.size.x * .5 / F.cam.x; let t = textureSampleGrad(felt, smp, i.w.xy * k, wx * k, wy * k);
      let big = fbm(i.w.xy * 2.3 + 4.); let col = select(vec3f(.0175, .0930, .0420), vec3f(.0092, .0490, .0220), i.mat == 0u);
      s.base = col * (.25 + 1.5 * t.z) * (.80 + .4 * big); s.n = normalize(ng + vec3f((t.xy * 2. - 1.) * .75, 0.));
      s.rough = .95; s.spec = .02; s.sheen = .55;
    }
    case 2u: {                                             // lacquered wood
      let g = i.uv; let warp = fbm(vec2f(g.x * .9, g.y * 5.)) * 2.2; let ring = fbm(vec2f(g.x * 1.1 + warp * .2, g.y * 22. + warp * 3.));
      let pore = smoothstep(.62, .85, vnoise(vec2f(g.x * 14., g.y * 260.))); 
      s.base = mix(vec3f(.060, .020, .008), vec3f(.230, .092, .034), smoothstep(.2, .72, ring)) * (1. - .55 * pore);
      s.rough = .42; s.coat = 1.; s.n = normalize(ng + .012 * vec3f(vnoise(i.w.xy * 9.) - .5, vnoise(i.w.yx * 9. + 7.) - .5, 0.));
    }
    case 3u: { s.base = vec3f(.80, .58, .26); s.metal = 1.; s.rough = .26 + .15 * fbm(i.w.xy * 20.); }   // brass inlay
    case 4u: {                                             // porcelain
      let r = length(i.uv); let aa = uvw; var c = vec3f(.80, .785, .75);
      let l1 = smoothstep(.011 + aa, .011 - aa, abs(r - .905)); let l2 = smoothstep(.004 + aa, .004 - aa, abs(r - .94));
      let ink = max(l1, l2) * (.95 + .05 * vnoise(i.uv * 40.)); c = mix(c, vec3f(.018, .055, .22), ink);
      s.base = c; s.rough = .09; s.spec = select(.045, .012, F.lamp.w > .5); s.trans = .12;
      s.n = normalize(ng + .010 * vec3f(vnoise(i.w.xy * 5.) - .5, vnoise(i.w.yx * 5. + 3.) - .5, 0.));
    }
    case 5u: {                                             // face of a coin
      let front = i.ln > 0.; let sx = select(-1., 1., front); let layer = i32(select(it.data.z, it.data.y, front));
      let tc = vec2f(i.uv.x * sx, -i.uv.y) * .49 + .5; let gx = vec2f(dx.x * sx, -dx.y) * .49; let gy = vec2f(dy.x * sx, -dy.y) * .49;
      let t = textureSampleGrad(coinN, smp, tc, layer, gx, gy); let c = textureSampleGrad(coinC, smp, tc, layer, gx, gy).rgb;
      let m = t.xy * 2. - 1.; let T = normalize(it.model[0].xyz) * sx; let B = normalize(it.model[1].xyz);
      s.n = normalize(ng * sqrt(max(.05, 1. - dot(m, m))) + T * m.x + B * m.y); s.base = c * mix(.42, 1., t.z); s.metal = 1.; s.rough = t.w; s.cav = mix(.6, 1., t.z);
    }
    case 6u: {                                             // milled edge
      let a = i.uv.x * it.extra.y; let e = abs(fract(a) - .5); s.base = textureSampleLevel(coinC, smp, vec2f(.5, .985), i32(it.data.y), 0.).rgb * (.55 + .7 * e);
      s.metal = 1.; s.rough = .34;
    }
    default: {                                             // paper
      let layer = i32(select(it.data.y, it.data.z, flipped)); var tc = vec2f(i.uv.x, 1. - i.uv.y); var gx = vec2f(dx.x, -dx.y); var gy = vec2f(dy.x, -dy.y);
      if (flipped) { tc.x = 1. - tc.x; gx.x = -gx.x; gy.x = -gy.x; }
      s.base = textureSampleGrad(noteC, smp, tc, layer, gx, gy).rgb * (.93 + .1 * fbm(i.uv * vec2f(60., 30.)));
      s.rough = .72; s.trans = .22; s.n = normalize(ng + .10 * vec3f(fbm(i.uv * vec2f(26., 13.)) - .47, fbm(i.uv.yx * vec2f(13., 26.) + 9.) - .47, 0.));
    }
  }
  let px = vec2i(i.clip.xy); var ao = 0.; for (var k = 0; k < 9; k++) { ao += textureLoad(aoTex, clamp(px + vec2i(k % 3 - 1, k / 3 - 1), vec2i(0), vec2i(F.size.xy) - 1), 0).r; } ao /= 9.;
  let hal = F.lamp.w > .5; let toL = F.lamp.xyz - i.w; let dist = length(toL);
  let L = select(F.sun.xyz, toL / dist, hal); var sh = 0.; if (hal) { sh = lampShadow(i.w, ng, i.clip.xy); } else { sh = shadow(i.w, ng, i.clip.xy); } let nl = max(0., dot(s.n, L)); let nv = max(.02, dot(s.n, v));
  // The shade: a cone with a soft edge, whose light falls with the square of the distance; around it an even
  // light from the room, so the cloth under the keys stays green
  let pool = mix(.34, F.lamp.z * F.lamp.z / (dist * dist), smoothstep(.76, .925, L.z));
  // The colours of a 4000 K and a 3000 K light, as an eye half used to them sees them
  let key = select(vec3f(2.92, 2.41, 1.98), vec3f(2.47, 1.81, 1.15) * pool, hal);
  let diff = s.base * (1. - s.metal);
  // Diffuse: the lamp (with its shadow) + the room (with occlusion, tinted by the material: light bounces)
  let aoc = max(vec3f(ao), ((ao * (2.0404 * s.base - .3324) - 4.7951 * s.base + .6417) * ao + 2.7552 * s.base + .6903) * ao);
  var amb = mix(vec3f(.07, .09, .06), vec3f(.27, .28, .30), s.n.z * .5 + .5) + vec3f(.07, .11, .17) * max(0., s.n.x) ;
  amb = select(amb, (vec3f(.030, .021, .012) + vec3f(.10, .088, .038) * pool) * (s.n.z * .25 + .75) + vec3f(.10, .075, .03) * pool * max(0., -s.n.z + .3), hal);   // light bouncing off the cloth
  let wrap = mix(nl, saturate((dot(s.n, L) + .5) / 1.5), s.trans);
  var c = diff * (key * wrap * sh + amb * aoc);
  // Reflections: the room blurred by the roughness; the lamp goes away in the shadow
  let f0 = mix(vec3f(s.spec), s.base, s.metal); let R = reflect(-v, s.n); let rs = 1. - s.rough;
  let fr = f0 + (max(vec3f(rs), f0) - f0) * pow(1. - nv, 5.);
  let ab = vec2f(-1.04, 1.04) * (min((1. - s.rough) * (1. - s.rough), exp2(-9.28 * nv)) * (1. - s.rough) + s.rough * -.0275 + .0425) + vec2f(s.rough * -.572 + 1.04 - .0, s.rough * .022 - .04);
  let hid = select(mix(1., sh, smoothstep(.45, .93, dot(R, L))), 1., hal);
  let sao = saturate(pow(nv + ao, exp2(-16. * s.rough - 1.)) - 1. + ao) ;
  c += envAt(R, s.rough) * (fr * max(ab.x, 0.) + max(ab.y, 0.)) * hid * mix(sao, 1., .15) * s.cav;
  if (hal) { c += min(glint(s.n, v, L, s.rough, f0, dist) * key * sh * s.cav, vec3f(40.)); }
  c += s.sheen * diff * pow(1. - nv, 2.5) * 3. * (sh * .7 + .3) * select(1., pool * .8, hal);
  if (s.coat > 0.) { let fc = .045 + .955 * pow(1. - max(0., dot(ng, v)), 5.); let Rc = reflect(-v, s.n);
    c = c * (1. - fc) + envAt(Rc, .10) * fc * select(mix(1., sh, smoothstep(.7, .95, dot(Rc, L))), 1., hal) * mix(ao, 1., .3); if (hal) { c += min(glint(s.n, v, L, .10, vec3f(.045), dist) * key * sh, vec3f(40.)); } }
  return vec4f(min(c, vec3f(60.)), 1.);
}
`;

// TAA: each frame is shifted by a fraction of a pixel and added to the ones before it.
// When nothing moves it becomes a true average: the picture cleans itself up, then the loop stops.
export const taaWGSL = FRAME + /* wgsl */`
@group(1) @binding(0) var cur: texture_2d<f32>;
@group(1) @binding(1) var hist: texture_2d<f32>;
@group(1) @binding(2) var vel: texture_2d<f32>;
@group(1) @binding(3) var out: texture_storage_2d<rgba16float, write>;
@group(1) @binding(4) var smp: sampler;
@group(1) @binding(5) var depth: texture_depth_2d;
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(.2126, .7152, .0722)); }
fn tm(c: vec3f) -> vec3f { return c / (1. + lum(c)); }
fn un(c: vec3f) -> vec3f { return c / max(1. - lum(c), .004); }
fn toY(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(.25, .5, .25)), dot(c, vec3f(.5, 0., -.5)), dot(c, vec3f(-.25, .5, -.25))); }
fn toC(y: vec3f) -> vec3f { return vec3f(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let px = vec2i(id.xy); if (any(vec2f(id.xy) >= F.size.xy)) { return; }
  let hi = vec2i(F.size.xy) - 1; let c = tm(textureLoad(cur, px, 0).rgb); let still = F.size.w;
  if (still > 0.) { let h = tm(textureLoad(hist, px, 0).rgb); textureStore(out, px, vec4f(un(mix(h, c, 1. / (still + 1.))), 1.)); return; }
  var m1 = vec3f(0.); var m2 = vec3f(0.); var best = 1.; var bp = px;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let q = clamp(px + vec2i(x, y), vec2i(0), hi); let s = toY(tm(textureLoad(cur, q, 0).rgb)); m1 += s; m2 += s * s;
    let d = textureLoad(depth, q, 0); if (d < best) { best = d; bp = q; }
  } }
  m1 /= 9.; let sd = sqrt(max(vec3f(0.), m2 / 9. - m1 * m1)) * 1.25;
  let uv = (vec2f(px) + .5) / F.size.xy - textureLoad(vel, bp, 0).xy;
  if (F.size.z < 1. || any(uv < vec2f(0.)) || any(uv > vec2f(1.))) { textureStore(out, px, vec4f(un(c), 1.)); return; }
  let h = toY(tm(textureSampleLevel(hist, smp, uv, 0.).rgb)); let e = (h - m1) / max(sd, vec3f(.0005)); let k = max(1., max(abs(e.x), max(abs(e.y), abs(e.z))));
  textureStore(out, px, vec4f(un(mix(toC(m1 + (h - m1) / k), c, .1)), 1.));
}
`;

export const bloomWGSL = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var add: texture_2d<f32>;
@group(0) @binding(2) var out: texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var smp: sampler;
@compute @workgroup_size(8, 8) fn down(@builtin(global_invocation_id) id: vec3u) {
  let s = vec2f(textureDimensions(out)); let uv = (vec2f(id.xy) + .5) / s; let t = 1. / vec2f(textureDimensions(src)); var c = vec3f(0.); var w = 0.;
  for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1) * 2. - 1., f32(i >> 1) * 2. - 1.); let q = textureSampleLevel(src, smp, uv + o * t, 0.).rgb; let k = 1. / (1. + max(q.r, max(q.g, q.b))); c += q * k; w += k; }
  textureStore(out, id.xy, vec4f(c / w, 1.));
}
@compute @workgroup_size(8, 8) fn up(@builtin(global_invocation_id) id: vec3u) {
  let s = vec2f(textureDimensions(out)); let uv = (vec2f(id.xy) + .5) / s; let t = 1. / vec2f(textureDimensions(src)); var c = vec3f(0.);
  for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1) * 2. - 1., f32(i >> 1) * 2. - 1.); c += textureSampleLevel(src, smp, uv + o * t * .75, 0.).rgb * .25; }
  textureStore(out, id.xy, vec4f(mix(textureSampleLevel(add, smp, uv, 0.).rgb, c, .6), 1.));
}
`;

export const screenWGSL = /* wgsl */`
@group(0) @binding(0) var hdr: texture_2d<f32>;
@group(0) @binding(1) var bloom: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
@group(0) @binding(3) var<uniform> G: vec4f;   // bloom, vignette, exposure
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1., 0., 1.); }
// Film curve (ACES, Stephen Hill's fit)
fn film(c0: vec3f) -> vec3f {
  var c = mat3x3f(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c0;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
  return saturate(mat3x3f(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c);
}
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let s = vec2f(textureDimensions(hdr)); let q = vec2i(p.xy); let hi = vec2i(s) - 1; let c0 = textureLoad(hdr, q, 0).rgb; var b = vec3f(0.);
  b += textureLoad(hdr, clamp(q + vec2i(1, 0), vec2i(0), hi), 0).rgb; b += textureLoad(hdr, clamp(q - vec2i(1, 0), vec2i(0), hi), 0).rgb;
  b += textureLoad(hdr, clamp(q + vec2i(0, 1), vec2i(0), hi), 0).rgb; b += textureLoad(hdr, clamp(q - vec2i(0, 1), vec2i(0), hi), 0).rgb; b *= .25;
  var c = max(c0 + clamp((c0 - b) * .28, -c0 * .25, c0 * .25), vec3f(0.));           // a little sharpness, which the TAA takes away
  c = mix(c, textureSampleLevel(bloom, smp, p.xy / s, 0.).rgb, G.x);
  let u = p.xy / s - .5; c *= 1. - G.y * smoothstep(.25, .85, length(u * vec2f(.95, 1.)));
  c = film(c * G.z); c = select(1.055 * pow(c, vec3f(1. / 2.4)) - .055, c * 12.92, c < vec3f(.0031308));
  let n = fract(52.9829189 * fract(dot(p.xy, vec2f(.06711056, .00583715)))) - .5;
  return vec4f(c + n / 255., 1.);
}
`;
