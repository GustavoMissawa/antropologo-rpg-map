import { cometParticles, cometSeed, cometSky, cometSkyOpacity, cometStarlight, cometVents, type CometFrame, type CometRenderer } from './comet-frame';
import { createOrbitalNoise, orbitalRandom, smoothUnit } from './orbital-noise';
import { stellarBrightness, stellarCssColor, stellarSprites, stellarTone, stellarTwinkle } from './stellar-light';

const nucleusNoise = createOrbitalNoise(cometSeed ^ 0x8aad674e);

function paintNucleus(ctx: CanvasRenderingContext2D, radius: number) {
  const side = Math.ceil(Math.min(112,Math.max(40,radius*2.58)));
  ctx.canvas.width = ctx.canvas.height = side;
  const image = ctx.createImageData(side,side);
  const noise = nucleusNoise;
  for (let row=0;row<side;row++) {
    for (let col=0;col<side;col++) {
      const x = ((col+.5)/side-.5)*2.58, y = (.5-(row+.5)/side)*2.58;
      const px = (x*.969+y*.247)*.91, py = (y*.969-x*.247)*1.13;
      const angle = Math.atan2(py,px);
      const edge = .81+.13*Math.sin(angle*3+.86)+.066*Math.cos(angle*5-.24)
        + .078*(noise(Math.cos(angle)*4.6+24,Math.sin(angle)*4.6+24)*2-1);
      const distance = Math.hypot(px,py)/edge;
      if (distance>=1.04) continue;
      const terrain = noise(px*5.5+17,py*5.5+17)*.67 + noise(px*11.3,py*11.3)*.33;
      const u = px*10.8+2.7*terrain, v = py*10.8+2.7*terrain;
      const relief = noise(u,v);
      const nx = x/edge - .85*(noise(u+.36,v)-relief);
      const ny = y/edge - .85*(noise(u,v+.36)-relief);
      const nz = Math.sqrt(Math.max(.025,1-distance*distance));
      const normal = Math.hypot(nx,ny,nz);
      const lit = smoothUnit(((nx*.69+ny*.51+nz*.54)/normal+.12)/1.08);
      const veins = noise(px*4.7+9,py*4.7+9)*.73;
      const grain = noise(px*29,py*29);
      const pockets = .49*Math.exp(-8.41*((px-.30)**2+(py-.44)**2))
        + .37*Math.exp(-16.81*((px-.49)**2+(py+.32)**2));
      const ice = smoothUnit((.59*terrain+.34*relief+pockets-.65)/.19)*.90;
      const illumination = .31+lit*(.87+.33*terrain);
      const dark = (1-ice)*illumination;
      const frost = ice*(.48+.61*lit);
      const glint = ice * Math.max(0,(nx*.41+ny*.31+nz*.86)/normal)**8 * (.14+.38*grain);
      const texture = lit*relief*.52*(1-ice), grit = (grain-.49)*.122*(1-ice);
      const i = (row*side+col)*4;
      image.data[i] = 255*((.16+.23*veins)*dark+.22*texture+grit+.39*frost+.62*glint);
      image.data[i+1] = 255*((.19+.10*veins)*dark+.24*texture+grit+.60*frost+.82*glint);
      image.data[i+2] = 255*(.24*dark+.27*texture+grit+.66*frost+.91*glint);
      image.data[i+3] = 250*(1-smoothUnit((distance-.91)/.13));
    }
  }
  ctx.putImageData(image,0,0);
}

