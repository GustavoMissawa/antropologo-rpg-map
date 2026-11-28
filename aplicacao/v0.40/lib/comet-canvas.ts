import { cometParticles, cometSeed, type CometFrame, type CometRenderer } from './comet-frame';
import { orbitalRandom } from './orbital-noise';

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
function paintBody(ctx: CanvasRenderingContext2D, frame: CometFrame, light: boolean) {
  const random = orbitalRandom(cometSeed ^ 0x76520ae2);
  const r = frame.radius * frame.height;
  const reach = frame.tail * frame.height;
  const px = frame.head[0]*frame.width, py = (1-frame.head[1])*frame.height;
  ctx.clearRect(0,0,frame.width,frame.height);
  ctx.save();
  ctx.translate(px,py);
  ctx.rotate(-Math.atan2(frame.axis[1],frame.axis[0]));
  for (let i=0;i<154;i++) {
    const t = i/155, fan = Math.sqrt(t);
    const dust = i % 3 !== 0;
    const y = (dust ? 3.8 : 1.12)*t*t + (random()-.5)*(dust?4.7:2.3)*fan;
    ctx.globalAlpha = (.30 + .70*random()) * (1-t*t);
    const color = dust ? (light?'#b488a42b':'#d6a58131') : (light?'#4a87c450':'#77c9e451');
    diffuse(ctx,-t*reach,y*r,r*(.72+1.55*fan),r*(.45+fan*(dust?1.27:.93)),color);
  }
  ctx.globalAlpha = 1;
  diffuse(ctx,r*.30,0,r*4.6,r*3.45,light?'#6999c663':'#77c6ee5d');
  diffuse(ctx,r*.52,-r*.12,r*1.72,r*1.49,light?'#579bd073':'#a0deef5d');
  ctx.beginPath();
  for (let i=0;i<29;i++) {
    const angle = i*Math.PI*2/29;
    const edge = r*(.81+.13*Math.sin(angle*3+.86)+.065*Math.cos(angle*5-.24)+.078*(random()-.5));
    const x = Math.cos(angle)*edge*1.09, y = Math.sin(angle)*edge*.89;
    if (i===0) ctx.moveTo(x,y);
    else ctx.lineTo(x,y);
  }
  ctx.closePath();
  const rock = ctx.createLinearGradient(r*.85,-r*.68,-r*.62,r*.56);
  rock.addColorStop(0,'#d6e7ed');
  rock.addColorStop(.28,'#8596aa');
  rock.addColorStop(.66,'#39465c');
  rock.addColorStop(1,'#151c2b');
  ctx.fillStyle = rock;
  ctx.fill();
  ctx.clip();
  for (let i=0;i<68;i++) {
    const x = (random()-.5)*r*2, y = (random()-.5)*r*2;
    const rim = (x-y*.72)>r*.17;
    diffuse(ctx,x,y,r*(.022+.18*random()),r*(.03+.15*random()),
      rim && i%3!==0?'#d5edf19e':'#080c1a64');
  }
  ctx.restore();
}

