import assert from 'node:assert/strict';
import test from 'node:test';
import { clickButton, mountPlatform, preferences, waitFor } from './helpers/platform-dom.mjs';

function stubWebGL(canvas) {
  const buffers = new Set();
  const vertexArrays = new Set();
  const programs = new Set();
  const shaders = new Set();
  const methods = 'viewport enable disable frontFace depthMask depthFunc blendFunc blendEquation stencilMask stencilFunc stencilOp clear bindBuffer bufferData bindVertexArray useProgram shaderSource compileShader linkProgram';
  const context = {
    ...Object.fromEntries(methods.split(' ').map(name=>[name,()=>{}])),
    canvas, buffers, vertexArrays, programs, shaders, draws:0, lost:false, releases:0,
    POINTS:0, TRIANGLES:4, ONE:1, SRC_ALPHA:0x302, ONE_MINUS_SRC_ALPHA:0x303,
    COLOR_BUFFER_BIT:0x4000, LINK_STATUS:0x8b82,
    getExtension(name) {
      return name==='WEBGL_lose_context' ? {loseContext:()=>this.loseContext()} : null;
    },
    isContextLost() { return this.lost; },
    loseContext() {
      this.lost = true;
      this.releases++;
      for (const set of [buffers,vertexArrays,programs,shaders]) set.clear();
      canvas.dispatchEvent(new Event('webglcontextlost'));
    },
    getParameter:()=>8,
    getProgramParameter:(_program,name)=>name===0x8b82 ? true : 0,
    getShaderInfoLog:()=>'',
    createBuffer() { const buffer={}; buffers.add(buffer); return buffer; },
    createVertexArray() { const vao={}; vertexArrays.add(vao); return vao; },
    createProgram() { const program={shaders:[]}; programs.add(program); return program; },
    createShader() { const shader={}; shaders.add(shader); return shader; },
    attachShader(program,shader) { program.shaders.push(shader); },
    getAttachedShaders(program) { return program.shaders; },
    deleteBuffer(buffer) { assert(buffers.delete(buffer)); },
    deleteVertexArray(vao) { assert(vertexArrays.delete(vao)); },
    deleteProgram(program) { assert(programs.delete(program)); this.programDeletes=(this.programDeletes??0)+1; },
    deleteShader(shader) { assert(shaders.delete(shader)); this.shaderDeletes=(this.shaderDeletes??0)+1; },
    drawArrays() { this.draws++; },
  };
  return context;
}

function stubGraphics(t,{canvas2D=true,webgl=true}={}) {
  const prototype = window.HTMLCanvasElement.prototype;
  const previousContext = prototype.getContext;
  const contexts = new Map();
  const canvasContexts = new Map();
  const dimensions = ['clientWidth','clientHeight'];
  const previousDimensions = dimensions.map(key=>Object.getOwnPropertyDescriptor(HTMLElement.prototype,key));
  const command2D = 'save restore translate scale fillRect rotate clearRect setTransform putImageData beginPath arc fill moveTo lineTo stroke drawImage';
  let attempts=0;
  let allowWebGL=webgl;
  for (const [i,key] of dimensions.entries()) {
    Object.defineProperty(HTMLElement.prototype,key,{
      configurable:true,
      get(){return this.classList.contains('comet-environment') ? [1240,570][i] : 0;},
    });
  }
  prototype.getContext = function (kind) {
    if (kind==='webgl2' || kind==='webgl') {
      attempts++;
      if (!allowWebGL || canvasContexts.has(this)) return null;
      if (!contexts.has(this)) contexts.set(this,stubWebGL(this));
      return contexts.get(this);
    }
    if (kind!=='2d' || !canvas2D || contexts.has(this)) return null;
    if (!canvasContexts.has(this)) {
      canvasContexts.set(this,{
        ...Object.fromEntries(command2D.split(' ').map(name=>[name,()=>{}])),
        canvas:this,
        createRadialGradient:()=>({addColorStop:()=>{}}),
        createImageData:(x,y)=>({data:new Uint8ClampedArray(x*y*4)}),
      });
    }
    return canvasContexts.get(this);
  };
  t.after(()=>{
    prototype.getContext=previousContext;
    for (const [i,key] of dimensions.entries()) {
      if (previousDimensions[i]) Object.defineProperty(HTMLElement.prototype,key,previousDimensions[i]);
      else delete HTMLElement.prototype[key];
    }
  });
  return {contexts,canvasContexts,attempts:()=>attempts, disableWebGL:()=>{allowWebGL=false;}};
}

