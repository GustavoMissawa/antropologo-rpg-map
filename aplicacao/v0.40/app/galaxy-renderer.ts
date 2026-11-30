import { cameraEye, diskFront, diskRight, projectWorld, ramp, type GalacticCamera } from '../lib/galactic-flight.ts';
import { galaxyColors, galaxyTiers, particleStride, type GalaxyGeometry, type GalaxyRegion } from '../lib/galactic-space.ts';
import { galaxyFragment, galaxyVertex } from './galaxy-shaders.ts';

export type GalaxyView = {
  camera: GalacticCamera; scene: GalaxyGeometry; regions?: GalaxyRegion[];
  width: number; height: number; tier: number; seconds: number; progress: number;
  nebulae: boolean; light: boolean; exposure: number;
};

type Kind = 0 | 1 | 2 | 3 | 4; // Stars, gas/dust, disk grains, disk mist, central shadow.
type Painter = {draw(view: GalaxyView): void; dispose(): void};
type Batch = (points: Float32Array, count: number, kind: Kind, weight: number, local?: boolean) => void;
const blackHole = new Float32Array([0, 0, 0, .249, 6, 1, 0, 1]);
const maxPixels = 1_560_000;

function batches(view: GalaxyView, draw: Batch) {
  const {scene, regions, camera, tier, progress} = view;
  const q = galaxyTiers[tier];
  draw(scene.halo, [2000, 1300, 760][tier], 0, .48 + .24 * ramp(.19, .49, progress));
  // Adjacent volumes overlap and use the exact same camera. Weight depends on world distance.
  const outer = 1 - ramp(.055, .28, progress);
  const nucleus = 1 - ramp(.17, .35, progress);
  if (view.nebulae && outer > .001) {
    draw(scene.gas, q.gas, 1, outer * view.exposure);
    draw(scene.dust, q.dust, 1, outer);
  }
  draw(scene.stars, q.stars, 0, .36 + .64 * outer);
  for (const region of regions ?? []) {
    const proximity = camera.depth / region.radius;
    const weight = (1 - ramp(1.42, 4.7, proximity)) * ramp(.055, .27, proximity);
    if (weight <= .001) continue;
    if (view.nebulae) draw(region.gas, q.localGas, 1, weight * .86);
    draw(region.stars, q.local, 0, weight);
  }
  if (nucleus > .001) {
    draw(blackHole, 1, 4, nucleus);
    draw(scene.diskMist, tier === 2 ? 144 : 192, 3, nucleus * view.exposure);
    draw(scene.disk, q.disk, 2, nucleus * view.exposure);
  }
}

function sizeCanvas(canvas: HTMLCanvasElement, view: GalaxyView) {
  const w = view.width, h = view.height;
  const dpr = Math.min(devicePixelRatio || 1, galaxyTiers[view.tier].dpr, Math.sqrt(maxPixels / (w * h)));
  const width = Math.max(1, Math.round(w * dpr)), height = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  return [width / w, height / h] as const;
}

