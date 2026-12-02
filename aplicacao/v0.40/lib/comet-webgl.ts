import { Geometry, Mesh, Program, Renderer, Transform, Triangle } from 'ogl';
import { cometParticles, maxCometParticles, type CometRenderer } from './comet-frame';
import { cometFragment, cometVertex, particleFragment, particleVertex } from './comet-shaders';

export function createCometWebGL(canvas: HTMLCanvasElement): CometRenderer {
  const options = {
    canvas, alpha:true, depth:false, antialias:false, premultipliedAlpha:true,
    dpr:1, powerPreference:'low-power' as const,
  };
  const modern = canvas.getContext('webgl2',options);
  const context = (modern ?? canvas.getContext('webgl',options)) as WebGLRenderingContext | WebGL2RenderingContext | null;
  if (!context) throw Error('WebGL indisponível.');
  if (!modern && !context.getExtension('OES_vertex_array_object')) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    throw Error('WebGL sem suporte ao buffer de vértices.');
  }
  let renderer: Renderer;
  try { renderer = new Renderer({...options,webgl:modern?2:1}); }
  catch (error) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    throw error;
  }
  const gl = renderer.gl;
  const programs: Program[] = [];
  const geometries: Geometry[] = [];
  let released = false;
  function destroy() {
    if (released) return;
    released = true;
    try {
      if (gl.isContextLost()) return;
      for (const geometry of geometries) geometry.remove();
      for (const program of programs) {
        const shaders = gl.getAttachedShaders(program.program) ?? [];
        program.remove();
        shaders.forEach(shader => gl.deleteShader(shader));
      }
    } finally {
      programs.length = geometries.length = 0;
      if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
  try {
    const uniforms = {
      uHead:{value:[0,0]}, uAxis:{value:[1,0]}, uFrame:{value:[1,.05,1,1]},
      uHeightRatio:{value:1}, uTime:{value:0}, uLight:{value:0},
    };
    const sky = new Transform();
    const points = new Geometry(gl,{seed:{size:4,data:cometParticles(maxCometParticles)}});
    geometries.push(points);
    const surface = new Triangle(gl);
    geometries.push(surface);
    const material = (vertex: string, fragment: string) => {
      const program = new Program(gl,{vertex,fragment,uniforms,transparent:true,cullFace:false,depthTest:false,depthWrite:false});
      programs.push(program);
      if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) throw Error('Não foi possível iniciar o shader do cometa.');
      return program;
    };
    new Mesh(gl,{mode:gl.POINTS, geometry:points, program:material(particleVertex,particleFragment)}).setParent(sky);
    new Mesh(gl,{geometry:surface, program:material(cometVertex,cometFragment)}).setParent(sky);

    return {
      kind:'webgl',
      resize(frame) {
        renderer.dpr = frame.scale;
        renderer.setSize(frame.width,frame.drawHeight);
        uniforms.uHead.value = [...frame.head];
        uniforms.uAxis.value = [...frame.axis];
        uniforms.uFrame.value = [frame.aspect,frame.radius,frame.tail,frame.scale];
        uniforms.uHeightRatio.value = frame.drawHeight / frame.height;
        points.setDrawRange(0,Math.round(frame.particles * Math.min(1,.63+frame.scale*.37)));
      },
      draw(seconds,light) {
        uniforms.uTime.value = seconds;
        uniforms.uLight.value = light ? 1 : 0;
        renderer.render({scene:sky,sort:false,frustumCull:false,update:false});
      },
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
