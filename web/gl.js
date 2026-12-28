// WebGL2 renderer: sections, sky, entities, selection.
const FRAME = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform mat4 u_vp; uniform float u_dark, u_fog, u_time; uniform vec3 u_sky;
float bright(float sky, float blk) { return 0.24 + 0.76 * pow(0.87, 15.0 - max(sky - u_dark, blk)); }`

const SECTION_VS = `${FRAME}
layout(location=0) in uvec2 a; uniform vec3 u_origin; uniform bool u_water;
out vec3 v_uv; out float v_light; out float v_dist; flat out uint v_tex;
void main() {
  vec3 p = vec3(a.x & 511u, (a.x >> 9) & 511u, (a.x >> 18) & 511u) / 16.0;
  uint n = (a.x >> 27) & 7u; float ao = float(a.x >> 30);
  v_uv.xy = n < 2u ? vec2(n == 0u ? p.z : -p.z, p.y) : n < 4u ? p.xz : vec2(n == 4u ? -p.x : p.x, p.y);
  float shade = n < 2u ? 0.62 : n == 2u ? 0.5 : n == 3u ? 1.0 : n < 6u ? 0.8 : 0.95;
  v_light = bright(float((a.y >> 8) & 63u) / 4.0, float((a.y >> 14) & 63u) / 4.0) * shade * (0.46 + 0.18 * ao);
  v_tex = a.y & 255u;
  if (u_water) v_uv.xy += vec2(0.0, u_time * 0.12);
  vec3 w = p + u_origin; v_dist = length(w.xz); gl_Position = u_vp * vec4(w, 1.0);
}`
const SECTION_FS = `${FRAME}
in vec3 v_uv; in float v_light; in float v_dist; flat in uint v_tex; uniform sampler2DArray u_tiles; uniform bool u_cut;
out vec4 o;
void main() {
  vec4 c = texture(u_tiles, vec3(v_uv.xy, float(v_tex)));
  if (u_cut && c.a < 0.4) discard;
  o = vec4(mix(c.rgb * v_light, u_sky, smoothstep(u_fog * 0.72, u_fog, v_dist)), c.a);
}`

// instance: pivot3 yaw | offset3 pitch | half3 tile | front sky blk tint
const BOX_VS = `${FRAME}
layout(location=0) in vec3 a_p; layout(location=1) in vec4 i0; layout(location=2) in vec4 i1; layout(location=3) in vec4 i2; layout(location=4) in vec4 i3;
uniform vec3 u_eye; out vec2 v_uv; flat out float v_tile; out float v_light; out float v_tint; out float v_dist;
void main() {
  int face = gl_VertexID / 6; vec3 p = a_p * i2.xyz + i1.xyz;
  float cp = cos(i1.w), sp = sin(i1.w); p = vec3(p.x, p.y * cp - p.z * sp, p.y * sp + p.z * cp);
  float cy = cos(i0.w), sy = sin(i0.w); p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  vec3 h = a_p * 0.5 + 0.5;
  v_uv = face < 2 ? h.zy : face < 4 ? h.xz : vec2(face == 4 ? 1.0 - h.x : h.x, h.y);
  v_tile = face == 4 ? i3.x : i2.w;
  float shade = face < 2 ? 0.7 : face == 2 ? 0.55 : face == 3 ? 1.0 : 0.85;
  v_light = bright(i3.y, i3.z) * shade; v_tint = i3.w;
  vec3 w = p + i0.xyz - u_eye; v_dist = length(w.xz); gl_Position = u_vp * vec4(w, 1.0);
}`
const BOX_FS = `${FRAME}
in vec2 v_uv; flat in float v_tile; in float v_light; in float v_tint; in float v_dist; uniform sampler2DArray u_tiles; out vec4 o;
void main() {
  vec4 c = textureLod(u_tiles, vec3(clamp(v_uv, 0.01, 0.99), v_tile), 0.0); if (c.a < 0.4) discard;
  vec3 k = mix(c.rgb, vec3(1.0, 0.15, 0.1), v_tint * 0.5) * v_light;
  o = vec4(mix(k, u_sky, smoothstep(u_fog * 0.72, u_fog, v_dist)), 1.0);
}`

const SKY_VS = `#version 300 es
out vec2 v; void main() { v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; gl_Position = vec4(v, 1.0, 1.0); }`
const SKY_FS = `${FRAME}
in vec2 v; uniform mat3 u_cam; uniform vec2 u_tan; uniform vec3 u_sun; uniform vec3 u_zenith; out vec4 o;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 d = normalize(u_cam * vec3(v * u_tan, -1.0));
  vec3 c = mix(u_sky, u_zenith, smoothstep(0.0, 0.55, d.y));
  float glow = pow(max(dot(normalize(vec3(d.x, d.y * 0.6, d.z)), u_sun), 0.0), 6.0) * smoothstep(0.35, 0.0, abs(u_sun.y));
  c = mix(c, vec3(0.95, 0.45, 0.2), glow * 0.7);
  vec3 a = cross(u_sun, vec3(0.0, 0.0, 1.0)); vec2 q = vec2(dot(d, a), d.z);
  if (dot(d, u_sun) > 0.0 && max(abs(q.x), abs(q.y)) < 0.075) c = vec3(1.0, 0.96, 0.75);
  if (dot(d, u_sun) < 0.0 && max(abs(q.x), abs(q.y)) < 0.05) c = vec3(0.85, 0.88, 0.95);
  vec3 s = floor(d * 160.0); if (d.y > 0.0 && hash(s) > 0.9985) c += u_dark / 11.0 * 0.7;
  o = vec4(c, 1.0);
}`
const LINE_VS = `${FRAME}
layout(location=0) in vec3 a_p; uniform vec3 u_origin; uniform float u_tall; void main() { gl_Position = u_vp * vec4(u_origin + a_p * vec3(1.0, u_tall, 1.0), 1.0); }`
const LINE_FS = `${FRAME}
out vec4 o; void main() { o = vec4(0.0, 0.0, 0.0, 0.55); }`

export function createRenderer(canvas, tiles, tileCount) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  if (!gl) throw Error('WebGL2 is not available')
  const program = (vs, fs) => {
    const p = gl.createProgram()
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h)
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h))
      gl.attachShader(p, h)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    const u = {}
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n) }
    return { p, u }
  }
  const section = program(SECTION_VS, SECTION_FS), box = program(BOX_VS, BOX_FS), sky = program(SKY_VS, SKY_FS), line = program(LINE_VS, LINE_FS)

  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, 16, 16, tileCount)
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 16, 16, tileCount, gl.RGBA, gl.UNSIGNED_BYTE, tiles)
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST)

  // one quad index buffer for every section, grown on demand
  const ibo = gl.createBuffer(); let indexed = 0
  const ensureQuads = (n) => {
    if (n <= indexed) return
    indexed = Math.max(n, indexed * 2, 8192)
    const ix = new Uint32Array(indexed * 6)
    for (let q = 0; q < indexed; q++) ix.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6)
    gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW)
  }

  const faces = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]], cube = []
  for (const [x, y, z] of faces) {
    const s = x + y + z, a = x ? [0, 1, 0] : [1, 0, 0], b = z ? [0, 1, 0] : [0, 0, 1]
    const flip = (x || -y || z) * s * (x ? s : y ? s : s) > 0
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + a[0] * i + b[0] * j, y + a[1] * i + b[1] * j, z + a[2] * i + b[2] * j])
    for (const k of flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) cube.push(...c[k])
  }
  const boxVao = gl.createVertexArray(), boxBuf = gl.createBuffer(), instBuf = gl.createBuffer()
  gl.bindVertexArray(boxVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, boxBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf)
  for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i + 1, 1) }

  const lineVao = gl.createVertexArray(), lineBuf = gl.createBuffer(), L = -0.002, H = 1.002, seg = []
  for (const a of [0, 1, 2]) for (const u of [L, H]) for (const v of [L, H]) for (const w of [L, H]) { const p = [0, 0, 0]; p[a] = w; p[(a + 1) % 3] = u; p[(a + 2) % 3] = v; seg.push(...p) }
  gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seg), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
  const skyVao = gl.createVertexArray()

  const sections = new Map(), stats = { draws: 0, quads: 0 }
  let seenFrom = [0, 0, 0], camera = new Float32Array(16)

  function setSection(key, cx, sy, cz, m) {
    let s = sections.get(key)
    const total = m ? m.opaque + m.cutout + m.fluid : 0
    if (!total) { if (s) { gl.deleteVertexArray(s.vao); gl.deleteBuffer(s.vbo); sections.delete(key) } return }
    ensureQuads(total)
    if (!s) {
      s = { cx, sy, cz, vao: gl.createVertexArray(), vbo: gl.createBuffer() }
      gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.vbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
      gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 8, 0)
      sections.set(key, s)
    }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, s.vbo)
    if (m.parts) {
      // straight from linear memory
      gl.bufferData(gl.ARRAY_BUFFER, total * 32, gl.STATIC_DRAW)
      let at = 0
      for (const p of m.parts) { if (p.length) gl.bufferSubData(gl.ARRAY_BUFFER, at, p); at += p.length }
    } else gl.bufferData(gl.ARRAY_BUFFER, m.quads, gl.STATIC_DRAW)
    s.opaque = m.opaque; s.cutout = m.cutout; s.fluid = m.fluid
  }

  function resize(scale) {
    const w = Math.max(1, Math.round(canvas.clientWidth * scale)), h = Math.max(1, Math.round(canvas.clientHeight * scale))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  }

  // view: { eye, yaw, pitch, fov, far, dark, sun, sky, zenith, time, target, boxes, boxCount }
  function draw(v) {
    const aspect = canvas.width / canvas.height, ty = Math.tan(v.fov / 2), tx = ty * aspect, near = 0.05, far = v.far * 2 + 64
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch)
    const r = [cy, 0, -sy], f = [-sy * cp, sp, -cy * cp], u = [sy * sp, cp, cy * sp]
    const a = (far + near) / (near - far), b = 2 * far * near / (near - far)
    const vp = new Float32Array([r[0] / tx, u[0] / ty, -a * f[0], f[0], r[1] / tx, u[1] / ty, -a * f[1], f[1], r[2] / tx, u[2] / ty, -a * f[2], f[2], 0, 0, b, 0])
    seenFrom = v.eye; camera = vp
    const common = (p) => {
      gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.u_vp, false, vp)
      gl.uniform1f(p.u.u_dark, v.dark); gl.uniform1f(p.u.u_fog, v.far); gl.uniform1f(p.u.u_time, v.time); gl.uniform3fv(p.u.u_sky, v.sky)
    }
    stats.draws = 0; stats.quads = 0
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST)
    common(sky); gl.uniformMatrix3fv(sky.u.u_cam, false, [...r, ...u, -f[0], -f[1], -f[2]]); gl.uniform2f(sky.u.u_tan, tx, ty)
    gl.uniform3fv(sky.u.u_sun, v.sun); gl.uniform3fv(sky.u.u_zenith, v.zenith)
    gl.bindVertexArray(skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE)

    // frustum planes through the eye, against each section's bounding sphere
    const kx = Math.hypot(1, tx), ky = Math.hypot(1, ty), R = 13.86, seen = []
    for (const s of sections.values()) {
      const x = s.cx * 16 - v.eye[0], y = s.sy * 16 - v.eye[1], z = s.cz * 16 - v.eye[2]
      const px = x + 8, py = y + 8, pz = z + 8
      const d = px * f[0] + py * f[1] + pz * f[2]
      if (d < -R || Math.hypot(px, pz) > v.far + 24) continue
      const h = Math.abs(px * r[0] + py * r[1] + pz * r[2]), k = Math.abs(px * u[0] + py * u[1] + pz * u[2])
      if ((h - d * tx) / kx > R || (k - d * ty) / ky > R) continue
      seen.push({ s, x, y, z, d: px * px + py * py + pz * pz })
    }
    seen.sort((p, q) => p.d - q.d)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
    const pass = (list, count, first) => {
      for (const e of list) {
        const n = count(e.s); if (!n) continue
        gl.uniform3f(section.u.u_origin, e.x, e.y, e.z); gl.bindVertexArray(e.s.vao)
        gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, first(e.s) * 24); stats.draws++; stats.quads += n
      }
    }
    common(section); gl.uniform1i(section.u.u_cut, 0); gl.uniform1i(section.u.u_water, 0)
    pass(seen, s => s.opaque, () => 0)
    gl.disable(gl.CULL_FACE); gl.uniform1i(section.u.u_cut, 1)
    pass(seen, s => s.cutout, s => s.opaque)

    if (v.boxCount) {
      gl.enable(gl.CULL_FACE); common(box); gl.uniform3fv(box.u.u_eye, v.eye); gl.bindVertexArray(boxVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferData(gl.ARRAY_BUFFER, v.boxes, gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, v.boxCount); stats.draws++
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    if (v.target) {
      common(line); gl.uniform1f(line.u.u_tall, v.target[3] > 1 ? 0.5 : 1); gl.uniform3f(line.u.u_origin, v.target[0] - v.eye[0], v.target[1] - v.eye[1] + (v.target[3] === 3 ? 0.5 : 0), v.target[2] - v.eye[2])
      gl.bindVertexArray(lineVao); gl.drawArrays(gl.LINES, 0, 24)
    }
    gl.disable(gl.CULL_FACE); common(section); gl.uniform1i(section.u.u_cut, 0); gl.uniform1i(section.u.u_water, 1)
    pass(seen.reverse(), s => s.fluid, s => s.opaque + s.cutout)
    gl.bindVertexArray(null)
  }
  // Where a point was last drawn: fractions of the width and height, and the distance. Null behind the eye.
  function project(x, y, z) {
    const m = camera, a = x - seenFrom[0], b = y - seenFrom[1], c = z - seenFrom[2], w = m[3] * a + m[7] * b + m[11] * c
    return w < 0.1 ? null : [0.5 + (m[0] * a + m[4] * b + m[8] * c) / w / 2, 0.5 - (m[1] * a + m[5] * b + m[9] * c) / w / 2, w]
  }
  return { gl, sections, project, stats, setSection, resize, draw }
}
