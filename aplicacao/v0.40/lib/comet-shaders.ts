import { cometSky, cometSkyFade, cometStarlight, cometVents } from './comet-frame.ts';
import { stellarFalloffGLSL, stellarLightGLSL, stellarTemperatureGLSL, stellarTwinkleGLSL } from './stellar-light.ts';

export const cometVertex = `
attribute vec2 position;
varying vec2 vUv;

void main() {
  vUv = position * .5 + .5;
  gl_Position = vec4(position, 0., 1.);
}
`;

const cometUniforms = `
uniform vec2 uHead;
uniform vec2 uAxis;
uniform vec4 uFrame; // aspect, nucleus radius, tail length, render scale
uniform float uHeightRatio; // padded raster height / original scene height
uniform float uTime;
uniform float uLight;

float gaussian(float x) { return exp(-x*x); }

// Two related curves keep dust and plasma on the same flight path.
float plasmaAxis(float t) { return .38 * sin(5.0 * t) - 1.27 * t*t; }
float dustAxis(float t) { return .55 * sin(3.6 * t) - 4.0 * t*t; }
`;

export const cometFragment = `
precision highp float;
varying vec2 vUv;
${cometUniforms}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1.,0.)), f.x),
             mix(hash(i + vec2(0.,1.)), hash(i + vec2(1.,1.)), f.x), f.y);
}

float fbm(vec2 p) {
  return .57 * noise(p) + .29 * noise(p*2.06 + 13.) + .14 * noise(p*4.19 - 8.);
}

vec4 paint(vec4 behind, vec3 rgb, float a) {
  a = clamp(a,0.,1.);
  return vec4(rgb * a, a) + behind * (1. - a);
}

float emission(vec2 q, vec2 mouth, vec2 direction, float time) {
  vec2 p = q-mouth;
  float reach = dot(p,direction);
  float sidelong = dot(p,vec2(-direction.y,direction.x));
  float sway = .20 * reach * sin(2.6*reach - time);
  float cone = gaussian((sidelong-sway)/(.105 + .31*max(0.,reach)));
  return cone * smoothstep(-.05,.27,reach) * (1. - smoothstep(.42,2.45,reach));
}

void main() {
  vec2 framed = vec2(vUv.x, 1. - (1. - vUv.y) * uHeightRatio);
  vec2 xy = (framed - uHead) * vec2(uFrame.x, 1.);
  vec2 q = vec2(dot(xy, uAxis), dot(xy, vec2(-uAxis.y, uAxis.x))) / uFrame.y;
  float limit = uFrame.z / uFrame.y;
  float x = max(0., -q.x);
  float t = x / limit;
  float radial = length(q);
  vec4 scene = vec4(0.);

  if (q.x < .64 && t < 1.24 && abs(q.y) < 12.) {
    float life = (1. - smoothstep(.32,1.24,t)) * (1. - smoothstep(-.95,.64,q.x))
      * (1. - smoothstep(8.2,12.,abs(q.y)));
    float fan = sqrt(t + .018);
    float ionY = (q.y - plasmaAxis(t)) / (.88 + 3.63 * fan);
    float dustY = (q.y - dustAxis(t)) / (.92 + 5.72 * fan);

    // Advected eddies swell and overlap along the cross-section of the outflow.
    vec2 flow = vec2(t*5.4 - uTime*.54, ionY*2.45);
    float eddies = noise(vec2(flow.x*.62 + 14., flow.y*.85));
    float warp = (eddies-.5)*1.54 + .29*sin(t*18.-uTime*.89+2.8*ionY);
    flow.y += warp * (.37+.72*t);
    float sheets = fbm(flow);
    float knots = noise(vec2(flow.x*1.78 + 8., flow.y*1.63 + sheets*1.7));
    float condensation = smoothstep(.22,.82,.73*sheets+.27*knots);
    float folded = gaussian(ionY*1.37 + warp*.43);
    float spread = gaussian((ionY+.76)*1.18 + warp*.43);
    float ion = (.73*folded+.27*spread) * (.19+.69*condensation)
      * (1. - .25*t) * life;

    vec2 drift = vec2(t*4.6 - uTime*.27 + 17., dustY*2.53);
    float grit = fbm(drift + vec2(eddies*.62,warp*.46));
    float dust = gaussian(dustY*1.16 + .35*warp) * (.19+.80*grit) * (1.-.32*t) * life;
    float shoulder = gaussian((q.y + 1.4*t*t) / (1.12+6.4*fan)) * life;
    vec3 ionColor = mix(mix(vec3(.19,.44,.68),vec3(.55,.79,.85),sheets),vec3(.25,.47,.63),uLight);
    vec3 dustColor = mix(mix(vec3(.40,.33,.43),vec3(.75,.59,.44),grit),vec3(.59,.45,.52),uLight);
    scene = paint(scene,mix(vec3(.23,.35,.56),vec3(.49,.56,.72),uLight),shoulder*.17);
    scene = paint(scene,dustColor,dust * mix(.56,.43,uLight));
    scene = paint(scene,ionColor,ion * mix(1.03,.87,uLight));
  }

  if (radial < 6.6) {
    vec2 nasal = q - vec2(.14, .07);
    float haziness = fbm(nasal*.82 + vec2(uTime*.18,-uTime*.10));
    float comaDistance = length((nasal+vec2(haziness-.49,haziness*.29))*vec2(.65,1.0));
    float boundary = 1. - smoothstep(4.1,6.5,radial);
    float coma = exp(-comaDistance*.71) * (.24 + haziness*.74) * boundary;
    float halo = gaussian(length(q * vec2(.78,1.16))/3.42) * boundary;
    float vapor = emission(q,vec2(${cometVents[0].join(',')}),normalize(vec2(-.39,.92)),uTime*.68);
    vapor += .75 * emission(q,vec2(${cometVents[1].join(',')}),normalize(vec2(.86,-.51)),uTime*.48+2.8);
    scene = paint(scene,mix(vec3(.30,.58,.79),vec3(.39,.59,.75),uLight),halo*.18);
    scene = paint(scene,mix(vec3(.62,.83,.89),vec3(.26,.49,.68),uLight),coma*.63);
    scene = paint(scene,mix(vec3(.68,.86,.88),vec3(.35,.53,.68),uLight),vapor*.18);
  }

  // A lumpy projected ellipsoid with a lit surface normal and seeded relief.
  if (radial < 1.57) {
    float phase = uTime * .085;
    mat2 rotation = mat2(cos(phase),-sin(phase),sin(phase),cos(phase));
    vec2 p = rotation * q * vec2(.91,1.13);
    float theta = atan(p.y,p.x);
    float edge = .81 + .13*sin(theta*3.+.86) + .066*cos(theta*5.-.24);
    edge += .078*(noise(vec2(cos(theta),sin(theta))*4.6 + 24.)*2. - 1.);
    float distance = length(p)/edge;
    float coverage = 1. - smoothstep(.91,1.04,distance);
    float terrain = fbm(p*5.5 + 17.);
    vec2 ridge = p*10.8 + 2.7*terrain;
    float relief = noise(ridge);
    vec2 slope = vec2(noise(ridge+vec2(.36,0.)),noise(ridge+vec2(0.,.36))) - relief;
    vec3 normal = normalize(vec3(q/edge - .85*rotation*slope,sqrt(max(.025,1. - distance*distance))));
    vec3 light = normalize(vec3(.69,.51,.54));
    float lit = smoothstep(-.12,.96,dot(normal,light));
    float grain = noise(p*29.);
    float veins = noise(p*4.7 + 9.);
    vec3 stone = mix(vec3(.16,.19,.24),vec3(.39,.29,.24),veins*.73);
    vec3 rock = stone*(.31+lit*(.87+.33*terrain)) + vec3(.22,.24,.27)*lit*relief*.52;
    rock += (grain-.49)*.122;

    // Small exposed ice patches have their own albedo and a directed glint.
    float pockets = gaussian(length(p-vec2(.30,.44))*2.9)*.49
      + gaussian(length(p-vec2(.49,-.32))*4.1)*.37;
    float ice = smoothstep(.65,.84,.59*terrain+.34*relief+pockets);
    float glint = pow(max(0.,dot(normal,normalize(light+vec3(.02,.03,.96)))),8.);
    rock = mix(rock,vec3(.39,.60,.66)*(.48+lit*.61),ice*.90);
    rock += ice*glint*(.14+.38*grain)*vec3(.62,.82,.91);
    float rim = gaussian((distance-.96)*11.) * lit*lit;
    scene = paint(scene,vec3(.49,.73,.83),rim*.24);
    scene = paint(scene,clamp(rock,0.,1.),coverage*.98);
  }

  gl_FragColor = scene;
}
`;

