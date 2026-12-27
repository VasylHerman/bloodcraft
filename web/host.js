const { instance: { exports: e } } = await WebAssembly.instantiateStreaming(fetch('game.wasm'), {})
e.__wasm_call_ctors()
const canvas = document.getElementById('gl')
canvas.width = innerWidth; canvas.height = innerHeight
const gl = canvas.getContext('webgl2')
gl.clearColor(0.5, 0.7, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT)
// wasm-filled buffer, uploaded straight from linear memory
const n = 128, p = e.blood_alloc(n * n * 4, 16) >>> 0
e.bc_fill(p, n * n, n, n)
const tex = gl.createTexture(), fb = gl.createFramebuffer()
gl.bindTexture(gl.TEXTURE_2D, tex)
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(e.memory.buffer, p, n * n * 4))
gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb)
gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
gl.blitFramebuffer(0, 0, n, n, 16, 16, 16 + n, 16 + n, gl.COLOR_BUFFER_BIT, gl.NEAREST)
document.body.dataset.ready = '1'
