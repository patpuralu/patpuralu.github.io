// Unicron de K Animator, CC BY 4.0. Créditos y cambios en war/CREDITS.txt.
// Cada bloque contiene posiciones cuantizadas, índices locales y color por cara.
function createUnicron(t, selectSector) {
  const $ = id => document.getElementById(id);
  const surface = $('orbitView');
  const canvas = $('uniMesh');
  const fx = $('uniFx');
  const overlay = fx.getContext('2d');
  const panel = $('sectorPins');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const colors = ['#b2cee3','#ff8073','#c395ff'];
  const pins = [];
  let yaw = -.53, pitch = .42, spin = .20, zoom = 1;
  let visible = false, drawing = 0, drag, last = 0, lastMesh = 0, dirty = true;
  let size = 0, renderer, loading, message, film;
  let sectors = [], selected = 0;
  let seed = 937;
  const random = () => (seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296;
  const stars = Array.from({length:360}, () => [random(),random(),random()]);
  const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
  const owner = i => {
    const [a,b] = sectors[i] || [0,0];
    return a===b ? 0 : a>b ? 1 : 2;
  };

  function decode(buffer) {
    const source = new DataView(buffer);
    const blocks = [];
    let offset = 0;
    while (offset < buffer.byteLength) {
      const n = source.getUint32(offset,true), count = source.getUint32(offset+4,true);
      if (!n || !count || n>65535 || count%3 || count>1200000) throw Error('Geometry');
      offset += 8;
      const xyz = new Int16Array(buffer.slice(offset,offset+n*6));
      offset += n*6;
      const indices = new Uint16Array(buffer.slice(offset,offset+count*2));
      offset += count*2;
      const colors = new Uint8Array(buffer,offset,count);
      offset += count;
      blocks.push({xyz,indices,colors});
    }
    return blocks;
  }

  // Los tres ejes sirven para la malla, las balizas y las trayectorias de las naves.
  function axes(time) {
    const drift = reduced.matches || drag ? 0 : .055*Math.sin(time*.00039);
    const a = yaw+(renderer?drift:0), b = pitch, c = spin + (film && !reduced.matches ? .7*Math.sin(Math.PI*clamp((time-film.start)/5000,0,1)) : 0);
    const x = [Math.cos(a),0,-Math.sin(a)];
    const y = [Math.sin(a)*Math.sin(b),-Math.cos(b),Math.cos(a)*Math.sin(b)];
    const z = [Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)];
    return [
      x.map((v,i)=>v*Math.cos(c)+y[i]*Math.sin(c)),
      y.map((v,i)=>v*Math.cos(c)-x[i]*Math.sin(c)),
      z
    ];
  }

  function hardware(gl, blocks) {
    function shader(type, source) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error('Shader');
      return s;
    }
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER,`
      attribute vec3 position, color;
      uniform vec3 axisX, axisY, axisZ;
      uniform float scale;
      varying vec3 albedo, panel;
      void main(){
        panel=position/500.;
        gl_Position=vec4(dot(panel,axisX)*scale,-dot(panel,axisY)*scale,
                         -dot(panel,axisZ)/70.,1.);
        albedo=color;
      }`));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      varying vec3 albedo, panel;
      uniform vec3 axisZ;
      uniform float time;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.23,66.1)))*2155.77);}
      void main(){
        vec2 st=vec2(atan(panel.y,panel.x)*30., length(panel.xy)*1.7+panel.z*2.);
        vec2 grid=fract(st);
        float tile=hash(floor(st));
        float seam=step(min(grid.x,grid.y),.035);
        float rim=pow(max(0.,1.-abs(dot(normalize(panel),axisZ))),3.);
        vec3 base=albedo*(.84+.23*tile-.26*seam);
        vec3 gleam=vec3(.21,.32,.49)*rim*smoothstep(.03,.65,albedo.b);
        float lamp=step(.987,tile)*step(.82,grid.x)*step(.1,grid.y)*step(grid.y,.73);
        vec3 light=mix(vec3(.35,.8,1.),vec3(1.,.51,.1),step(albedo.b,albedo.r));
        gl_FragColor=vec4(base+gleam+light*lamp*(.76+.24*sin(time+30.*tile)),1.);
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Program');
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    const ptr = name => gl.getUniformLocation(program,name);
    const uniforms = ['axisX','axisY','axisZ','scale','time'].map(ptr);
    const n = blocks.reduce((sum,b)=>sum+b.indices.length,0);
    const raw = new ArrayBuffer(n*10);
    const view = new DataView(raw);
    let at = 0;
    for (const {xyz,indices,colors} of blocks) {
      for (let i=0;i<indices.length;i++) {
        const c = i-i%3;
        for (let k=0;k<3;k++) {
          view.setInt16(at+2*k,xyz[indices[i]*3+k],true);
          view.setUint8(at+6+k,colors[c+k]);
        }
        at+=10;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,raw,gl.STATIC_DRAW);
    for (const [name,type,normalized,offset] of [['position',gl.SHORT,false,0],['color',gl.UNSIGNED_BYTE,true,6]]) {
      const loc = gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,3,type,normalized,10,offset);
    }
    return (basis,k,time) => {
      gl.viewport(0,0,size,size);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      basis.forEach((v,i)=>gl.uniform3fv(uniforms[i],v));
      gl.uniform1f(uniforms[3],k*2/size);
      gl.uniform1f(uniforms[4],time*.002);
      gl.drawArrays(gl.TRIANGLES,0,n);
    };
  }

  // Si WebGL está desactivado se proyectan los triángulos con un búfer de profundidad.
  function software(ctx, blocks) {
    const blockSize = Math.max(...blocks.map(b=>b.xyz.length));
    const pos = new Float32Array(blockSize);
    let image, pixels, depth;
    return ([x,y,z],k) => {
      if (!image || image.width!==size) {
        image=ctx.createImageData(size,size);
        pixels=new Uint32Array(image.data.buffer);
        depth=new Float32Array(size*size);
      }
      pixels.fill(0);
      depth.fill(-40000);
      for (const {xyz,indices,colors} of blocks) {
        for (let i=0;i<xyz.length;i+=3) {
          const a=xyz[i],b=xyz[i+1],c=xyz[i+2];
          pos[i]=size/2+(x[0]*a+x[1]*b+x[2]*c)*k/500;
          pos[i+1]=size/2+(y[0]*a+y[1]*b+y[2]*c)*k/500;
          pos[i+2]=z[0]*a+z[1]*b+z[2]*c;
        }
        for (let i=0;i<indices.length;i+=3) {
          const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
          const u=pos[a],v=pos[a+1],w=pos[a+2];
          const dx=pos[b]-u,dy=pos[b+1]-v,dz=pos[b+2]-w;
          const ex=pos[c]-u,ey=pos[c+1]-v,ez=pos[c+2]-w;
          const det=dx*ey-dy*ex;
          if (Math.abs(det)<.001) continue;
          const left=Math.max(0,Math.ceil(u+Math.min(0,dx,ex)));
          const right=Math.min(size-1,u+Math.max(0,dx,ex));
          const top=Math.max(0,Math.ceil(v+Math.min(0,dy,ey)));
          const bottom=Math.min(size-1,v+Math.max(0,dy,ey));
          const rgb=0xff000000|(colors[i+2]<<16)|(colors[i+1]<<8)|colors[i];
          for(let row=top;row<=bottom;row++) {
            for(let col=left;col<=right;col++){
              const f=((col-u)*ey-(row-v)*ex)/det;
              const g=((row-v)*dx-(col-u)*dy)/det;
              if (f<0 || g<0 || f+g>1) continue;
              const q=w+f*dz+g*ez, id=row*size+col;
              if (depth[id]<q) {depth[id]=q;pixels[id]=rgb;}
            }
          }
        }
      }
      ctx.putImageData(image,0,0);
    };
  }

  async function load() {
    const gl = canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
    const lite = !gl || Graphics.mode!=='high' || innerWidth<780 || navigator.connection?.saveData;
    const variant = lite ? 'lite' : 'full';
    message = t('Cargando malla…','Loading mesh…');
    $('meshState').textContent = message;
    const response = await fetch('war/unicron-'+variant+'.bin?v=11');
    if (!response.ok) throw Error('Model');
    const blocks = decode(await response.arrayBuffer());
    if (!blocks.length) throw Error("Empty mesh");
    renderer = gl ? hardware(gl,blocks) : software(canvas.getContext('2d'),blocks);
    renderer.fast = !!gl;
    message = lite ? t('3D · Ligero','3D · Lite') : '3D · HD';
    $('meshState').textContent = message;
    $('warFallback').hidden = true;
    $('uniPlus').disabled=$('uniMinus').disabled=false;
    size=0;
    dirty=true;
  }

  // Las descargas parten del anillo y convergen en la boca de Unicron.
  // Los puntos de origen siguen la cámara de la escena.
  function finale(ctx,project,glow,center,k,t) {
    const color=colors[film.side];
    const [cx,cy]=center;
    if (reduced.matches) {
      glow(cx,cy,30*k,color+'66');
      return;
    }
    if (t>.37 && !film.pulse) {
      film.pulse=true;
      SFX.play('secure');
    }
    ctx.save();
    ctx.lineCap='round';
    for (let i=0;i<8;i++) {
      const a=i/8*tau;
      const [x,y]=project(53*Math.sin(a),53*Math.cos(a),0);
      const q=clamp((t-.026*(i%4))/.33,0,1);
      const f=clamp(1-(t-.36)*5,0,1);
      if (!q || !f) continue;
      const mx=(cx+x)*.5+(cy-y)*.16;
      const my=(cy+y)*.5-(cx-x)*.16;
      const u=1-q;
      const px=u*u*x+2*u*q*mx+q*q*cx;
      const py=u*u*y+2*u*q*my+q*q*cy;
      ctx.globalAlpha=f;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo(u*x+q*mx,u*y+q*my,px,py);
      ctx.lineWidth=k*1.2;
      ctx.strokeStyle=color+'3a';
      ctx.stroke();
      ctx.lineWidth=Math.max(1,k*.22);
      ctx.strokeStyle=color;
      ctx.stroke();
      glow(px,py,k*4,color+'ce');
      glow(x,y,k*7,color+'90');
    }
    const burst=clamp((t-.37)/.55,0,1);
    if (burst) {
      ctx.globalAlpha=Math.pow(1-burst,2);
      ctx.strokeStyle=color;
      for(let j=0;j<3;j++) {
        const radius=k*(104-j*10)*Math.sqrt(burst);
        ctx.beginPath();
        ctx.ellipse(cx,cy,radius,radius*.68,-.54,0,tau);
        ctx.lineWidth=(j===0 ? .8 : .2)*k;
        ctx.stroke();
      }
      glow(cx,cy,k*42,color+'bf');
      for(const [a,s,n] of stars.slice(0,120)) {
        const r=(.5+n)*burst*65*k;
        const dx=Math.cos(a*tau),dy=Math.sin(a*tau);
        ctx.beginPath();
        ctx.moveTo(cx+dx*r,cy+dy*r);
        ctx.lineTo(cx+dx*(r+4*k*s),cy+dy*(r+4*k*s));
        ctx.lineWidth=Math.max(1,k*.25);
        ctx.stroke();
      }
    }
    ctx.restore();
    glow(cx,cy,k*26,color+'52');
  }

  function update(now) {
    if (!visible) return;
    drawing=requestAnimationFrame(update);
    if (document.hidden || (!dirty && now-last < (film||drag ? 22 : 48))) return;
    last = now;
    const px=surface.clientWidth;
    if (!px) return;
    const resolution=Math.round(Math.min(renderer?.fast?1280:680,px*Math.min(devicePixelRatio||1,1.8)));
    if (!dirty && reduced.matches && !film && size===resolution) return;
    if (size!==resolution) {
      size=resolution;
      fx.width=fx.height=canvas.width=canvas.height=size;
      dirty=true;
    }
    const time=reduced.matches ? 0 : now;
    const elapsed=film ? (now-film.start)/5000 : 0;
    const basis=axes(time);
    const k=size/132*zoom*(1+(renderer && film?.side && !reduced.matches ? Math.sin(Math.PI*Math.min(elapsed,1))*.42 : 0));
    if (renderer && (dirty || (!reduced.matches && now-lastMesh>(renderer.fast?45:145)))) {
      renderer(basis,k,time);
      lastMesh=now;
    }
    dirty=false;
    const project = (a,b,c) => basis.map((v,j) => (a*v[0]+b*v[1]+c*v[2])*k+(j<2?size/2:0));
    const ctx=overlay;
    ctx.clearRect(0,0,size,size);
    function glow(x,y,r,color) {
      const light=ctx.createRadialGradient(x,y,0,x,y,r);
      light.addColorStop(0,color);
      light.addColorStop(1,'transparent');
      ctx.fillStyle=light;
      ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    ctx.globalCompositeOperation='lighter';
    const center=project(0,0,25);
    if (center[2]>0) glow(center[0],center[1],k*(11+Math.sin(time*.002)), '#ff6b2375');
    for (const [x,y,r] of stars) {
      if (Math.hypot(x-.5,y-.5)<.29) continue;
      ctx.fillStyle='rgba(180,212,255,'+(.28+r*.5)+')';
      ctx.fillRect(size*x,size*y,r*1.6,r*1.6);
    }
    for (let i=0;i<9;i++) {
      const a=i/8*tau;
      const [x,y] = i===8 ? center : project(53*Math.sin(a),53*Math.cos(a),0);
      const pin=pins[i];
      pin.style.left=(x*100/size)+'%';
      pin.style.top=(y*100/size)+'%';
      const side=owner(i);
      if (side || i===selected) glow(x,y,(i===selected?7:4)*k,colors[side]+'66');
      if (reduced.matches || film) continue;
      const [red,blue]=sectors[i]||[0,0];
      if ((!red || !blue) && selected!==i) continue;
      // Escoltas y trazadoras alrededor de los sectores disputados.
      for (let q=0;q<2;q++) {
        const angle=time*.00068+i+q*Math.PI;
        const vx=Math.cos(angle)*k*10, vy=Math.sin(angle)*k*6;
        ctx.fillStyle=colors[q+1];
        ctx.beginPath();
        ctx.moveTo(x+vx-vy*.58,y+vy+vx*.26);
        ctx.lineTo(x+vx*1.17,y+vy*1.17);
        ctx.lineTo(x+vx*.83,y+vy*.83);
        ctx.fill();
        const f=(time/2000+i*.52+q*.5)%1;
        if(f<.21) {
          ctx.strokeStyle=colors[q+1];
          ctx.lineWidth=Math.max(1,k*.24);
          ctx.beginPath();
          ctx.moveTo(x+vx*(1-f*9),y+vy*(1-f*9));
          ctx.lineTo(x+vx*(.6-f*9),y+vy*(.6-f*9));
          ctx.stroke();
        }
      }
    }
    if(film){
      finale(ctx,project,glow,center,k,elapsed);
      glow(size/2,size/2,size*.63, colors[film.side]+'5a');
      if (elapsed>=1) stopFilm();
    }
  }

  function reset() {
    yaw=-.53; pitch=.42; spin=.20; zoom=1; dirty=true;
  }

  for (let i=0;i<9;i++) {
    const pin = document.createElement('button');
    pin.textContent = String(i+1).padStart(2,'0');
    pin.onclick = () => selectSector(i);
    panel.appendChild(pin);
    pins.push(pin);
  }
  $('uniReset').onclick = reset;
  $('uniMinus').onclick = () => { zoom=clamp(zoom-.1,.77,1.25); dirty=true; };
  $('uniPlus').onclick = () => { zoom=clamp(zoom+.1,.77,1.25); dirty=true; };
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    renderer=null;
    $('warFallback').hidden=false;
    $('meshState').textContent=t('Vista táctica','Tactical view');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    loading=null;
    if (visible) requestModel();
  });
  function requestModel() {
    if (loading) return;
    loading=load().catch(()=>{
      loading=null;
      reset();
      $('meshState').textContent=t('Vista táctica','Tactical view');
      $('warFallback').hidden=false;
      $('uniPlus').disabled=$('uniMinus').disabled=true;
    });
  }
  surface.onpointerdown = e => {
    if (e.target.closest('button') || film || !renderer) return;
    drag={x:e.clientX,y:e.clientY,yaw,pitch};
    surface.setPointerCapture(e.pointerId);
  };
  surface.onpointermove = e => {
    if (!drag) return;
    yaw=clamp(drag.yaw+(drag.x-e.clientX)*.006,-.95,.95);
    pitch=clamp(drag.pitch+(e.clientY-drag.y)*.006,-.81,.81);
    dirty=true;
  };
  surface.onlostpointercapture=surface.onpointercancel=surface.onpointerup=()=>{drag=null;dirty=true;};
  surface.onwheel=e=>{
    if (film || !renderer) return;
    e.preventDefault();
    zoom=clamp(zoom-e.deltaY*.00075,.77,1.25);
    dirty=true;
  };
  function stopFilm(){
    film=null;
    $('warFilm').hidden=true;
    panel.hidden=false;
    reset();
  }
  $('skipWar').onclick=stopFilm;
  return {
    show() {
      if (visible) return;
      visible=true;
      requestModel();
      dirty=true;
      drawing=requestAnimationFrame(update);
    },
    set(rows,index,names) {
      sectors=rows;selected=index;dirty=true;
      pins.forEach((pin,i)=>{
        pin.dataset.t=owner(i);
        pin.setAttribute('aria-pressed',String(i===index));
        pin.setAttribute('aria-label',names[i]);
        pin.title=names[i];
      });
    },
    finish(side,sweep=false) {
      if(!visible || !side) return;
      film={side,start:performance.now(),pulse:false};
      if (!reduced.matches) SFX.play('charge');
      $('warFilmTitle').textContent=sweep ? t('Dominio total · 9 de 9','Total control · 9 of 9') :
        t('Victoria de la semana anterior','Last week’s winner');
      $('warWinner').textContent=side===1?'AUTOBOTS':'DECEPTICONS';
      $('warWinner').style.color=colors[side];
      panel.hidden=true;
      $('warFilm').hidden=false;
      dirty=true;
    },
    hide() {
      visible=false;
      cancelAnimationFrame(drawing);
      stopFilm();
    }
  };
}
