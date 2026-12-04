import { cameraEye, diskFront, diskRight, galacticDiskAngle, projectWorld, ramp, type GalacticCamera } from '../lib/galactic-flight.ts';
import { galaxyColors, galaxyTiers, particleStride, type GalaxyGeometry, type GalaxyRegion } from '../lib/galactic-space.ts';
import { galacticGasMasks, gasTileSize, gasVariants } from '../lib/galactic-gas.ts';
import { stellarSprites } from '../lib/stellar-light.ts';
import { nebulaDensity, refractGas, type NebulaDensity } from './galaxy-liquid.ts';
import { galaxyFragment, galaxyVertex } from './galaxy-shaders.ts';

export type GalaxyView = {
  camera: GalacticCamera; scene: GalaxyGeometry; regions?: GalaxyRegion[];
  width: number; height: number; tier: number; seconds: number; progress: number;
  nebulae: boolean; light: boolean; exposure: number; liquid?: ImageData;
};

type Kind = 0 | 1 | 2 | 3 | 4; // Stars, gas/dust, disk grains, disk mist, central shadow.
type Painter = {draw(view: GalaxyView): void; readGas(): NebulaDensity | undefined; dispose(): void};
type Batch = (points: Float32Array, count: number, kind: Kind, weight: number, local?: boolean) => void;
const coreRadius = .35;
const extinction = new Float32Array([0, 0, 0, coreRadius, 6, 1, 0, 1]);
const coreAngle = Math.atan2(-diskRight[1], diskRight[0]);
const maxPixels = 1_560_000;

function batches(view: GalaxyView, gasPass: boolean, draw: Batch) {
  const {scene, regions, camera, tier, progress} = view;
  const q = galaxyTiers[tier];
  const outer = 1 - ramp(.055, .28, progress);
  // Adjacent volumes overlap and use the exact same camera. Weight depends on world distance.
  if (gasPass && outer > .001) {
    draw(scene.gas, q.gas, 1, outer * view.exposure);
    draw(scene.dust, q.dust, 1, outer);
  }
  if (!gasPass) {
    draw(scene.halo, [2000, 1300, 760][tier], 0, .48 + .24 * ramp(.19, .49, progress));
    draw(scene.stars, q.stars, 0, .36 + .64 * outer);
  }
  for (const region of regions ?? []) {
    const proximity = camera.depth / region.radius;
    const weight = (1 - ramp(1.42, 4.7, proximity)) * ramp(.055, .27, proximity);
    if (weight <= .001) continue;
    if (gasPass) draw(region.gas, q.localGas, 1, weight * .86, true);
    else draw(region.stars, q.local, 0, weight, true);
  }
  if (!gasPass) {
    const nucleus = 1 - ramp(.17, .35, progress);
    if (nucleus <= .001) return;
    draw(extinction, 1, 4, nucleus);
    draw(scene.diskMist, tier === 2 ? 144 : 192, 3, nucleus * view.exposure);
    draw(scene.disk, q.disk, 2, nucleus * view.exposure);
  }
}

function rasterDpr(view: GalaxyView) {
  return Math.min(devicePixelRatio || 1, galaxyTiers[view.tier].dpr, Math.sqrt(maxPixels / (view.width * view.height)));
}

function gasSize(view: GalaxyView) {
  const dpr = galaxyTiers[view.tier].gasScale * Math.min(rasterDpr(view), 1.25);
  return [Math.max(1, Math.round(view.width * dpr)), Math.max(1, Math.round(view.height * dpr))] as const;
}

function gasCacheKey(view: GalaxyView, width: number, height: number) {
  if (view.progress === 1) {
    const {principal, focal, relativeEye, right, up, forward, anchor, depth} = view.camera;
    return [width,height,view.width,view.height,view.tier,view.light,view.exposure,
      principal.x,principal.y,focal,depth,...anchor,...relativeEye,...right,...up,...forward].join('/');
  }
  if (view.progress !== 0 || view.regions) return null;
  const {principal, focal} = view.camera;
  return [width, height, view.width, view.height, principal.x, principal.y, focal, view.tier, view.light, view.exposure].join('/');
}