export function createCometCanvas(canvas: HTMLCanvasElement): CometRenderer | null {
  const ctx = canvas.getContext('2d');
  const body = document.createElement('canvas');
  const art = body.getContext('2d');
  if (!ctx || !art) return null;
  let frame: CometFrame, needsBody = true, lastLight: boolean;
  let ionFade: CanvasGradient, dustFade: CanvasGradient;
  const seeds = cometParticles(153);
  return {
    kind:'canvas',
    resize(next) {
      frame = next;
      const scale = Math.min(.82,frame.scale);
      canvas.width = body.width = Math.max(1,Math.floor(frame.width*scale));
      canvas.height = body.height = Math.max(1,Math.floor(frame.height*scale));
      ctx.setTransform(scale,0,0,scale,0,0);
      art.setTransform(scale,0,0,scale,0,0);
      needsBody = true;
    },
    draw(seconds,light) {
      if (needsBody || light!==lastLight) {
        paintBody(art,frame,light);
        const reach = frame.tail*frame.height;
        ctx.save();
        toHead(ctx,frame);
        ionFade = ctx.createLinearGradient(0,0,-reach,0);
        ionFade.addColorStop(0,'transparent');
        ionFade.addColorStop(.15,light?'#5c9ad27a':'#abe7ee89');
        ionFade.addColorStop(.48,light?'#5989c44d':'#5b9ddc63');
        ionFade.addColorStop(1,'transparent');
        dustFade = ctx.createLinearGradient(0,0,-reach*.91,0);
        dustFade.addColorStop(0,'transparent');
        dustFade.addColorStop(.17,light?'#a27f9c70':'#ddab7f75');
        dustFade.addColorStop(.50,light?'#a27f9c45':'#b5858c56');
        dustFade.addColorStop(1,'transparent');
        ctx.restore();
        needsBody = false;
        lastLight = light;
      }
      ctx.clearRect(0,0,frame.width,frame.height);
      ctx.fillStyle = light?'#344f79':'#c6dff5';
      ctx.strokeStyle = ctx.fillStyle;
      const count = frame.compact ? 102 : 153;
      for (let i=0;i<count;i++) {
        const offset = i*4;
        const a=seeds[offset],b=seeds[offset+1],c=seeds[offset+2],depth=seeds[offset+3];
        if (depth===3) continue;
        const t = (c + seconds*(.028+.057*depth+.024*depth*depth)) % 1;
        const z = (2.75-.47*depth) - 1.21*t;
        const shift = t*(.4+.38*depth);
        const x = (1 + (2*a-1)*3.38/z-shift*frame.axis[0])*frame.width/2;
        const y = (1 - (2*b-1)*3.08/z+shift*frame.axis[1]*frame.aspect)*frame.height/2;
        ctx.globalAlpha = (.32+.51*b) * Math.min(1,t/.12,(1-t)/.16);
        const radius = .41 + depth*.40 + a*.38;
        ctx.beginPath();
        ctx.arc(x,y,radius,0,Math.PI*2);
        ctx.fill();
        if (depth===2) {
          ctx.globalAlpha *= .43;
          ctx.lineWidth = radius;
          ctx.beginPath();
          ctx.moveTo(x,y);
          ctx.lineTo(x+(2+7*b)*frame.axis[0],y-(2+7*b)*frame.axis[1]);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(body,0,0,frame.width,frame.height);
      paintFlow(ctx,frame,seconds,seeds,ionFade,dustFade,light);
    },
    destroy() { canvas.width=canvas.height=body.width=body.height=1; },
  };
}

function toHead(ctx: CanvasRenderingContext2D, frame: CometFrame) {
  ctx.translate(frame.head[0]*frame.width,(1-frame.head[1])*frame.height);
  ctx.rotate(-Math.atan2(frame.axis[1],frame.axis[0]));
}

function paintFlow(ctx: CanvasRenderingContext2D, frame: CometFrame, seconds: number,
  seeds: Float32Array, ion: CanvasGradient, dust: CanvasGradient, light: boolean) {
  const r = frame.radius * frame.height, reach = frame.tail * frame.height;
  ctx.save();
  toHead(ctx,frame);
  ctx.lineCap = 'round';
  for (let i=0;i<9;i++) {
    const dustLane = i%3===0, drift = (i/8-.5)*(dustLane?4.4:2.9);
    ctx.strokeStyle = dustLane?dust:ion;
    ctx.globalAlpha = .34+.30*Math.sin(i*2.4+seconds*.46)**2;
    ctx.lineWidth = (dustLane?.82:1.11) + (i%4)*.27;
    ctx.beginPath();
    for (let k=0;k<=14;k++) {
      const t=.042+k*.064;
      const curl=.63*Math.sin(7.1*t-seconds*.67+i*.92)+.24*Math.sin(16.2*t-seconds*.97+i*1.8);
      const cross=r*((dustLane?4:1.6)*t*t+(drift+curl)*Math.sqrt(t));
      if (k===0) ctx.moveTo(-reach*t,cross);
      else ctx.lineTo(-reach*t,cross);
    }
    ctx.stroke();
  }
  ctx.fillStyle = light?'#7386ae':'#d4bbad';
  for (let i=0;i<(frame.compact?15:25);i++) {
    const a=seeds[i*4],b=seeds[i*4+1],p=(seeds[i*4+2]+seconds*(.14+a*.09))%1;
    const t = .042+p*(.37+.47*b), falloff = .28+.44*a;
    const cross = r*(3.4*t*t+(b-.53)*4.1*Math.sqrt(t)+.31*Math.sin(t*14.9+a*8.3));
    ctx.globalAlpha = falloff*Math.min(1,p/.13,(1-p)/.34);
    ctx.beginPath();
    ctx.arc(-reach*t,cross,.46+b*.74,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
}