test('OGL monta e libera buffers e programas nas visitas e uma perda muda para um único Canvas 2D', async t=>{
  const {contexts,canvasContexts,disableWebGL}=stubGraphics(t);
  await preferences({motionReduced:true});
  window.history.replaceState(null,'','#pdfs');
  const ui=await mountPlatform();
  const scene=()=>ui.host.querySelector('.comet-environment');
  const navigation=()=>ui.host.querySelector('.global-top-nav');
  try {
    await waitFor(()=>scene()?.dataset.cometRenderer==='webgl');
    const first=contexts.get(scene().querySelector('canvas'));
    assert(first.draws>=2);
    assert.equal(scene().querySelector('canvas').style.blockSize,'753px');
    for (let i=0;i<2;i++) {
      const active=contexts.get(scene().querySelector('canvas'));
      await clickButton(navigation(),'Início');
      assert.equal(scene(),null);
      assert.equal(active.programDeletes,2);
      assert.equal(active.shaderDeletes,4);
      assert.equal(active.buffers.size,0);
      assert.equal(active.vertexArrays.size,0);
      assert.equal(active.releases,1);
      await clickButton(navigation(),'PDFs');
      await waitFor(()=>scene()?.dataset.cometRenderer==='webgl');
    }
    const old=scene().querySelector('canvas');
    const lost=contexts.get(old);
    lost.loseContext();
    await waitFor(()=>scene()?.dataset.cometRenderer==='canvas');
    assert.equal(lost.releases,1);
    assert.equal(old.isConnected,false);
    assert.equal(scene().querySelectorAll('canvas').length,1);
    assert.equal(scene().querySelector('canvas').style.blockSize,'753px');
    assert.equal(scene().dataset.cometMotion,'reduced');
    assert(ui.host.querySelector('[aria-label="Buscar PDFs"]'));
    await clickButton(navigation(),'Início');
    assert.equal(scene(),null);
    const dimensions = () => [...canvasContexts.keys()].map(canvas => [canvas.width, canvas.height]);
    assert.equal(dimensions().filter(([w, h]) => w === 1 && h === 1).length, 4);
    assert.equal(dimensions().filter(([w, h]) => w === 16 && h === 16).length, 12);
    assert.equal(canvasContexts.size, 16);
    disableWebGL();
    await clickButton(navigation(),'PDFs');
    await waitFor(()=>scene()?.dataset.cometRenderer==='canvas');
    await clickButton(navigation(),'Início');
    assert.equal(dimensions().filter(([w, h]) => w === 1 && h === 1).length, 8);
    assert.equal(canvasContexts.size, 20, 'os carimbos compartilhados são reutilizados na segunda visita');
  } finally {await ui.close();await preferences({motionReduced:false});}
});

test('A biblioteca usa o fundo estático quando ambos os contextos gráficos estão indisponíveis', async t=>{
  const {attempts}=stubGraphics(t,{canvas2D:false,webgl:false});
  window.history.replaceState(null,'','#pdfs');
  const ui=await mountPlatform();
  try {
    const scene=ui.host.querySelector('.comet-environment');
    await waitFor(()=>scene.dataset.cometRenderer==='css');
    assert.equal(scene.querySelector('canvas'),null);
    const initial=attempts();
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    assert.equal(attempts(),initial);
    assert(ui.host.querySelector('[aria-label="Buscar PDFs"]'));
    await clickButton(ui.host,'Adicionar PDF');
    await waitFor(()=>ui.host.querySelector('input[aria-label="Arquivo PDF"]'));
  } finally {await ui.close();}
});