export const particleVertex = `
precision highp float;
attribute vec4 seed;
varying mediump vec4 vParticle; // bearing, length, alpha, and dust flag
varying mediump vec3 vStarlight;
${cometUniforms}
${stellarTemperatureGLSL}
${stellarTwinkleGLSL}

float envelope(float t) { return smoothstep(0.,.16,t) * (1. - smoothstep(.78,1.,t)); }

// A perspective projection of fresh particles approaching the camera.
vec2 project(vec2 origin, float t, float layer) {
  float z = mix(${cometSky.farZ}, ${cometSky.nearZ}, t) - ${cometSky.separation}*layer;
  return origin / z - vec2(uAxis.x, uAxis.y*uFrame.x) * t * (${cometSky.drift} + ${cometSky.driftDepth}*layer);
}

void main() {
  bool dust = seed.w > 2.5;
  float depth = seed.w;
  float opacity;
  float size;
  float streak;
  vec2 position;
  vec2 direction;
  vStarlight = vec3(0.);

  if (dust) {
    float age = fract(seed.z + uTime*(.15 + seed.x*.09));
    float t = age * (.44 + .55*seed.y);
    float spread = (seed.x - .5) * (1.75 + 6.5*sqrt(max(.001,t)));
    float crossFlow = .5*(plasmaAxis(t)+dustAxis(t)) + spread
      + .54*sin(t*9.3 + seed.y*9. + .31*uTime) * min(1.,t*3.);
    vec2 a = vec2(-uFrame.z*t, uFrame.y*crossFlow);
    vec2 offset = uAxis*a.x + vec2(-uAxis.y,uAxis.x)*a.y;
    position = 2.*(uHead + offset/vec2(uFrame.x,1.)) - 1.;
    opacity = envelope(age) * (.20 + .32*seed.y) * (1. - .48*t);
    streak = .13 + seed.x*.23;
    size = (1.1 + 4.9*seed.y*seed.y) * uFrame.w;
    direction = -uAxis;
  } else {
    float rate = ${cometSky.speed} + ${cometSky.speedDepth}*depth + ${cometSky.speedNear}*depth*depth;
    float t = fract(seed.z + uTime*rate);
    vec2 origin = (2.*seed.xy - 1.) * vec2(${cometSky.spreadX},${cometSky.spreadY});
    position = project(origin,t,depth);
    vec2 shift = project(origin,min(.999,t+.003),depth) - position;
    direction = vec2(shift.x*uFrame.x,shift.y);
    float sizeShift = .71 + t*.54;
    float brightness = seed.x*seed.x;
    brightness *= brightness;
    opacity = envelope(t) * (${cometStarlight.opacity} + ${cometStarlight.brightness}*brightness)
      * (${cometStarlight.distanceOpacity} + ${cometStarlight.depthOpacity}*depth) * stellarTwinkle(uTime,seed.z);
    streak = depth < 1.5 ? 0. : .48 * sizeShift;
    size = 2.*(${cometStarlight.radius} + depth*${cometStarlight.depthRadius} + brightness*${cometStarlight.highlight}) * sizeShift * uFrame.w;
    vStarlight = stellarTemperature(seed.z);
  }

  gl_Position = vec4(position.x,1.+(position.y-1.)/uHeightRatio,0.,1.);
  gl_PointSize = max(1.,size);
  float y = .5 - .5 * position.y;
  float edge = dust ? 1. : smoothstep(0.,${cometSky.edge},1.-max(abs(position.x),abs(position.y)))
    * smoothstep(0.,${cometSkyFade.top},y) * (1. - smoothstep(${cometSkyFade.bottom},1.,y));
  vParticle = vec4(atan(direction.y,direction.x),streak,opacity*edge,float(dust));
}
`;