function diffuse(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(width,height);
  const paint = ctx.createRadialGradient(0,0,0,0,0,1);
  paint.addColorStop(0,color);
  paint.addColorStop(1,'transparent');
  ctx.fillStyle = paint;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

/** Draw the still body once per size/palette. The sky uses the same flight clock. */
function paintBody(ctx: CanvasRenderingContext2D, frame: CometFrame, light: boolean, nucleus: HTMLCanvasElement) {
  const random = orbitalRandom(cometSeed ^ 0x76520ae2);
  const r = frame.radius * frame.height;
  const reach = frame.tail * frame.height;
  ctx.clearRect(0,0,frame.width,frame.drawHeight);
  ctx.save();
  toHead(ctx,frame);
  for (let i=0;i<144;i++) {
    const t = i/147, fan = Math.sqrt(t+.018);
    const dust = i % 3 !== 0;
    const bend = dust ? 4*t*t-.55*Math.sin(3.6*t) : 1.27*t*t-.38*Math.sin(5*t);
    const y = bend + (random()-.5)*(dust?5.4:3.8)*fan;
    const fold = .30+.70*nucleusNoise(t*8+i%3,2.6*y);
    ctx.globalAlpha = (.26+.56*random()) * fold * (light?.76:1) * (1-smoothUnit((t-.20)/.80));
    const color = dust ? (light?'#aa7d8556':'#c595745e') : (light?'#4c82ab74':'#76b9d277');
    diffuse(ctx,-t*reach,y*r,r*(.98+1.68*fan),r*(.64+fan*(dust?1.84:1.22)),color);
  }
  ctx.globalAlpha = 1;
  diffuse(ctx,r*.18,-r*.08,r*4.25,r*3.05,light?'#689dc35c':'#75b9da57');
  diffuse(ctx,-r*.38,r*.06,r*2.65,r*1.56,light?'#547eab53':'#9bd8ea64');
  for (const [i,[x,y]] of cometVents.entries()) {
    const direction = i===0 ? -.35 : .86;
    for (let d=0;d<5;d++) {
      const reach = (d+1)*.31;
      diffuse(ctx,(x+direction*reach)*r,(-y+(i===0?-.91:.51)*reach)*r,
        r*(.19+.24*reach),r*(.28+.39*reach),light?'#466e8f27':'#a8dcdf2a');
    }
  }
  ctx.drawImage(nucleus,-1.29*r,-1.29*r,2.58*r,2.58*r);
  ctx.restore();
}

export function createCometCanvas(canvas: HTMLCanvasElement): CometRenderer | null {
  const ctx = canvas.getContext('2d');
  const body = document.createElement('canvas');
  const art = body.getContext('2d');
  const core = document.createElement('canvas');
  const surface = core.getContext('2d');
  const wisps = document.createElement('canvas');
  const pigment = wisps.getContext('2d');
  if (!ctx || !art || !surface || !pigment) return null;
  wisps.width = 96;
  wisps.height = 48;
  let frame: CometFrame, needsBody = true, lastLight: boolean;
  const seeds = cometParticles(153);
  const sprite = stellarSprites(canvas.ownerDocument);
  const paints = [false, true].map(light => Array.from({length: 6}, (_, tone) => ({
    stamp: sprite(tone, light), ink: stellarCssColor(tone, light),
  })));
  const stars = Array.from({length: seeds.length / 4}, (_, i) => {
    const offset = i * 4;
    const brightness = stellarBrightness(seeds[offset]);
    const tone = stellarTone(seeds[offset + 2]);
    return {
      tone,
      radius: cometStarlight.radius + seeds[offset + 3]*cometStarlight.depthRadius + brightness*cometStarlight.highlight,
      alpha: (cometStarlight.opacity+cometStarlight.brightness*brightness) *
        (cometStarlight.distanceOpacity+cometStarlight.depthOpacity*seeds[offset+3]),
    };
  });
  return {
    kind:'canvas',
    resize(next) {
      frame = next;
      const scale = Math.min(.82,frame.scale);
      canvas.width = body.width = Math.max(1,Math.floor(frame.width*scale));
      canvas.height = body.height = Math.max(1,Math.floor(frame.drawHeight*scale));
      ctx.setTransform(scale,0,0,scale,0,0);
      art.setTransform(scale,0,0,scale,0,0);
      paintNucleus(surface,frame.radius*frame.height);
      needsBody = true;
    },
    draw(seconds,light) {
      if (needsBody || light!==lastLight) {
        paintBody(art,frame,light,core);
        pigment.clearRect(0,0,96,48);
        diffuse(pigment,24,24,24,24,light?'#4e80ac94':'#83b8d08c');
        diffuse(pigment,72,24,24,24,light?'#a8798d78':'#d1a4826b');
        needsBody = false;
        lastLight = light;
      }
      ctx.clearRect(0,0,frame.width,frame.drawHeight);
      const count = frame.compact ? 102 : 153;
      const starlight = paints[Number(light)];
      for (let i=0;i<count;i++) {
        const offset = i*4;
        const a=seeds[offset],b=seeds[offset+1],c=seeds[offset+2],depth=seeds[offset+3];
        if (depth===3) continue;
        const t = (c+seconds*(cometSky.speed+cometSky.speedDepth*depth+cometSky.speedNear*depth*depth))%1;
        const z = cometSky.farZ - (cometSky.farZ-cometSky.nearZ)*t - cometSky.separation*depth;
        const drift = t*(cometSky.drift+cometSky.driftDepth*depth);
        const px = (2*a-1)*cometSky.spreadX/z - drift*frame.axis[0];
        const py = (2*b-1)*cometSky.spreadY/z - drift*frame.axis[1]*frame.aspect;
        const edge = 1-Math.max(Math.abs(px), Math.abs(py));
        if (edge<=0) continue;
        const x = (1+px)*frame.width/2, y = (1-py)*frame.height/2;
        const growth = .71+.54*t;
        const star = stars[i];
        const paint = starlight[star.tone];
        const radius = star.radius*growth;
        ctx.globalAlpha = star.alpha *
          smoothUnit(Math.min(t/.16,(1-t)/.22))*smoothUnit(edge/cometSky.edge)*cometSkyOpacity(y/frame.height)*stellarTwinkle(seconds,c);
        ctx.drawImage(paint.stamp, x-radius, y-radius, radius*2, radius*2);
        if (depth===2) {
          ctx.strokeStyle = paint.ink;
          ctx.globalAlpha *= .28;
          ctx.lineWidth = radius*.55;
          ctx.beginPath();
          ctx.moveTo(x,y);
          const reach = (2+4.5*b)*growth;
          ctx.lineTo(x+reach*frame.axis[0],y-reach*frame.axis[1]);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(body,0,0,frame.width,frame.drawHeight);
      paintFlow(ctx,frame,seconds,seeds,wisps,light);
    },
    destroy() { canvas.width=canvas.height=body.width=body.height=core.width=core.height=wisps.width=wisps.height=1; },
  };
}

function toHead(ctx: CanvasRenderingContext2D, frame: CometFrame) {
  ctx.translate(frame.head[0]*frame.width,(1-frame.head[1])*frame.height);
  ctx.rotate(-Math.atan2(frame.axis[1],frame.axis[0]));
}

function paintFlow(ctx: CanvasRenderingContext2D, frame: CometFrame, seconds: number,
  seeds: Float32Array, wisps: HTMLCanvasElement, light: boolean) {
  const r = frame.radius * frame.height, reach = frame.tail * frame.height;
  ctx.save();
  toHead(ctx,frame);
  for (let i=0;i<(frame.compact?13:20);i++) {
    const a=seeds[i*4], b=seeds[i*4+1], start=seeds[i*4+2];
    const dust = i%3===0;
    const age = (start+seconds*(dust?.115:.19))%1;
    const t = .048+age*(.62+.32*b), spread = Math.sqrt(t);
    const bend = dust ? 4*t*t-.55*Math.sin(3.6*t) : 1.27*t*t-.38*Math.sin(5*t);
    const wave = (.48*Math.sin(t*12-seconds*.8+a*6) + (b-.5)*4.4)*spread;
    const width = r*(.82 + spread*(1.8 + 2*a)), height = r*(.52 + spread*(dust?1.35:.87));
    const cross = (bend+wave)*r;
    ctx.globalAlpha = (.25+.33*b)*smoothUnit(Math.min(age/.13,(1-age)/.45));
    ctx.drawImage(wisps,dust?48:0,0,48,48,-reach*t-width,cross-height,width*2,height*2);
  }
  ctx.fillStyle = light?'#7386ae':'#d4bbad';
  for (let i=0;i<(frame.compact?15:25);i++) {
    const a=seeds[i*4],b=seeds[i*4+1],p=(seeds[i*4+2]+seconds*(.14+a*.09))%1;
    const t = .042+p*(.37+.47*b), falloff = .28+.44*a;
    const cross = r*(3.0*t*t+(b-.53)*4.3*Math.sqrt(t)+.42*Math.sin(t*12.2+a*8.3-p));
    ctx.globalAlpha = falloff*smoothUnit(Math.min(p/.16,(1-p)/.38));
    ctx.beginPath();
    ctx.arc(-reach*t,cross,.46+b*.74,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
}