function sizeCanvas(canvas: HTMLCanvasElement, view: GalaxyView) {
  const w = view.width, h = view.height;
  const dpr = rasterDpr(view);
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
  const atlas = gl.createTexture();
  const gasLayer = gl.createTexture();
  const emptyLayer = gl.createTexture();
  const gasFramebuffer = gl.createFramebuffer();
  const liquidField = gl.createTexture();
  const shaders: WebGLShader[] = [];
  const buffers = new Map<Float32Array, WebGLBuffer>();
  function dispose() {
    buffers.forEach(buffer => gl!.deleteBuffer(buffer));
    buffers.clear();
    shaders.forEach(shader => gl!.deleteShader(shader));
    gl!.deleteVertexArray(vao);
    gl!.deleteProgram(program);
    gl!.deleteTexture(atlas);
    gl!.deleteTexture(gasLayer);
    gl!.deleteTexture(liquidField);
    gl!.deleteTexture(emptyLayer);
    gl!.deleteFramebuffer(gasFramebuffer);
  }
  if (!vao || !atlas || !gasLayer || !emptyLayer || !gasFramebuffer || !liquidField) { dispose(); return; }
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
    'Weight','Time','Rush','Kind','Light','RasterScale','Shadow','GasMasks','GasLayer','LiquidField','LiquidActive']) uniforms.set(name, gl.getUniformLocation(program, 'u' + name));
  const u = (name: string) => uniforms.get(name) ?? null;
  let currentScene: GalaxyGeometry | undefined;
  let currentRegions: GalaxyRegion[] | undefined;
  let gasKey: string | null = null;
  let gasWidth = 1, gasHeight = 1;
  function sampleTexture(target: number) {
    gl!.texParameteri(target, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(target, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    gl!.texParameteri(target, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(target, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlas);
  sampleTexture(gl.TEXTURE_2D_ARRAY);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, gasTileSize, gasTileSize, gasVariants, 0, gl.RED, gl.UNSIGNED_BYTE, galacticGasMasks());
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, emptyLayer);
  sampleTexture(gl.TEXTURE_2D);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.bindTexture(gl.TEXTURE_2D, gasLayer);
  sampleTexture(gl.TEXTURE_2D);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gasFramebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gasLayer, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.useProgram(program);
  gl.uniform1i(u('GasMasks'), 0);
  gl.uniform1i(u('GasLayer'), 1);
  gl.uniform1i(u('LiquidField'), 2);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, liquidField);
  sampleTexture(gl.TEXTURE_2D);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128,128,0,255]));
  gl.activeTexture(gl.TEXTURE1);
  let liquidWidth = 1, liquidHeight = 1;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let density: NebulaDensity | undefined;
  return {dispose, readGas() {
    if (!density && gasWidth > 1 && gasHeight > 1) {
      const pixels = new Uint8Array(gasWidth * gasHeight * 4);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, gasFramebuffer);
      gl.readPixels(0, 0, gasWidth, gasHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      density = nebulaDensity(pixels, gasWidth, gasHeight, true);
    }
    return density;
  }, draw(view) {
    const {camera, width, height, seconds, light, progress, scene, regions} = view;
    if (scene !== currentScene || regions !== currentRegions) {
      const keep = new Set([extinction, ...Object.values(scene), ...(regions ?? []).flatMap(r => [r.stars, r.gas])]);
      buffers.forEach((buffer, points) => {
        if (!keep.has(points)) { gl.deleteBuffer(buffer); buffers.delete(points); }
      });
      gasKey = null;
      currentScene = scene;
      currentRegions = regions;
    }
    const [dx, dy] = sizeCanvas(canvas, view);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniform2f(u('Size'), width, height);
    gl.uniform2f(u('Principal'), camera.principal.x, camera.principal.y);
    const center = projectWorld(camera, [0, 0, 0]);
    const focus = projectWorld(camera, [0, 0, 0], true);
    gl.uniform2f(u('Focus'), focus.x, focus.y);
    gl.uniform1f(u('Focal'), camera.focal);
    gl.uniform1f(u('Time'), seconds);
    gl.uniform1f(u('Light'), Number(light));
    gl.uniform1f(u('Rush'), ramp(.19, .41, progress) * (1 - ramp(.83, .98, progress)));
    gl.uniform3fv(u('Right'), camera.right);
    gl.uniform3fv(u('Up'), camera.up);
    gl.uniform3fv(u('Forward'), camera.forward);
    gl.uniform3fv(u('DiskRight'), diskRight);
    gl.uniform3fv(u('DiskFront'), diskFront);
    gl.uniform4f(u('Shadow'), center.x, center.y, center.depth > 0 ? center.scale * coreRadius : 0, center.depth);
    const worldEye = cameraEye(camera);
    let localEye: boolean | undefined;
    const drawBatch: Batch = (points, count, kind, weight, local = false) => {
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
    };

    if (view.nebulae) {
      const [gw, gh] = gasSize(view);
      const key = gasCacheKey(view, gw, gh);
      if (!key || key !== gasKey) {
        if (gw !== gasWidth || gh !== gasHeight) {
          gl.bindTexture(gl.TEXTURE_2D, gasLayer);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gw, gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gasWidth = gw;
          gasHeight = gh;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, gasFramebuffer);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error('O quadro de nebulosas está indisponível.');
        }
        gl.viewport(0, 0, gw, gh);
        gl.clear(gl.COLOR_BUFFER_BIT);
        // Sample a different texture while this framebuffer is bound.
        gl.bindTexture(gl.TEXTURE_2D, emptyLayer);
        batches(view, true, drawBatch);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, gasLayer);
        gasKey = key;
        density = undefined;
      }
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u('RasterScale'), dx, dy);
    gl.uniform1i(u('LiquidActive'), view.liquid ? 1 : 0);
    if (view.liquid) {
      const field = view.liquid;
      gl.activeTexture(gl.TEXTURE2);
      if (field.width !== liquidWidth || field.height !== liquidHeight) {
        liquidWidth = field.width;
        liquidHeight = field.height;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, field);
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, field);
      gl.activeTexture(gl.TEXTURE1);
    }
    if (view.nebulae) {
      gl.disable(gl.BLEND);
      gl.uniform1i(u('Kind'), 5);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND);
    } else gl.clear(gl.COLOR_BUFFER_BIT);
    batches(view, false, drawBatch);
    gl.bindVertexArray(null);
  }};
}