function createGL(canvas: HTMLCanvasElement): Painter | undefined {
  const gl = canvas.getContext('webgl2', {alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power'});
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  const vao = gl.createVertexArray();
  const shaders: WebGLShader[] = [];
  const buffers = new Map<Float32Array, WebGLBuffer>();
  function dispose() {
    buffers.forEach(buffer => gl!.deleteBuffer(buffer));
    buffers.clear();
    shaders.forEach(shader => gl!.deleteShader(shader));
    gl!.deleteVertexArray(vao);
    gl!.deleteProgram(program);
  }
  if (!vao) { dispose(); return; }
  for (const [type, source] of [[gl.VERTEX_SHADER, galaxyVertex], [gl.FRAGMENT_SHADER, galaxyFragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) { dispose(); return; }
    shaders.push(shader);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { dispose(); return; }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { dispose(); return; }
  shaders.splice(0).forEach(shader => { gl.detachShader(program, shader); gl.deleteShader(shader); });
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  for (const name of ['Eye','Right','Up','Forward','DiskRight','DiskFront','Size','Principal','Focus','Focal',
    'Weight','Time','Rush','Kind','Light','Dpr','Shadow']) uniforms.set(name, gl.getUniformLocation(program, 'u' + name));
  const u = (name: string) => uniforms.get(name) ?? null;
  let currentScene: GalaxyGeometry | undefined;
  let currentRegions: GalaxyRegion[] | undefined;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  return {dispose, draw(view) {
    const {camera, width, height, seconds, light, progress, scene, regions} = view;
    if (scene !== currentScene || regions !== currentRegions) {
      const keep = new Set([blackHole, ...Object.values(scene), ...(regions ?? []).flatMap(r => [r.stars, r.gas])]);
      buffers.forEach((buffer, points) => {
        if (!keep.has(points)) { gl.deleteBuffer(buffer); buffers.delete(points); }
      });
      currentScene = scene;
      currentRegions = regions;
    }
    const [dpr] = sizeCanvas(canvas, view);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniform2f(u('Size'), width, height);
    gl.uniform2f(u('Principal'), camera.principal.x, camera.principal.y);
    const center = projectWorld(camera, [0, 0, 0]);
    const focus = projectWorld(camera, [0, 0, 0], true);
    gl.uniform2f(u('Focus'), focus.x, focus.y);
    gl.uniform1f(u('Focal'), camera.focal);
    gl.uniform1f(u('Dpr'), dpr);
    gl.uniform1f(u('Time'), seconds);
    gl.uniform1f(u('Light'), Number(light));
    gl.uniform1f(u('Rush'), ramp(.19, .41, progress) * (1 - ramp(.83, .98, progress)));
    gl.uniform3fv(u('Right'), camera.right);
    gl.uniform3fv(u('Up'), camera.up);
    gl.uniform3fv(u('Forward'), camera.forward);
    gl.uniform3fv(u('DiskRight'), diskRight);
    gl.uniform3fv(u('DiskFront'), diskFront);
    gl.uniform4f(u('Shadow'), center.x, center.y, center.depth > 0 ? center.scale * .249 : 0, center.depth);
    const worldEye = cameraEye(camera);
    let localEye: boolean | undefined;
    batches(view, (points, count, kind, weight, local = false) => {
      let buffer = buffers.get(points);
      if (!buffer) {
        buffer = gl.createBuffer() ?? undefined;
        if (!buffer) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
        buffers.set(points, buffer);
      } else gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
      gl.vertexAttribDivisor(0, 1);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
      gl.vertexAttribDivisor(1, 1);
      if (localEye !== local) {
        gl.uniform3fv(u('Eye'), local ? camera.relativeEye : worldEye);
        localEye = local;
      }
      gl.uniform1i(u('Kind'), kind);
      gl.uniform1f(u('Weight'), weight);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    });
    gl.bindVertexArray(null);
  }};
}

function canvasSprites(light: boolean) {
  const sprites = new Map<number, HTMLCanvasElement>();
  function lattice(x: number, y: number, seed: number) {
    const n = Math.sin(x * 141.87 + y * 283.11 + 293.96 * seed) * 42317.611;
    return n - Math.floor(n);
  }
  function noise(x: number, y: number, seed: number) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const tx = ramp(0, 1, x - ix), ty = ramp(0, 1, y - iy);
    const a = lattice(ix, iy, seed) * (1 - tx) + lattice(ix + 1, iy, seed) * tx;
    const b = lattice(ix, iy + 1, seed) * (1 - tx) + lattice(ix + 1, iy + 1, seed) * tx;
    return a * (1 - ty) + b * ty;
  }
  return (tone: number, seed: number, gas: boolean) => {
    const variant = gas ? Math.floor(seed * 4) + 1 : 0;
    const index = tone * 5 + variant;
    const cached = sprites.get(index);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    const size = gas ? 36 : 16;
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const pixels = ctx.createImageData(size, size);
    const rgb = galaxyColors[tone].map((v, i) => (light ? v * (gas ? .53 : .43) +
      (gas ? [.36,.43,.63][i] * .47 : [.25,.30,.52][i] * .57) : v) * 255);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const px = (x + .5) / size * 2 - 1, py = (y + .5) / size * 2 - 1;
      const r2 = px * px + py * py;
      if (r2 >= 1) continue;
      const warp = gas ? noise(px * 2.49, py * 2.49, variant) - .5 : 0;
      const density = gas ? .60 * noise(3 * px + warp * 1.9, 3 * py, variant) +
        .28 * noise(6.69 * px + 17, 6.69 * py, variant) + .12 * noise(16.26 * px, 16.26 * py, variant) : 0;
      const alpha = gas ? Math.exp(-2.15 * r2) * (1 - ramp(.43, 1, r2)) * (.11 + density ** 2 * 1.83)
        : (Math.exp(-7.9 * r2) * .88 + Math.exp(-3.1 * r2) * .21) * (1 - ramp(.57, 1, r2));
      pixels.data.set([...rgb, 255 * alpha], (y * size + x) * 4);
    }
    ctx.putImageData(pixels, 0, 0);
    sprites.set(index, canvas);
    return canvas;
  };
}

function createCanvas(canvas: HTMLCanvasElement): Painter | undefined {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const darkSprites = canvasSprites(false), lightSprites = canvasSprites(true);
  return {dispose() { canvas.width = canvas.height = 1; }, draw(view) {
    const {camera, width, height, seconds, light, progress} = view;
    const [dx, dy] = sizeCanvas(canvas, view);
    ctx.setTransform(dx, 0, 0, dy, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const [rx, ry, rz] = camera.right, [ux, uy, uz] = camera.up, [fx, fy, fz] = camera.forward;
    const [worldX, worldY, worldZ] = cameraEye(camera);
    const lightness = light ? 1 : 0;
    const shadow = projectWorld(camera, [0, 0, 0]);
    const shadowRadius = shadow.depth > 0 ? shadow.scale * .249 : 0;
    const rush = ramp(.19, .41, progress) * (1 - ramp(.83, .98, progress));
    const focus = projectWorld(camera, [0, 0, 0], true);
    const sprite = light ? lightSprites : darkSprites;
    batches(view, (points, count, kind, weight, local) => {
      if (kind === 4) {
        if (shadowRadius < 1 || shadow.x + shadowRadius < 0 || shadow.x - shadowRadius > width ||
            shadow.y + shadowRadius < 0 || shadow.y - shadowRadius > height) return;
        const shade = ctx.createRadialGradient(shadow.x, shadow.y, shadowRadius * .85, shadow.x, shadow.y, shadowRadius);
        const ink = light ? '59,69,97' : '4,5,9';
        shade.addColorStop(0, 'rgb(' + ink + ')');
        shade.addColorStop(1, 'rgba(' + ink + ',0)');
        ctx.globalAlpha = weight;
        ctx.fillStyle = shade;
        ctx.fillRect(shadow.x - shadowRadius, shadow.y - shadowRadius, shadowRadius * 2, shadowRadius * 2);
        return;
      }
      const [ex,ey,ez] = local ? camera.relativeEye : [worldX, worldY, worldZ];
      const gas = kind === 1 || kind === 3;
      const disk = kind === 2 || kind === 3;
      for (let i = 0; i < count * particleStride; i += particleStride) {
        let x = points[i], y = points[i + 1], z = points[i + 2];
        if (disk && seconds) {
          const a = x * diskRight[0] + y * diskRight[1], b = x * diskFront[0] + y * diskFront[1] + z * diskFront[2];
          const angle = seconds * (.014 + .012 / (.12 + a * a + b * b));
          const cos = Math.cos(angle), sin = Math.sin(angle);
          const s = a * cos - b * sin - a, t = a * sin + b * cos - b;
          x += s * diskRight[0] + t * diskFront[0];
          y += s * diskRight[1] + t * diskFront[1];
          z += t * diskFront[2];
        }
        x -= ex; y -= ey; z -= ez;
        const depth = fx * x + fy * y + fz * z;
        if (depth <= .0000007) continue;
        const scale = camera.focal / depth;
        const px = camera.principal.x + (rx * x + ry * y + rz * z) * scale;
        const py = camera.principal.y - (ux * x + uy * y + uz * z) * scale;
        const projected = points[i + 3] * scale;
        const radius = gas ? projected : Math.max(disk ? .63 : .94, Math.min(projected, disk ? 6.2 : 4.1));
        if (px < -radius * 2 || px > width + radius * 2 || py < -radius * 2 || py > height + radius * 2) continue;
        if (disk && depth > shadow.depth && (px - shadow.x) ** 2 + (py - shadow.y) ** 2 < shadowRadius ** 2 * .92) continue;
        const near = gas ? 1 - ramp(.34, .90, projected / Math.max(width, height)) : 1 - ramp(4, 17, projected);
        const alpha = points[i + 5] * weight * near * (gas ? 1 - lightness * .14 : 1);
        if (alpha < .011) continue;
        ctx.globalAlpha = Math.min(1, alpha);
        const image = sprite(points[i + 4], points[i + 6], gas);
        const horizontal = px - focus.x, vertical = py - focus.y;
        const stretch = kind === 0 ? Math.min(1, Math.hypot(horizontal, vertical) / (width * .49 + 1)) *
          rush * Math.min(1, projected * .54) * 1.22 : 0;
        if (gas || stretch > .12) {
          const angle = gas ? (points[i + 6] - .5) * 2.25 : Math.atan2(vertical, horizontal);
          ctx.translate(px, py);
          ctx.rotate(angle);
          const rw = radius * (1 + stretch), rh = radius * points[i + 7];
          ctx.drawImage(image, -rw, -rh, rw * 2, rh * 2);
          ctx.setTransform(dx, 0, 0, dy, 0, 0);
        } else ctx.drawImage(image, px - radius, py - radius * points[i + 7], radius * 2, radius * points[i + 7] * 2);
      }
    });
    ctx.globalAlpha = 1;
  }};
}

export function createGalaxyRenderer(webgl: HTMLCanvasElement, canvas: HTMLCanvasElement,
    onChange: (path: 'webgl2' | 'canvas2d' | null) => void, forceCanvas = false) {
  let gl: Painter | undefined;
  let fallback: Painter | undefined;
  function useFallback() {
    try { fallback ??= createCanvas(canvas); } catch { fallback = undefined; }
    onChange(fallback ? 'canvas2d' : null);
  }
  function restore() {
    gl?.dispose();
    try { gl = forceCanvas ? undefined : createGL(webgl); } catch { gl = undefined; }
    if (gl) onChange('webgl2');
    else useFallback();
  }
  function lost(event: Event) {
    event.preventDefault();
    gl?.dispose();
    gl = undefined;
    useFallback();
  }
  webgl.addEventListener('webglcontextlost', lost);
  webgl.addEventListener('webglcontextrestored', restore);
  restore();
  return {
    draw(view: GalaxyView) {
      try { (gl ?? fallback)?.draw(view); }
      catch {
        if (!gl) { onChange(null); return; }
        gl.dispose();
        gl = undefined;
        useFallback();
        try { fallback?.draw(view); }
        catch { onChange(null); }
      }
    },
    dispose() {
      webgl.removeEventListener('webglcontextlost', lost);
      webgl.removeEventListener('webglcontextrestored', restore);
      gl?.dispose();
      fallback?.dispose();
      webgl.width = webgl.height = 1;
    },
  };
}
