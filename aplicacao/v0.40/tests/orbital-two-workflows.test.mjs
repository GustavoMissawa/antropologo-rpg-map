import assert from 'node:assert/strict';
import test from 'node:test';
import { bindSheetToRulebook, makeAB10Rulebook, makeRulebook, makeSheet } from '../lib/model.ts';
import { cometPursuitAt, cometScreenHead } from '../lib/comet-frame.ts';
import { galacticCamera, galacticDestination, pdfFlightSeed, projectWorld } from '../lib/galactic-flight.ts';
import { platformHref } from '../lib/platform-navigation.ts';
import { openPlatformSession } from '../lib/platform-session.ts';
import { act, clickButton, mountPlatform, preferences, waitFor } from './helpers/platform-dom.mjs';

const appearanceKey = 'ab10-appearance';
const topic = (id, title, children = [], document) => ({id,title,content:'',status:'draft',children, document});
const ruleRoute = (bookId, topicId, anchorId) => platformHref({page:'rules',bookId,topicId,anchorId});
const nav = host => host.querySelector('.global-top-nav');

async function start(hash, style = 'orbital') {
  window.localStorage.setItem(appearanceKey,JSON.stringify({interfaceStyle:style}));
  window.history.replaceState(null,'',hash);
  return mountPlatform();
}

async function prepareBook() {
  sessionStorage.clear();
  const document = {type:'doc',content:[{type:'heading',attrs:{id:'dados-finais',level:2},content:[{type:'text',text:'Dados finais'}]}]};
  const target = topic('neto', 'Subseção profunda', [], document);
  const links = {type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Ler dados finais',marks:[
    {type:'ruleLink',attrs:{kind:'internal',topicId:'neto',anchorId:'dados-finais'}},
  ]}]}]};
  const root = {...topic('primeiro', 'Planeta de regras', [topic('filho','Subseção intermediária',[target])], links), content:'Ler dados finais'};
  const book = {...makeRulebook('Universo de teste'),chapters:[root]};
  const cache=await openPlatformSession();
  await cache.save({books:[makeAB10Rulebook(),book],contextId:book.id,page:'rules'});
  cache.close();
  return book;
}

