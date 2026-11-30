(() => {
  'use strict';
  const g = window.portfolioGeometry;
  const vertex = `
    precision highp float;
    attribute vec3 positionA, positionB, normalA, normalB, param;
    uniform mat3 camera;
    uniform vec4 lens; // aspect, distance, screen x, screen y
    uniform float blend, clock, mode, dpr, travel;
    varying vec3 normal, point, uv;
    varying float pulse;
    void main() {
      uv = param;
      float t = smoothstep(0.,1.,clamp(blend * 1.23 - (mod(param.z,6.)/6.+param.x)*.115,0.,1.));
      vec3 p = mix(positionA,positionB,t);
      if (mode < 3.5 || mode >= 6.) {
        float release = sin(t*3.14159);
        p.xy += release * vec2(sin(param.x*6.283+param.z),cos(param.z+param.x*4.))*.58;
        p.z += release*(1.+param.z*.16);
        p += mix(normalA,normalB,t)*(.033*sin(param.x*12.566+clock*.56+param.z));
      }
      if (mode == 4.) {
        p.z = mod(p.z + travel*1.65 + clock*.10 + 14., 28.) - 17.;
        p.y += .12*sin(clock*.34+param.x*36.);
      }
      point = camera*p;
      normal = camera*mix(normalA,normalB,t);
      float depth = lens.y-point.z;
      vec2 shift = lens.zw;
      if (mode == 4. || mode == 5.) shift *= .28;
      gl_Position = vec4(point.x*2.12/lens.x + shift.x*depth, point.y*2.12 + shift.y*depth, depth*1.007-.40, depth);
      pulse = fract(param.x - clock*.085 - travel*.17 + param.z*.147);
      gl_PointSize = clamp((mode==4. ? 1.3+param.y*4. : 7.2) * dpr * 6./max(2.,depth),1.,16.);
    }`;
  const fragment = `
    precision highp float;
    uniform float mode, dark, clock, chapter, selected;
    varying vec3 normal, point, uv;
    varying float pulse;
    void main() {
      vec3 aqua = mix(vec3(.04,.29,.32),vec3(.43,.95,.87),dark);
      vec3 copper = mix(vec3(.58,.22,.08),vec3(1.,.57,.30),dark);
      float warm = smoothstep(.50,.83,.5+.5*sin(uv.z*.86 + chapter*.75 + uv.x*2.8));
      vec3 alloy = mix(aqua,copper,warm);
      if(mode==0. || mode==1.) {
        vec3 n = normalize(normal+vec3(.0001));
        vec3 eye = normalize(vec3(0.,0.,8.)-point);
        vec3 r = reflect(-eye,n);
        float strip = smoothstep(.28,.81,sin(r.y*6.+r.x*1.9+.33*sin(clock*.27)));
        float softbox = pow(max(0.,1.-abs(r.x*.65+r.y*.9-.27)),9.);
        float rim = pow(1.-abs(dot(eye,n)),2.);
        float grooves = .5+.5*cos(uv.y*75.);
        vec3 col = mix(vec3(.025,.057,.071),alloy,.15+.38*strip+.18*rim);
        col += vec3(.64,.70,.71)*softbox*(.55+.20*grooves);
        if (mode==1.) col=mix(col,alloy,.38+.27*grooves)+softbox*.24;
        gl_FragColor=vec4(col,1.);
      } else if (mode==2.) {
        if(pulse>.035) discard;
        float glow=1.-smoothstep(.06,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(mix(alloy,vec3(1.),.55),glow*(1.-pulse/.035));
      } else if(mode==3.) {
        float tick=exp(-pow((pulse-.45)*19.,2.));
        gl_FragColor=vec4(mix(alloy,vec3(.94,.91,.80),tick*.65),.16+.67*tick);
      } else if(mode==4.) {
        float glow=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(mix(aqua,copper,uv.x),glow*(.23+.6*uv.y));
      } else if (mode >= 6.) {
        float lit = 1.-smoothstep(.03,.16,abs(fract(clock*.20+uv.z*.11)-.5));
        float active = 1.-step(.4,abs(mod(uv.z,9.)-selected));
        if(mode==6.) {
          vec3 n=normalize(normal+vec3(.00001));
          float facet=.24+.58*abs(dot(n,normalize(vec3(-.3,.8,.6))));
          gl_FragColor=vec4(mix(alloy*facet,vec3(1.,.85,.63),lit*.38+active*.27),1.);
        } else {
          gl_FragColor=vec4(mix(alloy,vec3(1.,.9,.7),lit),.36+lit*.50);
        }
      } else {
        gl_FragColor=vec4(aqua,.095);
      }
    }`;

  function webGL(canvas) {
    const gl = canvas.getContext('webgl', { alpha:true, antialias:true, powerPreference:'high-performance' });
    if (!gl) return null;
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    const program = gl.createProgram();
    gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));
    gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms = Object.fromEntries(['camera','lens','blend','clock','chapter','mode','dark','dpr','travel','selected']
      .map(key=>[key,gl.getUniformLocation(program,key)]));
    const attributes = Object.fromEntries(['positionA','positionB','normalA','normalB','param']
      .map(key=>[key,gl.getAttribLocation(program,key)]));
    function buffer(data, target=gl.ARRAY_BUFFER) {
      const result = gl.createBuffer();
      gl.bindBuffer(target,result);
      gl.bufferData(target,data,gl.STATIC_DRAW);
      return result;
    }
    function bind(key, data, stride=0, offset=0) {
      gl.bindBuffer(gl.ARRAY_BUFFER,data);
      gl.enableVertexAttribArray(attributes[key]);
      gl.vertexAttribPointer(attributes[key],3,gl.FLOAT,false,stride,offset);
    }
    function pair(targets, params, a, b) {
      bind('positionA',targets[a],24); bind('normalA',targets[a],24,12);
      bind('positionB',targets[b],24); bind('normalB',targets[b],24,12);
      bind('param',params);
    }
    const mesh = g.targets.map(data=>buffer(data));
    const params = buffer(g.coordinates);
    const faces = buffer(g.triangles,gl.ELEMENT_ARRAY_BUFFER);
    const edges = buffer(g.filaments,gl.ELEMENT_ARRAY_BUFFER);
    const heads = buffer(g.packets,gl.ELEMENT_ARRAY_BUFFER);
    const railParams=[], railIndices=[];
    const rails=g.chapters.map((_,chapter)=>{
      const data=[];
      for(let k=0;k<8;k++) for(let i=0;i<=160;i++) {
        data.push(...g.trajectory(chapter,k,i/160),0,0,1);
        if(chapter===0) {
          railParams.push(i/160,0,k);
          if(i<160) railIndices.push(k*161+i,k*161+i+1);
        }
      }
      return buffer(new Float32Array(data));
    });
    const railUV=buffer(new Float32Array(railParams));
    const railEdges=buffer(new Uint16Array(railIndices),gl.ELEMENT_ARRAY_BUFFER);
    let seed=1625;
    function random() { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
    const ambient=[], ambientUV=[];
    const stars=540;
    for(let i=0;i<stars;i++) {
      ambient.push((random()-.5)*31,(random()-.5)*18,(random()-.5)*28,0,1,0);
      ambientUV.push(random(),random(),0);
    }
    for(let i=-12;i<=12;i++) {
      ambient.push(i*1.2,-3.6,-14,0,1,0,i*1.2,-3.6,8,0,1,0,
        -14,-3.6,i*1.2,0,1,0,14,-3.6,i*1.2,0,1,0);
      ambientUV.push(...Array(12).fill(0));
    }
    const surroundings=[buffer(new Float32Array(ambient))];
    const surroundingsUV=buffer(new Float32Array(ambientUV));
    // Eighteen switching nodes sit directly on the buses. The same connectors
    // become rungs on the braid, corner pins on the layers, and radial feeds.
    const stationUV=[], stationData=[], linkData=[], linkUV=[];
    const corners=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
      [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
    const sides=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[3,7,6,2],[0,4,7,3],[1,2,6,5]];
    const normals=[[0,0,-1],[0,0,1],[0,-1,0],[0,1,0],[-1,0,0],[1,0,0]];
    g.chapters.forEach((_,ch)=>{
      const solids=[], links=[];
      for(let i=0;i<18;i++) {
        const band=i%6, column=Math.floor(i/6);
        const u=ch===4 ? (.125+column*.25) : (.18+column*.30+band*.027)%1;
        const p=g.surface(ch,band,u,.87);
        const q=g.surface(ch,(band+1)%6,u,.87);
        if(ch===0) {
          const orbit=g.trajectory(ch,band,u);
          for(let axis=0;axis<3;axis++) q[axis]=orbit[axis];
        }
        const radius=ch===1?.115:ch===2?.077:.052;
        sides.forEach((face,f)=>{
          for(const k of [0,1,2,0,2,3]) {
            const c=corners[face[k]];
            solids.push(p[0]+c[0]*radius*1.5,p[1]+c[1]*radius,p[2]+c[2]*radius+.06,...normals[f]);
            if(ch===0) stationUV.push(u,.5,i);
          }
        });
        const elbow=[q[0],p[1],(p[2]+q[2])*.5];
        for(const v of [p,elbow,elbow,q]) {
          links.push(v[0],v[1],v[2]+.06,0,0,1);
          if(ch===0) linkUV.push(u,.5,i);
        }
      }
      stationData.push(buffer(new Float32Array(solids)));
      linkData.push(buffer(new Float32Array(links)));
    });
    const stationParams=buffer(new Float32Array(stationUV)),linkParams=buffer(new Float32Array(linkUV));
    function elements(mode, primitive, indices, length) {
      gl.uniform1f(uniforms.mode,mode);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
      gl.drawElements(primitive,length,gl.UNSIGNED_SHORT,0);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    return state=>{
      const {a,b,t,matrix,aspect,distance,x,y,time,travel,dark,dpr}=state;
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(uniforms.camera,false,matrix);
      gl.uniform4f(uniforms.lens,aspect,distance,x,y);
      gl.uniform1f(uniforms.blend,t); gl.uniform1f(uniforms.clock,time);
      gl.uniform1f(uniforms.chapter,a+t); gl.uniform1f(uniforms.travel,travel);
      gl.uniform1f(uniforms.dpr,dpr); gl.uniform1f(uniforms.dark,dark);
      gl.uniform1f(uniforms.selected,state.selectedProject);
      gl.enable(gl.BLEND); gl.depthMask(false);
      pair(surroundings,surroundingsUV,0,0);
      gl.uniform1f(uniforms.mode,5); gl.drawArrays(gl.LINES,stars,100);
      gl.uniform1f(uniforms.mode,4); gl.drawArrays(gl.POINTS,0,stars);
      gl.depthMask(true); gl.disable(gl.BLEND);
      pair(mesh,params,a,b);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1,1);
      elements(0,gl.TRIANGLES,faces,g.triangles.length);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      elements(1,gl.LINES,edges,g.filaments.length);
      pair(stationData,stationParams,a,b);
      gl.uniform1f(uniforms.mode,6); gl.drawArrays(gl.TRIANGLES,0,stationUV.length/3);
      gl.enable(gl.BLEND); gl.depthMask(false);
      pair(linkData,linkParams,a,b);
      gl.uniform1f(uniforms.mode,7); gl.drawArrays(gl.LINES,0,linkUV.length/3);
      pair(mesh,params,a,b);
      elements(2,gl.POINTS,heads,g.packets.length);
      pair(rails,railUV,a,b);
      elements(3,gl.LINES,railEdges,railIndices.length);
    };
  }

  // Same chapter shapes and camera path on devices without a working WebGL context.
  function canvasScene(canvas) {
    const ctx=canvas.getContext('2d');
    if(!ctx) return null;
    const facets=[];
    for(let band=0;band<g.bands;band++) {
      for(let row=0;row<g.rows;row+=5) for(let step=0;step<g.steps;step+=4) {
        const upper=Math.min(row+5,g.rows);
        facets.push([band,g.index(band,row,step),g.index(band,upper,step),
          g.index(band,upper,step+4),g.index(band,row,step+4)]);
      }
    }
    return state=>{
      const {a,b,t,matrix:m,distance,x,y,dark,time}=state;
      const w=canvas.width,h=canvas.height;
      ctx.clearRect(0,0,w,h);
      const colors=dark?['#82d9d1','#b6c6c4','#e5a273']:['#146e78','#3c6879','#ad5d36'];
      const from=g.targets[a],to=g.targets[b];
      function project(px,py,pz) {
        const depth=Math.max(1,distance-(m[2]*px+m[5]*py+m[8]*pz));
        const scale=h*1.06/depth;
        return [w*(.5+x*.5)+(m[0]*px+m[3]*py+m[6]*pz)*scale,h*(.5-y*.5)-(m[1]*px+m[4]*py+m[7]*pz)*scale,depth];
      }
      ctx.fillStyle=dark?'#94dcd7':'#275860';
      ctx.globalAlpha=.4;
      for(let i=1;i<160;i++) {
        const z=((i*1.71+state.travel*1.65+time*.1)%21)-14;
        const [sx,sy]=project(Math.sin(i*917.31)*14,Math.cos(i*157.9)*9,z);
        const size=1+(i%6===0);
        ctx.fillRect(sx,sy,size,size);
      }
      // Paint a coarser shaded skin from back to front before tracing the filaments.
      const cache=new Map();
      function sample(id) {
        if(cache.has(id)) return cache.get(id);
        const i=id*6;
        const value=k=>from[i+k]+(to[i+k]-from[i+k])*t;
        const p=project(value(0),value(1),value(2));
        const nx=value(3),ny=value(4),nz=value(5);
        p.push(m[0]*nx+m[3]*ny+m[6]*nz,m[1]*nx+m[4]*ny+m[7]*nz);
        cache.set(id,p);
        return p;
      }
      const visible=facets.map(([band,i,j,k,l])=>{
        const points=[sample(i),sample(j),sample(k),sample(l)];
        return {band,points,depth:points.reduce((sum,p)=>sum+p[2],0)*.25};
      }).sort((first,next)=>next.depth-first.depth);
      ctx.globalAlpha=1;
      for(const face of visible) {
        const [p,q,r,s]=face.points;
        const light=.5+.5*Math.sin(p[4]*5.3+p[3]*2.1+Math.sin(time*.28)*.5);
        const warm=Math.sin(face.band*.86+(a+t)*.75+Math.atan2(p[1]-h*.5,p[0]-w*.7))>.15;
        const hue=warm?26:170;
        ctx.fillStyle='hsl('+hue+' '+(27+light*25)+'% '+(11+light*(dark?50:41))+'%)';
        ctx.strokeStyle=ctx.fillStyle;
        ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.lineTo(r[0],r[1]);ctx.lineTo(s[0],s[1]);ctx.closePath();
        ctx.fill();ctx.stroke();
      }
      for(let band=0;band<g.bands;band++) {
        ctx.strokeStyle=colors[Math.floor(band/2)];
        for(let row=0;row<=g.rows;row+=2) {
          ctx.beginPath();
          for(let step=0;step<=g.steps;step+=2) {
            const i=g.index(band,row,step)*6;
            const px=from[i]+(to[i]-from[i])*t;
            const py=from[i+1]+(to[i+1]-from[i+1])*t;
            const pz=from[i+2]+(to[i+2]-from[i+2])*t;
            const p=project(px,py,pz);
            if(step===0) ctx.moveTo(...p); else ctx.lineTo(...p);
          }
          ctx.globalAlpha=row===0?.71:.32;
          ctx.stroke();
        }
      }
      ctx.globalAlpha=.31;
      for(let k=0;k<8;k++) {
        ctx.strokeStyle=colors[k%3]; ctx.beginPath();
        for(let j=0;j<=72;j++) {
          const u=j/72, p=g.trajectory(a,k,u),q=g.trajectory(b,k,u);
          const pos=project(...p.map((n,i)=>n+(q[i]-n)*t));
          if(j===0) ctx.moveTo(...pos); else ctx.lineTo(...pos);
        }
        ctx.stroke();
        const u=(time*.08+k*.13)%1, p=g.trajectory(a,k,u),q=g.trajectory(b,k,u);
        const dot=project(...p.map((n,i)=>n+(q[i]-n)*t));
        ctx.fillStyle=colors[k%3]; ctx.fillRect(dot[0],dot[1],3,3);
      }
      ctx.globalAlpha=1;
    };
  }
  window.portfolioRenderer={webGL,canvasScene};
})();
