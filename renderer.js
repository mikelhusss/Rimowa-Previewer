// Minimal WebGL2 renderer: physically inspired metal/plastic shading,
// procedural grooves, a soft contact-shadow floor and colour-ID picking.
(function () {
  const VS = `#version 300 es
  in vec3 aPos; in vec3 aNor;
  uniform mat4 uModel; uniform mat4 uViewProj;
  out vec3 vW; out vec3 vN; out vec3 vO; out vec3 vON;
  void main(){
    vec4 w = uModel * vec4(aPos, 1.0);
    vW = w.xyz; vN = mat3(uModel) * aNor; vO = aPos; vON = aNor;
    gl_Position = uViewProj * w;
  }`;

  const FS = `#version 300 es
  precision highp float;
  in vec3 vW; in vec3 vN; in vec3 vO; in vec3 vON;
  uniform mat4 uModel;
  uniform vec3 uCam;
  uniform vec3 uColor; uniform float uMetal; uniform float uRough;
  uniform vec3 uEmis;
  uniform vec4 uRibs;      // x on, y spacing, z strength, w face axis (0 = z faces, 1 = y faces)
  uniform vec4 uRibBox;    // half extents of the grooved area (u, v) + fade
  uniform float uSeam;     // object-space z of the lid seam (>900 = none)
  uniform float uHi;       // highlight amount
  uniform float uAlpha;
  uniform float uTime;
  out vec4 o;
  const float PI = 3.14159265;

  vec3 sky(vec3 d, float rough){
    float t = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 c = mix(vec3(0.10, 0.095, 0.09), vec3(0.92, 0.90, 0.87), smoothstep(0.15, 0.95, t));
    float p = mix(160.0, 5.0, rough);
    float amp = mix(1.0, 0.18, rough);
    c += amp * vec3(4.0, 3.9, 3.7) * pow(max(dot(d, normalize(vec3(0.45, 0.75, 0.5))), 0.0), p);
    c += amp * vec3(2.2, 2.25, 2.4) * pow(max(dot(d, normalize(vec3(-0.75, 0.35, 0.45))), 0.0), p * 0.6);
    c += amp * vec3(1.7, 1.0, 0.7) * pow(max(dot(d, normalize(vec3(0.1, 0.25, -1.0))), 0.0), p * 0.5);
    // a long strip light, gives the grooves their streaks
    float strip = exp(-pow(d.x * 6.0 - 1.5, 2.0)) * smoothstep(0.2, 0.7, d.y);
    c += amp * 1.6 * strip * vec3(1.0);
    return c;
  }
  vec3 skyDiffuse(vec3 n){
    float t = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
    return mix(vec3(0.16, 0.15, 0.14), vec3(0.95, 0.93, 0.90), t);
  }

  void main(){
    vec3 nObj = normalize(vON);
    vec3 base = uColor;
    float rough = uRough;
    float metal = uMetal;

    // Grooves: perturb the normal with a periodic profile.
    if (uRibs.x > 0.5) {
      float faceMask; float u; float v;
      if (uRibs.w < 0.5) { faceMask = smoothstep(0.75, 0.95, abs(nObj.z)); u = vO.x; v = vO.y; }
      else { faceMask = smoothstep(0.75, 0.95, abs(nObj.y)); u = vO.x; v = vO.z; }
      float fade = (1.0 - smoothstep(uRibBox.x - uRibBox.z, uRibBox.x, abs(u))) *
                   (1.0 - smoothstep(uRibBox.y - uRibBox.z, uRibBox.y, abs(v)));
      float ph = u / uRibs.y * 2.0 * PI;
      // sharpened profile: broad flats, narrow grooves
      float s = sin(ph);
      float slope = sign(s) * pow(abs(s), 3.0);
      nObj.x += slope * uRibs.z * faceMask * fade;
      // darken the bottom of each groove slightly
      base *= 1.0 - 0.18 * faceMask * fade * smoothstep(0.6, 1.0, cos(ph));
      nObj = normalize(nObj);
    }
    // Lid seam: a dark rubber line round the case.
    if (uSeam < 900.0) {
      float sideMask = 1.0 - smoothstep(0.6, 0.9, abs(nObj.z));
      float line = 1.0 - smoothstep(0.22, 0.34, abs(vO.z - uSeam));
      float k = line * sideMask;
      base = mix(base, vec3(0.018, 0.018, 0.02), k);
      rough = mix(rough, 0.7, k);
      metal = mix(metal, 0.0, k);
    }

    vec3 N = normalize(mat3(uModel) * nObj);
    vec3 V = normalize(uCam - vW);
    if (dot(N, V) < 0.0) N = -N;
    rough = clamp(rough, 0.05, 1.0);
    float NV = max(dot(N, V), 0.001);
    vec3 F0 = mix(vec3(0.04), base, metal);
    vec3 diffC = base * (1.0 - metal);

    vec3 col = vec3(0.0);
    vec3 Ls[3]; vec3 Cs[3];
    Ls[0] = normalize(vec3(0.5, 0.9, 0.7));  Cs[0] = vec3(2.7, 2.6, 2.5);
    Ls[1] = normalize(vec3(-0.8, 0.45, 0.35)); Cs[1] = vec3(0.9, 0.95, 1.05);
    Ls[2] = normalize(vec3(0.1, 0.35, -1.0)); Cs[2] = vec3(0.9, 0.75, 0.6);
    float a = rough * rough; float a2 = a * a;
    float kk = (rough + 1.0) * (rough + 1.0) / 8.0;
    for (int i = 0; i < 3; i++) {
      vec3 L = Ls[i];
      vec3 H = normalize(L + V);
      float NL = max(dot(N, L), 0.0);
      float NH = max(dot(N, H), 0.0);
      float dd = NH * NH * (a2 - 1.0) + 1.0;
      float D = a2 / (PI * dd * dd);
      float G = (NL / (NL * (1.0 - kk) + kk)) * (NV / (NV * (1.0 - kk) + kk));
      vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
      vec3 spec = D * G * F / max(4.0 * NL * NV, 0.001);
      col += ((1.0 - F) * diffC / PI + spec) * Cs[i] * NL;
    }
    vec3 R = reflect(-V, N);
    vec3 Fr = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NV, 5.0);
    col += diffC * skyDiffuse(N) * 0.45;
    col += Fr * sky(R, rough) * mix(0.55, 1.0, metal);
    col += uEmis;
    // selection glow
    float rim = pow(1.0 - NV, 2.0);
    col += vec3(0.95, 0.28, 0.10) * uHi * (0.18 + 0.9 * rim);

    // ACES-ish tone map + gamma
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    o = vec4(col * uAlpha, uAlpha);
  }`;

  const PICK_FS = `#version 300 es
  precision highp float;
  uniform vec3 uId;
  out vec4 o;
  void main(){ o = vec4(uId, 1.0); }`;

  const GROUND_VS = `#version 300 es
  in vec3 aPos;
  uniform mat4 uViewProj;
  out vec2 vXZ;
  void main(){ vXZ = aPos.xz; gl_Position = uViewProj * vec4(aPos, 1.0); }`;

  const GROUND_FS = `#version 300 es
  precision highp float;
  in vec2 vXZ;
  uniform vec4 uBlob[4];   // centre x, z, half x, half z
  uniform vec4 uBlobK[4];  // strength, corner radius, -, -
  out vec4 o;
  float sdRoundRect(vec2 p, vec2 b, float r){
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  void main(){
    float sh = 0.0;
    for (int i = 0; i < 4; i++) {
      float k = uBlobK[i].x;
      if (k <= 0.0) continue;
      float d = sdRoundRect(vXZ - uBlob[i].xy, uBlob[i].zw, uBlobK[i].y);
      float soft = 1.0 - smoothstep(-4.0, 22.0, d);
      float contact = 1.0 - smoothstep(-2.0, 3.0, d);
      sh += k * (0.22 * soft + 0.30 * contact);
    }
    sh = clamp(sh, 0.0, 0.6);
    o = vec4(vec3(0.07, 0.065, 0.06) * sh, sh);
  }`;

  function compile(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.bindAttribLocation(p, 1, 'aNor');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }

  class Renderer {
    constructor(canvas) {
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
      if (!gl) throw new Error('WebGL2 is not available in this browser.');
      this.gl = gl;
      this.canvas = canvas;
      this.main = compile(gl, VS, FS);
      this.pick = compile(gl, VS, PICK_FS);
      this.ground = compile(gl, GROUND_VS, GROUND_FS);
      this.groundMesh = this.mesh(window.PC.Geo.plane(600));
      this.pickFb = null;
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    mesh(g) {
      const gl = this.gl;
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const mk = (data, loc) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      };
      mk(g.positions, 0);
      mk(g.normals, 1);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.indices, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: g.indices.length };
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      return [w, h];
    }

    // items: [{mesh, model, mat:{color,metal,rough,emis,ribs,ribBox,seam,alpha}, hi}]
    draw(items, viewProj, cam, blobs, time) {
      const gl = this.gl;
      const [w, h] = this.resize();
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // floor shadow first, no depth write
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      const G = this.ground;
      gl.useProgram(G.p);
      gl.uniformMatrix4fv(G.u.uViewProj, false, viewProj);
      const bl = new Float32Array(16), bk = new Float32Array(16);
      blobs.slice(0, 4).forEach((b, i) => {
        bl.set([b.x, b.z, b.hx, b.hz], i * 4);
        bk.set([b.k, b.r || 2, 0, 0], i * 4);
      });
      gl.uniform4fv(G.u.uBlob, bl);
      gl.uniform4fv(G.u.uBlobK, bk);
      gl.bindVertexArray(this.groundMesh.vao);
      gl.drawElements(gl.TRIANGLES, this.groundMesh.count, gl.UNSIGNED_INT, 0);
      gl.depthMask(true);

      const P = this.main;
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uViewProj, false, viewProj);
      gl.uniform3fv(P.u.uCam, cam);
      gl.uniform1f(P.u.uTime, time);
      const opaque = items.filter((it) => (it.mat.alpha ?? 1) >= 0.999);
      const trans = items.filter((it) => {
        const a = it.mat.alpha ?? 1;
        return a < 0.999 && a > 0.003;
      });
      gl.disable(gl.BLEND);
      for (const it of opaque) this._drawItem(it);
      gl.enable(gl.BLEND);
      for (const it of trans) this._drawItem(it);
      gl.bindVertexArray(null);
    }

    _drawItem(it) {
      const gl = this.gl, u = this.main.u, m = it.mat;
      gl.uniformMatrix4fv(u.uModel, false, it.model);
      gl.uniform3fv(u.uColor, m.color);
      gl.uniform1f(u.uMetal, m.metal);
      gl.uniform1f(u.uRough, m.rough);
      gl.uniform3fv(u.uEmis, m.emis || [0, 0, 0]);
      gl.uniform4fv(u.uRibs, m.ribs || [0, 1, 0, 0]);
      gl.uniform4fv(u.uRibBox, m.ribBox || [1, 1, 0.1, 0]);
      gl.uniform1f(u.uSeam, m.seam ?? 999);
      gl.uniform1f(u.uHi, it.hi || 0);
      gl.uniform1f(u.uAlpha, m.alpha ?? 1);
      gl.bindVertexArray(it.mesh.vao);
      gl.drawElements(gl.TRIANGLES, it.mesh.count, gl.UNSIGNED_INT, 0);
    }

    // Returns the id drawn under (x, y) in CSS pixels, or 0.
    pickAt(items, viewProj, x, y) {
      const gl = this.gl;
      const [w, h] = this.resize();
      if (!this.pickFb || this.pickFb.w !== w || this.pickFb.h !== h) {
        if (this.pickFb) {
          gl.deleteFramebuffer(this.pickFb.fb);
          gl.deleteTexture(this.pickFb.tex);
          gl.deleteRenderbuffer(this.pickFb.rb);
        }
        const fb = gl.createFramebuffer();
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        const rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        this.pickFb = { fb, tex, rb, w, h };
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFb.fb);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const P = this.pick;
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uViewProj, false, viewProj);
      for (const it of items) {
        if (!it.pickId || (it.mat.alpha ?? 1) < 0.5) continue;
        gl.uniformMatrix4fv(P.u.uModel, false, it.model);
        gl.uniform3f(P.u.uId, (it.pickId & 255) / 255, ((it.pickId >> 8) & 255) / 255, 0);
        gl.bindVertexArray(it.mesh.vao);
        gl.drawElements(gl.TRIANGLES, it.mesh.count, gl.UNSIGNED_INT, 0);
      }
      const dpr = w / this.canvas.clientWidth;
      const px = new Uint8Array(4);
      gl.readPixels(Math.round(x * dpr), Math.round(h - y * dpr), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(null);
      return px[0] + (px[1] << 8);
    }
  }

  window.PC.Renderer = Renderer;
})();
