import { galaxyColors } from '../lib/galactic-space.ts';

export const galaxyVertex = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec4 aPoint;
layout(location=1) in vec4 aMaterial;
uniform vec3 uEye, uRight, uUp, uForward, uDiskRight, uDiskFront;
uniform vec2 uSize, uPrincipal, uFocus;
uniform float uFocal, uWeight, uTime, uRush;
uniform int uKind;
out vec2 vUv;
flat out vec3 vColor;
flat out float vOpacity, vSeed, vDepth;
const vec3 palette[7] = vec3[7](${galaxyColors.map(rgb => 'vec3(' + rgb.map(v => v.toFixed(3)).join(',') + ')').join(',')});

void main() {
  vec3 point=aPoint.xyz;
  if (uKind==2 || uKind==3) {
    vec2 plane=vec2(dot(point,uDiskRight),dot(point,uDiskFront));
    float angle=uTime*(.014+.012/(.12+dot(plane,plane)));
    vec2 rotated=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*plane-plane;
    point+=uDiskRight*rotated.x+uDiskFront*rotated.y;
  }
  vec3 offset=point-uEye;
  float depth=dot(offset,uForward);
  bool gas=uKind==1 || uKind==3;
  bool shadow=uKind==4;
  if (depth<=.0000007) { gl_Position=vec4(2.,2.,1.,1.); return; }
  float scale=uFocal/depth;
  vec2 pixel=uPrincipal+vec2(dot(offset,uRight),-dot(offset,uUp))*scale;
  float projected=aPoint.w*scale;
  float closeFade=1.;
  if (gas) closeFade=1.-smoothstep(.34,.90,projected/max(uSize.x,uSize.y));
  else if (!shadow) closeFade=1.-smoothstep(4.,17.,projected);
  float radius=gas || shadow ? projected : clamp(projected,uKind==2 ? .63 : .94,uKind==2 ? 6.2 : 4.1);
  if (any(lessThan(pixel,vec2(-radius*2.))) || any(greaterThan(pixel,uSize+radius*2.))) {
    gl_Position=vec4(2.,2.,1.,1.); return;
  }
  vec2 corner=vec2((gl_VertexID&1)==0 ? -1. : 1., (gl_VertexID&2)==0 ? -1. : 1.);
  vec2 delta=corner*radius;
  if (gas) {
    float angle=(aMaterial.z-.5)*2.25;
    delta.y*=aMaterial.w;
    delta=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*delta;
  } else if (uKind==0) {
    vec2 fromFocus=vec2(pixel.x-uFocus.x,pixel.y-uFocus.y);
    float spread=clamp(length(fromFocus)/(.49*uSize.x+1.),0.,1.);
    vec2 direction=fromFocus/max(length(fromFocus),.001);
    delta+=direction*dot(direction,delta)*spread*uRush*clamp(projected*.54,0.,1.)*1.22;
  } else if (uKind==2) {
    delta.y*=.68;
  }
  vec2 ndc=(pixel+delta)*2./uSize-1.;
  gl_Position=vec4(ndc.x,-ndc.y,0.,1.);
  vColor=palette[int(aMaterial.x+.01)];
  vOpacity=aMaterial.y*uWeight*closeFade;
  vSeed=aMaterial.z;
  vDepth=depth;
  vUv=corner;
}`;

export const galaxyFragment = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
flat in vec3 vColor;
flat in float vOpacity, vSeed, vDepth;
uniform int uKind;
uniform float uLight, uDpr;
uniform vec4 uShadow;
uniform vec2 uSize;
out vec4 fragColor;

float hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 id=floor(p), t=fract(p);
  t=t*t*(3.-2.*t);
  return mix(mix(hash(id),hash(id+vec2(1,0)),t.x),mix(hash(id+vec2(0,1)),hash(id+vec2(1,1)),t.x),t.y);
}

void main() {
  float r2=dot(vUv,vUv);
  if(r2>=1.) discard;
  float alpha;
  vec3 color=vColor;
  if (uKind==4) {
    alpha=(1.-smoothstep(.72,1.,r2))*vOpacity;
    color=mix(vec3(.014,.021,.035),vec3(.23,.27,.38),uLight);
  } else {
    vec2 pixel=vec2(gl_FragCoord.x/uDpr,uSize.y-gl_FragCoord.y/uDpr);
    if (uShadow.z>0. && vDepth>uShadow.w && (uKind==2 || uKind==3)) {
      if (length(pixel-uShadow.xy)<uShadow.z*.96) discard;
    }
    if(uKind==1 || uKind==3) {
      vec2 p=vUv*3.+vSeed*439.;
      vec2 warp=vec2(noise(p*.83),noise(p*.77+31.))-.5;
      p+=warp*1.9;
      float density=noise(p)*.60+noise(p*2.23+17.)*.28+noise(p*5.42)*.12;
      float envelope=exp(-r2*2.15)*(1.-smoothstep(.43,1.,r2));
      alpha=envelope*(.11+density*density*1.83)*vOpacity;
      if (uLight>.5) {
        color=mix(vec3(.36,.43,.63),color,.53);
        alpha*=.86;
      }
    } else {
      alpha=(exp(-7.9*r2)*.88+exp(-3.1*r2)*.21)*(1.-smoothstep(.57,1.,r2))*vOpacity;
      color=mix(color,mix(vec3(.25,.30,.52),color,.43),uLight*.82);
    }
  }
  fragColor=vec4(color*alpha,alpha);
}`;