function selectBody(scene,id){
  const link=scene.querySelector('[data-world-body="'+id+'"]');
  assert(link,'Corpo esperado na cena: '+id);
  return act(async()=>link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
}

test('A viagem da Home pausa em segundo plano e o pulo libera o mesmo mapa, sem remontar a estrela', async () => {
  sessionStorage.clear();
  await preferences({motionReduced:false});
  const animations = [];
  const animate = Element.prototype.animate;
  const visibility = Object.getOwnPropertyDescriptor(document,'hidden');
  let hidden = false;
  Element.prototype.animate = () => {
    const animation = {pause(){this.paused=true;},play(){this.paused=false;},
      finish(){this.finished=true;},cancel(){this.cancelled=true;}};
    animations.push(animation);
    return animation;
  };
  Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
  try {
    const ui = await start('#inicio');
    try {
      const home = ui.host.querySelector('.orbital-home');
      const bounds = {left:20, top:80, width:1240, height:840};
      home.parentElement.getBoundingClientRect = () => bounds;
      await clickButton(ui.host,'Entrar no sistema AB10 — Absolute 10');
      const scene = ui.host.querySelector('.orbital-system-scene');
      const star = scene.querySelector('.orbital-map-star');
      const skip = ui.host.querySelector('.orbital-flight-skip');
      assert.equal(ui.host.querySelector('.orbital-home'),home);
      assert.equal(window.location.hash,'#regras/ab10');
      assert(scene.closest('.rules-library').hasAttribute('inert'));
      assert.equal(document.activeElement,skip);
      await act(async()=>{
        hidden=true;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      assert(animations.length>0&&animations.every(animation=>animation.paused));
      assert.equal(ui.host.querySelector('.orbital-flight-skip'),skip);
      await act(async()=>{
        hidden=false;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      assert(animations.every(animation=>!animation.paused));
      await clickButton(ui.host,'Pular viagem');
      assert.equal(ui.host.querySelector('.orbital-system-scene'),scene);
      assert.equal(scene.querySelector('.orbital-map-star'),star);
      assert(!ui.host.querySelector('.orbital-flight'));
      assert(!scene.closest('.rules-library').hasAttribute('inert'));
      assert(animations.every(animation=>animation.finished&&animation.cancelled));
      await waitFor(()=>document.activeElement===scene.querySelector('h2'));
    } finally {await ui.close();}
  } finally {
    if(animate)Element.prototype.animate=animate;
    else delete Element.prototype.animate;
    if(visibility)Object.defineProperty(document,'hidden',visibility);
    else delete document.hidden;
  }
});

test('Exploração, foco e leitura do AB10 conservam a cena e o histórico', async () => {
  sessionStorage.clear();
  await preferences({motionReduced:true});
  const ui = await start('#regras/ab10');
  try {
    const map=ui.host.querySelector('.orbital-system-scene');
    const world=map.querySelector('.orbital-world-svg');
    const sky = [...map.querySelectorAll('[data-star-layer]')];
    assert.deepEqual(sky.map(layer => layer.dataset.starLayer), ['far', 'near']);
    for (const [layer, count] of [[sky[0],124], [sky[1],46]]) {
      const paints = [...layer.querySelectorAll('.orbital-stellar-ink')];
      assert(paints.length < count / 2);
      assert.equal(paints.reduce((total, paint) => total + paint.getAttribute('d').split('M').length - 1, 0), count);
      assert(new Set(paints.map(paint => paint.style.getPropertyValue('--stellar-dark'))).size > 1);
    }
    assert.equal(map.querySelector('.orbital-system-viewport').dataset.celestialMotion,'paused');
    const article=ui.host.querySelector('.rule-article');
    assert.equal(map.dataset.sceneMode,'exploration');
    assert.equal(map.dataset.planetCount,'5');
    assert.equal(map.dataset.moonCount,'3');
    assert.equal(world.querySelectorAll('[data-body-kind="planet"]').length,5);
    assert(ui.host.querySelector('.rules-layout > .rule-index'));
    assert(article.hasAttribute('inert'));
    await selectBody(map,'character');
    const planet=map.querySelector('[data-world-body="character"]');
    await selectBody(map,'attributes');
    assert.equal(window.location.hash,'#regras/ab10/topico/attributes/orbita');
    assert.equal(map.dataset.sceneMode,'focus');
    assert.equal(planet,map.querySelector('[data-world-body="character"]'));
    assert.equal(world,map.querySelector('.orbital-world-svg'));
    assert.deepEqual([...map.querySelectorAll('[data-star-layer]')],sky);
    assert.equal(map.querySelector('[data-body-kind="moon"][aria-current]').dataset.worldBody,'attributes');
    assert.equal(map.querySelector('.orbital-system-viewport').dataset.cameraMotion,undefined);
    assert.equal(ui.host.querySelector('.rule-tree [aria-current="page"]').textContent,'Atributos');
    await clickButton(map,'Ler tópico');
    assert.equal(window.location.hash,'#regras/ab10/topico/attributes');
    assert.equal(article.querySelector('h2').textContent,'Atributos');
    assert(!article.hasAttribute('inert'));
    assert(map.hasAttribute('inert'));
    await waitFor(()=>document.activeElement===article);

    await act(async()=>window.history.back());
    await waitFor(()=>map.dataset.sceneMode==='focus');
    assert.equal(map.dataset.celestialBody,'attributes');
    await act(async()=>window.history.forward());
    await waitFor(()=>map.dataset.sceneMode==='reading');
    await clickButton(article,'Voltar à órbita');
    assert.equal(map.dataset.sceneMode,'focus');
    assert.equal(map.dataset.celestialBody,'attributes');
  } finally {await ui.close();await preferences({motionReduced:false});}
});

test('Âncoras profundas, links e índice hierárquico funcionam no modo Clássico', async () => {
  const book=await prepareBook();
  const ui=await start(ruleRoute(book.id,'primeiro'),'classic');
  try {
    const link=ui.host.querySelector('.rule-internal-link');
    assert.equal(link.getAttribute('href'),ruleRoute(book.id,'neto','dados-finais'));
    await act(async()=>link.click());
    assert.equal(window.location.hash,ruleRoute(book.id,'neto','dados-finais'));
    assert.equal(document.activeElement?.getAttribute('data-rule-anchor'),'dados-finais');
    assert.equal(ui.host.querySelectorAll('.ruleset-chapter-path button').length,3);
    assert.equal(ui.host.querySelector('.orbital-system-scene'),null);
  } finally {await ui.close();}
});

test('Movimento reduzido ou aba oculta encerram o percurso sem alterar a rota', async () => {
  sessionStorage.clear();
  await preferences({motionReduced:false});
  const descriptor=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'clientWidth');
  const visibility=Object.getOwnPropertyDescriptor(document,'hidden');
  Object.defineProperty(HTMLElement.prototype,'clientWidth',{configurable:true,get(){
    return this.classList.contains('orbital-system-viewport')?900:0;
  }});
  const ui=await start('#regras/ab10/topico/character/orbita');
  try {
    const map=ui.host.querySelector('.orbital-system-scene');
    await selectBody(map,'welcome');
    const viewport=map.querySelector('.orbital-system-viewport');
    assert.equal(viewport.dataset.cameraMotion,'jump');
    await preferences({motionReduced:true});
    assert.equal(viewport.dataset.cameraMotion,undefined);
    assert.equal(map.dataset.celestialBody,'welcome');
    assert.equal(window.location.hash,'#regras/ab10/topico/welcome/orbita');
    await preferences({motionReduced:false});
    assert.equal(viewport.dataset.cameraMotion,undefined);
    await selectBody(map,'character');
    assert.equal(viewport.dataset.cameraMotion,'jump');
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    await act(async()=>document.dispatchEvent(new Event('visibilitychange')));
    assert.equal(viewport.dataset.cameraMotion,undefined);
    assert.equal(map.dataset.celestialBody,'character');
    assert.equal(window.location.hash,'#regras/ab10/topico/character/orbita');
  } finally {
    await ui.close();
    if(visibility)Object.defineProperty(document,'hidden',visibility);
    else delete document.hidden;
    if(descriptor)Object.defineProperty(HTMLElement.prototype,'clientWidth',descriptor);
    else delete HTMLElement.prototype.clientWidth;
  }
});

test('O botão Voltar protege o rascunho e conserva a entrada anterior do histórico', async () => {
  const book=await prepareBook();
  for(const key of ['Node','DOMParser'])Object.defineProperty(globalThis,key,{configurable:true,value:window[key]});
  const ui=await start(ruleRoute(book.id,'primeiro'));
  try {
    await clickButton(ui.host.querySelector('.ruleset-chapter-path'),'Planeta de regras');
    await clickButton(ui.host.querySelector('.rule-tree'),'Subseção intermediária');
    await clickButton(ui.host,'Editar tópico');
    const status=ui.host.querySelector('select[aria-label="Estado do conteúdo"]');
    await act(async()=>{status.value='test';status.dispatchEvent(new Event('change',{bubbles:true}));});
    await act(async()=>window.history.back());
    await waitFor(()=>ui.host.textContent.includes('Salve ou cancele a edição antes de sair de Sistema.'));
    await waitFor(()=>window.location.hash===ruleRoute(book.id,'filho'));
    assert.equal(status.value,'test');
    assert(ui.host.contains(status));
    const unload=new Event('beforeunload',{cancelable:true});
    window.dispatchEvent(unload);
    assert(unload.defaultPrevented);
    await clickButton(ui.host,'Cancelar');
    await act(async()=>window.history.back());
    await waitFor(()=>window.location.hash===ruleRoute(book.id,'primeiro'));
    assert.equal(ui.host.querySelector('.rule-article h2').textContent,'Planeta de regras');
  } finally {await ui.close();}
});

test('Catálogo técnico abre a ficha diretamente e PDFs e Agenda conservam os controles', async () => {
  sessionStorage.clear();
  const ui=await start('#inicio');
  const character=bindSheetToRulebook(makeSheet('Personagem de teste',''),makeAB10Rulebook());
  try {
    await clickButton(nav(ui.host),'Ficha');
    const input=ui.host.querySelector('input[aria-label="Selecionar arquivo de ficha"]');
    Object.defineProperty(input,'files',{configurable:true,value:[new File([JSON.stringify(character)],'orbital.json',{type:'application/json'})]});
    await act(async()=>input.dispatchEvent(new Event('change',{bubbles:true})));
    await waitFor(()=>ui.host.querySelector('.sheet-map'));
    await clickButton(nav(ui.host),'Ficha');
    const record=ui.host.querySelector('.orbital-character-record');
    assert(record.textContent.includes('AB10 — Absolute 10'));
    await clickButton(ui.host,'Abrir ficha de Personagem de teste');
    await waitFor(()=>ui.host.querySelector('.sheet-map'));
    assert.match(window.location.hash, /^#ficha\/personagem\//);

    await preferences({motionReduced:true});
    await clickButton(nav(ui.host),'PDFs');
    assert.equal(window.location.hash,'#pdfs');
    assert.equal(ui.host.querySelector('.comet-environment').getAttribute('aria-hidden'),'true');
    assert.equal(ui.host.querySelector('.comet-environment').dataset.cometMotion,'reduced');
    assert(ui.host.querySelector('[aria-label="Buscar PDFs"]'));
    await clickButton(nav(ui.host),'Início');
    await clickButton(ui.host.querySelector('.orbital-navigation'),'Agenda');
    assert.equal(window.location.hash,'#agenda');
    assert(ui.host.textContent.includes('Agenda de RPG'));
  } finally {await ui.close();await preferences({motionReduced:false});}
});

test('O fundo retorna do planeta e da lua pela rota do mapa, sem confundir gestos ou controles', async () => {
  sessionStorage.clear();
  await preferences({motionReduced:true});
  const ui=await start('#regras/ab10');
  const pointer=(target,type,{id=1,x=100,y=100,pointerType='mouse',primary=true}={})=>{
    const event=new MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:x,clientY:y});
    Object.defineProperties(event,{pointerId:{value:id},pointerType:{value:pointerType},isPrimary:{value:primary}});
    target.dispatchEvent(event);
  };
  try {
    const scene=ui.host.querySelector('.orbital-system-scene');
    const sky=scene.querySelector('.orbital-world-svg');
    const body=id=>scene.querySelector('[data-world-body="'+id+'"] .orbital-body-hit');
    const press=(start=sky,end=start,opts={})=>act(async()=>{
      pointer(start,'pointerdown',opts);
      pointer(end,'pointerup',opts);
    });

    await press();
    assert.equal(window.location.hash,'#regras/ab10');
    await selectBody(scene,'character');
    const planetHash=window.location.hash;
    for(const target of [body('character'),body('attributes'),scene.querySelector('.orbital-map-star circle'),
      scene.querySelector('.orbital-system-caption h2'),scene.querySelector('.orbital-map-actions button'),
      ui.host.querySelector('.rule-index button')]){
      assert(target);
      await press(target);
      assert.equal(window.location.hash,planetHash);
    }
    await press(sky,body('attributes'));
    await press(body('character'),sky);
    await act(async()=>{
      pointer(sky,'pointerdown');
      pointer(sky,'pointermove',{x:140});
      pointer(sky,'pointerup');
    });
    assert.equal(window.location.hash,planetHash);
    await act(async()=>{
      pointer(sky,'pointerdown',{pointerType:'touch'});
      pointer(sky,'pointerdown',{id:2,pointerType:'touch',primary:false});
      pointer(sky,'pointerup',{id:2,pointerType:'touch',primary:false});
      pointer(sky,'pointerup',{pointerType:'touch'});
    });
    assert.equal(window.location.hash,planetHash);
    await act(async()=>{
      pointer(sky,'pointerdown',{pointerType:'touch'});
      pointer(sky,'pointercancel',{pointerType:'touch'});
      pointer(sky,'pointerup',{pointerType:'touch'});
    });
    assert.equal(window.location.hash,planetHash);

    await press();
    assert.equal(scene.dataset.sceneMode,'exploration');
    assert.equal(window.location.hash,'#regras/ab10');
    await act(async()=>window.history.back());
    await waitFor(()=>window.location.hash===planetHash);
    await waitFor(()=>scene.dataset.celestialBody==='character');
    await selectBody(scene,'attributes');
    await press(sky,sky,{pointerType:'touch'});
    assert.equal(window.location.hash,'#regras/ab10');
    assert.equal(scene.dataset.sceneMode,'exploration');
    assert.equal(scene.querySelector('.orbital-system-viewport').dataset.cameraMotion,undefined);
    await waitFor(()=>document.activeElement===scene.querySelector('h2'));
  } finally {await ui.close();await preferences({motionReduced:false});}
});

test('A volta dos PDFs percorre a chegada em sentido inverso com as mesmas camadas, e o histórico fica direto', async () => {
  sessionStorage.clear();
  await preferences({motionReduced:false});
  const nativeAnimate = Element.prototype.animate;
  const nativeCanvas = window.HTMLCanvasElement.prototype.getContext;
  const nativeCanvasType = Object.getOwnPropertyDescriptor(window, 'CanvasRenderingContext2D');
  const nativeDpr = Object.getOwnPropertyDescriptor(globalThis, 'devicePixelRatio');
  const nativeFrame = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
  const cancelFrame = Object.getOwnPropertyDescriptor(globalThis, "cancelAnimationFrame");
  const nativeBounds = Element.prototype.getBoundingClientRect;
  const disk = new window.DOMRect(70, 92, 680, 680);
  const timings = [];
  Element.prototype.getBoundingClientRect = function() {
    return this.classList.contains('orbital-art') ? disk : nativeBounds.call(this);
  };
  Element.prototype.animate = function(frames, options) {
    const animation = {pause(){this.paused=true;},play(){this.paused=false;},
      finish(){},cancel(){}};
    timings.push({element:this, frames, duration:options.duration, animation});
    return animation;
  };
  Object.defineProperty(globalThis, 'devicePixelRatio', {value:1, configurable:true});
  Object.defineProperty(window, 'CanvasRenderingContext2D', {value:class {}, configurable:true});
  window.HTMLCanvasElement.prototype.getContext = function(kind) {
    if (kind !== '2d') return null;
    return new Proxy({}, {get(_state, key) {
      if (key === 'createRadialGradient') return () => ({addColorStop(){}});
      if (key === 'createImageData') return (w,h) => ({data:new Uint8ClampedArray(w*h*4)});
      return () => {};
    }});
  };
  try {
    const ui = await start('#inicio');
    try {
      const galaxy = ui.host.querySelector('.orbital-shared-galaxy');
      const home = ui.host.querySelector('.orbital-stage-home');
      home.getBoundingClientRect = () => ({left:18,top:70,width:1000,height:700});
      await clickButton(nav(ui.host), 'PDFs');
      const comet = ui.host.querySelector('.comet-environment');
      const content = ui.host.querySelector('.orbital-pdf-content');
      const workspace = ui.host.querySelector('.orbital-workspace-universe');
      assert.equal(ui.host.querySelector('.orbital-shared-galaxy'), galaxy);
      assert.equal(workspace.dataset.inFlight,'forward');
      assert.equal(workspace.style.getPropertyValue('--workspace-flight-opacity'),'0.0000');
      assert.equal(window.location.hash, '#pdfs');
      assert.equal(ui.host.querySelector('.orbital-flight').dataset.flightTarget, 'pdfs');
      assert(content.hasAttribute('inert'));
      assert.equal(comet.dataset.cometFlight, 'true');
      const skip = ui.host.querySelector('.orbital-flight-skip');
      assert.equal(document.activeElement, skip);
      assert(timings.some(t => t.element === content && t.duration === 4100));
      await clickButton(ui.host,'Pular viagem');
      assert.equal(ui.host.querySelector('.comet-environment'), comet);
      assert.equal(ui.host.querySelector('.orbital-pdf-content'), content);
      assert(!content.hasAttribute('inert'));
      assert(!workspace.hasAttribute('data-in-flight'));
      assert.equal(workspace.style.getPropertyValue('--workspace-flight-opacity'),'');
      await waitFor(()=>document.activeElement===content.querySelector('h1'));
      const settledComet = new window.DOMRect(8, 34, 1000, 550);
      comet.getBoundingClientRect = () => settledComet;
      workspace.getBoundingClientRect = () => new window.DOMRect(0, 78, 1000, 660);
      content.getBoundingClientRect = () => new window.DOMRect(18, 110, 964, 545);
      const queued = new Map();
      let frameId = 1_000_000;
      Object.defineProperty(globalThis, "requestAnimationFrame", {configurable:true,value:callback => {
        queued.set(++frameId, callback);
        return frameId;
      }});
      Object.defineProperty(globalThis, "cancelAnimationFrame", {configurable:true,value:id => {
        if (id > 1_000_000) queued.delete(id);
        else cancelFrame.value(id);
      }});
      await clickButton(ui.host,'Voltar ao ANTROPOLOGO');
      assert.equal(window.location.hash, '#inicio');
      assert.equal(ui.host.querySelector('.orbital-flight')?.dataset.direction, 'return');
      assert.equal(ui.host.querySelector('.orbital-workspace-universe'),workspace);
      assert.equal(ui.host.querySelector('.orbital-shared-galaxy'), galaxy);
      assert.equal(ui.host.querySelectorAll('[data-galaxy-surface=canvas2d]').length, 1);
      assert.equal(workspace.dataset.inFlight,'return');
      assert.equal(workspace.style.top,'78px');
      assert.equal(workspace.style.getPropertyValue('--workspace-flight-opacity'),'1.0000');
      assert.equal(ui.host.querySelector('.comet-environment'), comet);
      assert.deepEqual([comet.style.left, comet.style.top, comet.style.width, comet.style.height], ['8px','34px','1000px','550px']);
      assert.deepEqual([content.style.left, content.style.top, content.style.width, content.style.height], ['18px','110px','964px','545px']);
      const stage = ui.host.querySelector('.orbital-flight');
      const sky = stage.querySelector('.orbital-flight-sky');
      const beacon = stage.querySelector('.orbital-flight-beacon');
      const returnAnimations = timings.filter(t => t.duration === 3400);
      const clock = returnAnimations.find(t => t.element === sky && t.frames.length === 0).animation;
      assert.equal(clock.paused, false);
      const sceneAnimations = returnAnimations.filter(t => t.animation !== clock).map(t => t.animation);
      assert(sceneAnimations.every(animation => animation.paused && animation.currentTime === 0));
      assert.equal(comet.style.transform, 'translate3d(0.00px,0.00px,0) scale(1.00000)');
      assert.equal(Number(comet.style.opacity), 1);
      assert.equal(Number(beacon.style.opacity), 0);

      const landing = cometScreenHead(settledComet);
      const anchor = galacticDestination(pdfFlightSeed);
      let lastHeadDistance = 0;
      for (const progress of [.98, .83, .74, .58, .48, .36, .06]) {
        const elapsed = (1 - progress) * 3400;
        const callbacks = [...queued.values()];
        queued.clear();
        assert(callbacks.length > 0, 'o quadro de retorno foi agendado');
        await act(async()=>callbacks.forEach(callback => callback(clock.startTime + elapsed)));
        const pursuit = cometPursuitAt(progress);
        const skyOpacity = Number(workspace.style.getPropertyValue('--workspace-flight-opacity'));
        if (progress > .945) assert(skyOpacity > 0 && skyOpacity < 1);
        else assert.equal(skyOpacity,0);
        assert(sceneAnimations.every(animation => animation.paused && Math.abs(animation.currentTime - elapsed) < .01));
        const camera = galacticCamera(disk, anchor, landing, progress, 'pdfs');
        const focus = projectWorld(camera, [0, 0, 0], true);
        const translation = (x,y) => `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
        assert.equal(comet.style.transform, `${translation(focus.x - landing.x, focus.y - landing.y)} scale(${pursuit.cometScale.toFixed(5)})`);
        assert.equal(Number(comet.style.opacity), Number(pursuit.reveal.toFixed(4)));
        assert.equal(beacon.dataset.pursuit, String(pursuit.glow > 0));
        const scale = pursuit.glow > 0 ? pursuit.glowScale : 1;
        assert.equal(beacon.style.transform, `${translation(focus.x, focus.y)} scale(${scale.toFixed(3)})`);
        assert.equal(Number(beacon.style.opacity), Number((pursuit.glow * .9).toFixed(3)));
        if (pursuit.glow > 0) {
          const behind = projectWorld(galacticCamera(disk, anchor, landing, progress - .016, 'pdfs'), [0, 0, 0], true);
          const angle = Math.atan2(focus.y - behind.y, focus.x - behind.x);
          assert(Math.abs(parseFloat(beacon.style.getPropertyValue('--comet-wake-angle')) - angle) < .000001);
          assert.equal(beacon.style.getPropertyValue('--comet-wake-length'), pursuit.wakeLength.toFixed(3));
        }
        const distance = Math.hypot(focus.x - landing.x, focus.y - landing.y);
        assert(distance >= lastHeadDistance, 'o alvo se afasta em direção ao disco');
        lastHeadDistance = distance;
      }
      await act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})));
      assert(!ui.host.querySelector('.comet-environment'));
      assert(!ui.host.querySelector('.orbital-workspace-universe'));
      assert(!ui.host.querySelector('.orbital-flight'));
      await act(async()=>window.history.back());
      await waitFor(()=>ui.host.querySelector('.orbital-pdf-content'));
      assert.equal(window.location.hash, '#pdfs');
      assert(!ui.host.querySelector('.orbital-flight'));
      await act(async()=>window.history.forward());
      await waitFor(()=>ui.host.querySelector('.orbital-home'));
      assert.equal(window.location.hash, '#inicio');
      assert(!ui.host.querySelector('.orbital-flight'));
      await preferences({motionReduced:true});
      await clickButton(nav(ui.host), 'PDFs');
      assert.equal(window.location.hash, '#pdfs');
      assert(!ui.host.querySelector('.orbital-flight'));
      await clickButton(ui.host, 'Voltar ao ANTROPOLOGO');
      assert.equal(window.location.hash, '#inicio');
      assert(!ui.host.querySelector('.orbital-flight'));
    } finally { await ui.close(); }
  } finally {
    Object.defineProperty(globalThis, "requestAnimationFrame", nativeFrame);
    Object.defineProperty(globalThis, "cancelAnimationFrame", cancelFrame);
    Element.prototype.getBoundingClientRect = nativeBounds;
    if (nativeAnimate) Element.prototype.animate=nativeAnimate;
    else delete Element.prototype.animate;
    window.HTMLCanvasElement.prototype.getContext=nativeCanvas;
    if (nativeCanvasType) Object.defineProperty(window,'CanvasRenderingContext2D',nativeCanvasType);
    else delete window.CanvasRenderingContext2D;
    if (nativeDpr) Object.defineProperty(globalThis,'devicePixelRatio',nativeDpr);
    else delete globalThis.devicePixelRatio;
    await preferences({motionReduced:false});
  }
});
