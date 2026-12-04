import { galacticDiskRotation } from '../lib/galactic-flight.ts';
import { gasVariants } from '../lib/galactic-gas.ts';
import { galaxyColors, stellarFalloffGLSL, stellarLightGLSL } from '../lib/stellar-light.ts';

import { liquidReflection, liquidRefractionScale } from './galaxy-liquid.ts';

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
  vec2 corner=vec2((gl_VertexID&1)==0 ? -1. : 1., (gl_VertexID&2)==0 ? -1. : 1.);
  vUv=corner;
  if (uKind==5) {
    gl_Position=vec4(corner,0.,1.);
    return;
  }
  vec3 point=aPoint.xyz;
  if (uKind==2 || uKind==3) {
    vec2 plane=vec2(dot(point,uDiskRight),dot(point,uDiskFront));
    float angle=uTime*(${galacticDiskRotation.base}+${galacticDiskRotation.shear}/(${galacticDiskRotation.core}+dot(plane,plane)));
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
  } else if (shadow) {
    vec2 axis=vec2(uDiskRight.x,-uDiskRight.y);
    delta=mat2(axis,vec2(-axis.y,axis.x))*vec2(delta.x,delta.y*.84);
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
uniform float uLight;
uniform vec4 uShadow;
uniform vec2 uSize, uRasterScale;
uniform highp sampler2DArray uGasMasks;
uniform sampler2D uGasLayer, uLiquidField;
uniform bool uLiquidActive;
out vec4 fragColor;
${stellarFalloffGLSL}
${stellarLightGLSL}
void main() {
  if (uKind==5) {
    vec2 uv=.5+.5*vUv;
    if (uLiquidActive) {
      vec3 field=texture(uLiquidField,vec2(uv.x,1.-uv.y)).rgb;
      vec2 shift=(field.rg-128./255.)*vec2(1.,-1.)*${liquidRefractionScale.toFixed(1)}/uSize;
      vec4 gas=texture(uGasLayer,uv+shift);
      fragColor=mix(gas,vec4(${liquidReflection.map(value => value.toFixed(2)).join(',')},1.),field.b);
    } else fragColor=texture(uGasLayer,uv);
    return;
  }
  float r2=dot(vUv,vUv);
  if (r2>=1.) discard;
  float alpha;
  vec3 color=vColor;
  if (uKind==4) {
    float falloff=1.-sqrt(r2);
    alpha=(.84*pow(falloff,1.55)+.13*(1.-smoothstep(.07,.82,r2)))*vOpacity;
    color=mix(vec3(.004,.007,.015),vec3(.046,.063,.106),uLight);
  } else {
    if (uKind==1 || uKind==3) {
      float tile=min(floor(vSeed*${gasVariants}.0),${gasVariants-1}.0);
      alpha=texture(uGasMasks,vec3(.5+.5*vUv,tile)).r*vOpacity;
      if (uLight>.5) {
        color=mix(vec3(.36,.43,.63),color,.53);
        alpha*=.86;
      }
    } else {
      alpha=stellarFalloff(r2)*vOpacity;
      color=stellarLight(color,uLight*.82);
    }
    if (uShadow.z>0. && (uKind==2 || uKind==3)) {
      vec2 pixel=vec2(gl_FragCoord.x/uRasterScale.x,uSize.y-gl_FragCoord.y/uRasterScale.y);
      float nearCenter=1.-smoothstep(.20,.78,length(pixel-uShadow.xy)/uShadow.z);
      float rear=smoothstep(-.10,.08,vDepth-uShadow.w);
      alpha*=1.-nearCenter*rear*.92;
    }
  }
  fragColor=vec4(color*alpha,alpha);
}`;