function canvasSprites(light: boolean) {
  let stars: ReturnType<typeof stellarSprites> | undefined;
  const gasSprites = new Map<number, HTMLCanvasElement>();
  return (tone: number, seed: number, gas: boolean) => {
    if (!gas) return (stars ??= stellarSprites(document))(tone, light);
    const variant = Math.min(gasVariants - 1, Math.floor(seed * gasVariants));
    const index = tone * gasVariants + variant;
    const cached = gasSprites.get(index);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    const size = gasTileSize;
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const pixels = ctx.createImageData(size, size);
    const opacity = galacticGasMasks().subarray(variant * size * size, (variant + 1) * size * size);
    const rgb = galaxyColors[tone].map((v, i) => (light ? v * .53 + [.36, .43, .63][i] * .47 : v) * 255);
    for (let pixel = 0; pixel < opacity.length; pixel++) {
      const i = pixel * 4;
      pixels.data[i] = rgb[0];
      pixels.data[i + 1] = rgb[1];
      pixels.data[i + 2] = rgb[2];
      pixels.data[i + 3] = opacity[pixel];
    }
    ctx.putImageData(pixels, 0, 0);
    gasSprites.set(index, canvas);
    return canvas;
  };
}

function createCanvas(canvas: HTMLCanvasElement): Painter | undefined {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const darkSprites = canvasSprites(false), lightSprites = canvasSprites(true);
  let gasSurface: HTMLCanvasElement | undefined;
  let gasContext: CanvasRenderingContext2D | null = null;
  let liquidSurface: HTMLCanvasElement | undefined;
  let gasPixels: ImageData | undefined, liquidPixels: ImageData | undefined;
  let density: NebulaDensity | undefined;
  let liquidContext: CanvasRenderingContext2D | null = null;
  let cachedGas: string | null = null;
  let cachedScene: GalaxyGeometry | undefined;
  let cachedRegions: GalaxyRegion[] | undefined;
  return {dispose() {
    canvas.width = canvas.height = 1;
    if (gasSurface) gasSurface.width = gasSurface.height = 1;
    if (liquidSurface) liquidSurface.width = liquidSurface.height = 1;
  }, readGas() {
    if (!density && gasSurface && gasContext) {
      const {width, height} = gasSurface;
      gasPixels ??= gasContext.getImageData(0, 0, width, height);
      density = nebulaDensity(gasPixels.data, width, height);
    }
    return density;
  }, draw(view) {
    const {camera, width, height, seconds, light, progress} = view;
    const [dx, dy] = sizeCanvas(canvas, view);
    ctx.setTransform(dx, 0, 0, dy, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const [rx, ry, rz] = camera.right, [ux, uy, uz] = camera.up, [fx, fy, fz] = camera.forward;
    const [worldX, worldY, worldZ] = cameraEye(camera);
    const lightness = light ? 1 : 0;
    const shadow = projectWorld(camera, [0, 0, 0]);
    const shadowRadius = shadow.depth > 0 ? shadow.scale * coreRadius : 0;
    const rush = ramp(.19, .41, progress) * (1 - ramp(.83, .98, progress));
    const focus = projectWorld(camera, [0, 0, 0], true);
    const sprite = light ? lightSprites : darkSprites;
    let target = ctx, sx = dx, sy = dy;
    const drawBatch: Batch = (points, count, kind, weight, local) => {
      if (kind === 4) {
        if (shadowRadius < 1 || shadow.x + shadowRadius < 0 || shadow.x - shadowRadius > width ||
            shadow.y + shadowRadius < 0 || shadow.y - shadowRadius > height) return;
        ctx.save();
        ctx.translate(shadow.x, shadow.y);
        ctx.rotate(coreAngle);
        ctx.scale(1, .84);
        const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, shadowRadius);
        const ink = light ? '12,16,27' : '1,2,4';
        for (const r of [0, .18, .36, .54, .72, .90, 1]) {
          const opacity = .84 * (1 - r) ** 1.55 + .13 * (1 - ramp(.07, .82, r * r));
          shade.addColorStop(r, `rgba(${ink},${opacity.toFixed(3)})`);
        }
        ctx.globalAlpha = weight;
        ctx.fillStyle = shade;
        ctx.fillRect(-shadowRadius, -shadowRadius, shadowRadius * 2, shadowRadius * 2);
        ctx.restore();
        return;
      }
      const [ex,ey,ez] = local ? camera.relativeEye : [worldX, worldY, worldZ];
      const gas = kind === 1 || kind === 3;
      const disk = kind === 2 || kind === 3;
      for (let i = 0; i < count * particleStride; i += particleStride) {
        let x = points[i], y = points[i + 1], z = points[i + 2];
        if (disk && seconds) {
          const a = x * diskRight[0] + y * diskRight[1], b = x * diskFront[0] + y * diskFront[1] + z * diskFront[2];
          const angle = galacticDiskAngle(a * a + b * b, seconds);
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
        const extinction = disk && shadowRadius > 0 && depth > shadow.depth - .10 ?
          (1 - ramp(.20, .78, Math.hypot(px - shadow.x, py - shadow.y) / shadowRadius)) *
          ramp(-.10, .08, depth - shadow.depth) * .92 : 0;
        const near = gas ? 1 - ramp(.34, .90, projected / Math.max(width, height)) : 1 - ramp(4, 17, projected);
        const alpha = points[i + 5] * weight * near * (1 - extinction) * (gas ? 1 - lightness * .14 : 1);
        if (alpha < .011) continue;
        target.globalAlpha = Math.min(1, alpha);
        const image = sprite(points[i + 4], points[i + 6], gas);
        const horizontal = px - focus.x, vertical = py - focus.y;
        const stretch = kind === 0 && rush > .04 && projected >= .18 ?
          Math.min(1, Math.hypot(horizontal, vertical) / (width * .49 + 1)) *
          rush * Math.min(1, projected * .54) * 1.22 : 0;
        const rh = radius * points[i + 7];
        if (gas || stretch > .12) {
          const angle = gas ? (points[i + 6] - .5) * 2.25 : Math.atan2(vertical, horizontal);
          target.translate(px, py);
          target.rotate(angle);
          const rw = radius * (1 + stretch);
          target.drawImage(image, -rw, -rh, rw * 2, rh * 2);
          target.setTransform(sx, 0, 0, sy, 0, 0);
        } else target.drawImage(image, px - radius, py - rh, radius * 2, rh * 2);
      }
    };
    if (view.nebulae) {
      if (!gasSurface) {
        gasSurface = document.createElement('canvas');
        gasContext = gasSurface.getContext('2d');
      }
      if (gasContext) {
        const [gw, gh] = gasSize(view);
        const key = gasCacheKey(view, gw, gh);
        if (!key || key !== cachedGas || view.scene !== cachedScene || view.regions !== cachedRegions) {
          if (gasSurface.width !== gw) gasSurface.width = gw;
          if (gasSurface.height !== gh) gasSurface.height = gh;
          target = gasContext;
          sx = gw / width;
          sy = gh / height;
          target.setTransform(sx, 0, 0, sy, 0, 0);
          target.clearRect(0, 0, width, height);
          batches(view, true, drawBatch);
          gasPixels = undefined;
          density = undefined;
          cachedGas = key;
          cachedScene = view.scene;
          cachedRegions = view.regions;
          target = ctx;
          sx = dx;
          sy = dy;
        }
        ctx.globalAlpha = 1;
        if (view.liquid) {
          if (!liquidSurface) {
            liquidSurface = document.createElement('canvas');
            liquidContext = liquidSurface.getContext('2d');
          }
          if (liquidContext && (!liquidPixels || liquidPixels.width !== gw || liquidPixels.height !== gh)) {
            liquidSurface.width = gw;
            liquidSurface.height = gh;
            liquidPixels = liquidContext.createImageData(gw, gh);
          }
          if (liquidContext && liquidPixels) {
            gasPixels ??= gasContext.getImageData(0, 0, gw, gh);
            refractGas(gasPixels, liquidPixels, view.liquid, width, height);
            liquidContext.putImageData(liquidPixels, 0, 0);
          }
        } else gasPixels = undefined;
        ctx.drawImage(view.liquid && liquidContext ? liquidSurface! : gasSurface, 0, 0, width, height);
      } else batches(view, true, drawBatch);
    }
    batches(view, false, drawBatch);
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
    if (gl) {
      fallback?.dispose();
      fallback = undefined;
      onChange('webgl2');
    } else useFallback();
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
    readGas() {
      return (gl ?? fallback)?.readGas();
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
