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
uniform float uTime;
uniform float uLight;

float gaussian(float x) { return exp(-x*x); }

// Two related curves keep dust and plasma on the same flight path.
float plasmaAxis(float t) { return .25 * sin(5.4 * t) - 1.12 * t*t; }
float dustAxis(float t) { return .44 * sin(3.8 * t) - 4.2 * t*t; }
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

void main() {
  vec2 xy = (vUv - uHead) * vec2(uFrame.x, 1.);
  vec2 q = vec2(dot(xy, uAxis), dot(xy, vec2(-uAxis.y, uAxis.x))) / uFrame.y;
  float limit = uFrame.z / uFrame.y;
  float x = max(0., -q.x);
  float t = x / limit;
  float radial = length(q);
  vec4 scene = vec4(0.);

  if (q.x < .6 && t < 1.27 && abs(q.y) < 12.) {
    float life = (1. - smoothstep(.39,1.23,t)) * (1. - smoothstep(-.62,.63,q.x))
      * (1. - smoothstep(9.,12.,abs(q.y)));
    float fan = sqrt(t + .013);
    float ionY = (q.y - plasmaAxis(t)) / (.43 + 3.4 * fan);
    float dustY = (q.y - dustAxis(t)) / (.61 + 5.9 * fan);

    // Advect the noise along the tail and bend its cross-section at a different rate.
    vec2 flow = vec2(t*6.2 - uTime*.79, ionY*3.65);
    float bend = fbm(vec2(flow.x*.47, ionY*1.6 + .23*sin(uTime*.48)))*2. - 1.;
    flow.y += bend * (.36 + .61*t);
    float sheets = fbm(flow);
    float crossings = noise(vec2(flow.x*1.43 + 10., flow.y*2.0 + sheets*1.4));
    float strands = pow(max(0., 1. - abs(crossings - .49)*2.9), 3.0);
    float ion = gaussian(ionY * 1.47) * (.15 + .53*sheets + .37*strands)
      * gaussian(t * .97) * life;

    vec2 drift = vec2(t*4.8 - uTime*.34 + 17., dustY*3.2);
    float grit = fbm(drift + vec2(0.,bend*.46));
    float dust = gaussian(dustY * 1.31) * (.31 + .69*grit) * (1. - .31*t) * life;
    float veil = gaussian((q.y + 1.2*t*t) / (.9+8.2*fan)) * life;
    vec3 ionColor = mix(mix(vec3(.18,.43,.78),vec3(.59,.91,.96),sheets),vec3(.19,.41,.64),uLight);
    vec3 dustColor = mix(mix(vec3(.31,.31,.5),vec3(.78,.61,.44),grit),vec3(.57,.47,.67),uLight);
    scene = paint(scene,mix(vec3(.14,.31,.61),vec3(.49,.56,.75),uLight),veil*.18);
    scene = paint(scene,dustColor,dust * mix(.58,.40,uLight));
    scene = paint(scene,ionColor,ion * mix(1.06,.81,uLight));
  }

  if (radial < 6.6) {
    vec2 nasal = q - vec2(.26, .03);
    float comaDistance = length(nasal * vec2(.74,1.14));
    float haziness = fbm(nasal*.93 + vec2(uTime*.22,-uTime*.12));
    float boundary = 1. - smoothstep(4.1,6.5,radial);
    float coma = exp(-comaDistance*.69) * (.43 + haziness*.57) * boundary;
    float halo = gaussian(length(q * vec2(.71,1.16))/3.56) * boundary;
    scene = paint(scene,mix(vec3(.27,.67,.94),vec3(.34,.58,.81),uLight),halo*.19);
    scene = paint(scene,mix(vec3(.68,.90,1.),vec3(.23,.50,.73),uLight),coma*.66);
  }

  // A lumpy projected ellipsoid with a lit surface normal and seeded relief.
  if (radial < 1.57) {
    float phase = uTime * .12;
    vec2 p = mat2(cos(phase),-sin(phase),sin(phase),cos(phase)) * q * vec2(.91,1.13);
    float theta = atan(p.y,p.x);
    float edge = .81 + .13*sin(theta*3.+.86) + .066*cos(theta*5.-.24);
    edge += .078*(noise(vec2(cos(theta),sin(theta))*4.6 + 24.)*2. - 1.);
    float distance = length(p)/edge;
    float coverage = 1. - smoothstep(.91,1.04,distance);
    vec3 normal = normalize(vec3(q/edge,sqrt(max(.015,1. - distance*distance))));
    float terrain = fbm(p*7.0 + vec2(sin(phase),cos(phase))*1.4);
    float fine = noise(p*29.);
    float seams = smoothstep(.47,.54,fbm(p*8.7 + terrain*2.8));
    float illumination = max(0., dot(normal,normalize(vec3(.71,.46,.58))));
    illumination = clamp(illumination + (terrain-.55)*.47,0.,1.);
    vec3 rock = mix(vec3(.085,.11,.17),vec3(.60,.64,.68),illumination*(.59 + .48*terrain));
    rock += vec3(.33,.38,.40) * seams * .33 * illumination;
    rock += vec3(.14,.15,.16) * (fine - .46);
    float ice = smoothstep(.61,.86,terrain + fine*.14) * illumination;
    rock += ice * vec3(.35,.57,.66);
    float rim = gaussian((distance-.92)*7.5) * illumination*illumination;
    scene = paint(scene,vec3(.57,.82,.96),rim*.44);
    scene = paint(scene,clamp(rock,0.,1.),coverage*.97);
  }

  gl_FragColor = scene;
}
`;

export const particleVertex = `
precision highp float;
attribute vec4 seed;
varying mediump vec4 vParticle; // bearing, length, alpha, and dust flag
${cometUniforms}