export const particleFragment = `
precision mediump float;
varying mediump vec4 vParticle;
varying mediump vec3 vStarlight;
uniform float uLight;
${stellarFalloffGLSL}
${stellarLightGLSL}

void main() {
  vec2 point = vec2(gl_PointCoord.x-.5, .5-gl_PointCoord.y);
  float length = vParticle.y;
  bool dust = vParticle.w > .5;
  float brightness = vParticle.z * mix(1.,.83,uLight);
  if (!dust && length == 0.) {
    float alpha = stellarFalloff(dot(point,point)*4.) * brightness;
    gl_FragColor = vec4(stellarLight(vStarlight,uLight)*alpha,alpha);
    return;
  }
  float angle = vParticle.x;
  vec2 axis = vec2(cos(angle), sin(angle));
  vec2 aligned = vec2(dot(point,axis),dot(point,vec2(-axis.y,axis.x)));
  float head = length*.25;
  float trail = exp(-abs(aligned.x-head) / (.048 + .27*length) - abs(aligned.y)*13.)
    * (1. - smoothstep(head,head+.06,aligned.x));
  float fade = 1. - smoothstep(.30,.49,max(abs(point.x),abs(point.y)));
  float intensity;
  vec3 color;
  if (dust) {
    vec2 fromHead = aligned - vec2(head,0.);
    float core = exp(-40.*dot(fromHead,fromHead));
    intensity = (core + trail*.53) * fade;
    color = mix(vec3(.92,.78,.62),vec3(.54,.46,.61),uLight);
  } else {
    intensity = stellarFalloff(dot(point,point)*4.) + trail*fade*.32;
    color = stellarLight(vStarlight,uLight);
  }
  float a = clamp(intensity * vParticle.z,0.,1.) * mix(1.,.83,uLight);
  gl_FragColor = vec4(color*a,a);
}
`;