float envelope(float t) { return smoothstep(0.,.12,t) * (1. - smoothstep(.84,1.,t)); }

// A perspective projection of fresh particles approaching the camera.
vec2 project(vec2 origin, float t, float layer) {
  float z = mix(2.75 - .47*layer, 1.54 - .47*layer, t);
  return origin / z - vec2(uAxis.x, uAxis.y*uFrame.x) * t * (.40 + .38*layer);
}

void main() {
  bool dust = seed.w > 2.5;
  float depth = seed.w;
  float opacity;
  float size;
  float streak;
  vec2 position;
  vec2 direction;

  if (dust) {
    float age = fract(seed.z + uTime*(.15 + seed.x*.09));
    float t = age * (.47 + .54*seed.y);
    float spread = (seed.x - .5) * (1.2 + 6.5*sqrt(max(.001,t)));
    float crossFlow = .5*(plasmaAxis(t)+dustAxis(t)) + spread
      + .54*sin(t*9.3 + seed.y*9. + .31*uTime) * min(1.,t*3.);
    vec2 a = vec2(-uFrame.z*t, uFrame.y*crossFlow);
    vec2 offset = uAxis*a.x + vec2(-uAxis.y,uAxis.x)*a.y;
    position = 2.*(uHead + offset/vec2(uFrame.x,1.)) - 1.;
    opacity = envelope(age) * (.17 + .39*seed.y) * (1. - .50*t);
    streak = .13 + seed.x*.39;
    size = (1.1 + 5.8*seed.y*seed.y) * uFrame.w;
    direction = -uAxis;
  } else {
    float rate = .028 + .057*depth + .024*depth*depth;
    float t = fract(seed.z + uTime*rate);
    vec2 origin = (2.*seed.xy - 1.) * vec2(3.38,3.08);
    position = project(origin,t,depth);
    vec2 shift = project(origin,min(.999,t+.003),depth) - position;
    direction = vec2(shift.x*uFrame.x,shift.y);
    opacity = envelope(t) * (.25 + .48*seed.y) * (.64 + .14*depth);
    streak = depth < .5 ? .03 : .19 + .27*depth;
    size = (.91 + depth*depth*2.1 + 2.1*seed.x*seed.x) * uFrame.w;
  }

  gl_Position = vec4(position,0.,1.);
  gl_PointSize = max(1.,size);
  vParticle = vec4(atan(direction.y,direction.x),streak,opacity,float(dust));
}
`;

export const particleFragment = `
precision mediump float;
varying mediump vec4 vParticle;
uniform float uLight;

void main() {
  float angle = vParticle.x;
  vec2 axis = vec2(cos(angle), sin(angle));
  vec2 point = vec2(gl_PointCoord.x-.5, .5-gl_PointCoord.y);
  vec2 aligned = vec2(dot(point,axis),dot(point,vec2(-axis.y,axis.x)));
  float length = vParticle.y;
  float head = length*.25;
  float core = exp(-40.*dot(aligned-vec2(head,0.),aligned-vec2(head,0.)));
  float trail = exp(-abs(aligned.x-head) / (.048 + .27*length) - abs(aligned.y)*13.)
    * (1. - smoothstep(head,head+.06,aligned.x));
  float fade = 1. - smoothstep(.30,.49,max(abs(point.x),abs(point.y)));
  float a = clamp((core + trail*.53) * vParticle.z * fade,0.,1.) * mix(1.,.83,uLight);
  vec3 star = mix(vec3(.77,.88,.98),vec3(.23,.37,.57),uLight);
  vec3 dust = mix(vec3(.92,.78,.62),vec3(.54,.46,.61),uLight);
  gl_FragColor = vec4(mix(star,dust,vParticle.w) * a,a);
}
`;
