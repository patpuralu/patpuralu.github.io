/*This asset has no parent transforms, skinning, external buffers or animation. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const stage = $('orbit'), canvas = $('planet'), dialog = $('observatory');
  const es = document.documentElement.lang === 'es';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const home = stage.parentElement;
  const initial = {yaw: -1.02, pitch: .18, zoom: 1};
  let view = {...initial}, spin = !motion.matches, frame, last, visible = true, drag;
  let paint, renderer, loading, still=false;
  // OAuth returns to the chat. Wait until the globe is actually requested.
  let deferred=['#comms','#analytics','#terminal'].includes(location.hash);
  const light=()=>document.documentElement.dataset?.quality==='lite';
  const full=()=>document.documentElement.dataset?.quality==='full';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const vertex = `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 uv;
    layout(location=3) in vec2 uv1;
    uniform mat3 rotation;
    uniform vec2 projection;
    uniform float scale;
    out vec3 N,P;
    out vec2 tex,lightTex;
    void main(){
      P=rotation*(position*scale);
      N=rotation*normal;
      tex=uv; lightTex=uv1;
      float w=4.2-P.z;
      gl_Position=vec4(P.xy*projection,(3.2-P.z)*1.25-1.6,w);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 N,P;
    in vec2 tex,lightTex;
    uniform sampler2D diffuse,emission,bump,metal;
    uniform vec3 power;
    uniform vec3 edge;
    uniform float relief;
    uniform bool transparent,hasMetal;
    out vec4 pixel;
    void main(){
      vec4 base=texture(diffuse,tex);
      if(transparent && base.a<.32)discard;
      vec3 n=normalize(N);
      vec3 d1=dFdx(P),d2=dFdy(P);
      vec2 t1=dFdx(tex),t2=dFdy(tex);
      vec3 T=cross(d2,n)*t1.x+cross(n,d1)*t2.x;
      vec3 B=cross(d2,n)*t1.y+cross(n,d1)*t2.y;
      float inv=inversesqrt(max(1.e-14,max(dot(T,T),dot(B,B))));
      vec2 slope=texture(bump,tex).xy*2.-1.;
      n=normalize(n+(T*slope.x+B*slope.y)*inv*relief);
      vec3 eye=normalize(vec3(0.,0.,4.2)-P);
      vec3 key=normalize(vec3(-.72,.8,.44));
      vec3 back=normalize(vec3(.92,.28,-.45));
      float rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
      float shine=pow(max(0.,dot(n,normalize(eye+key))),18.);
      float rough=hasMetal ? texture(metal,tex).g : .6;
      vec3 light=vec3(.13,.19,.32)+vec3(1.38,1.64,1.94)*max(dot(n,key),0.)
                     +edge*max(dot(n,back),0.);
      vec3 col=base.rgb*light+vec3(.46,.69,1.)*shine*(.82-.58*rough);
      col+=rim*mix(vec3(.1,.45,.87),edge*.52,smoothstep(-.1,.85,P.x))*.73;
      vec3 e=texture(emission,lightTex).rgb;
      col+=e*e*power;
      pixel=vec4(1.-exp(-col*1.35),1.);
    }`;
  async function build(gl, bytes) {
    const data=new DataView(bytes);
    if(data.getUint32(0,true)!==0x46546c67 || data.getUint32(8,true)!==bytes.byteLength) throw Error('GLB');
    const size=data.getUint32(12,true);
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)));
    const block=i=>{
      const v=doc.bufferViews[i];
      return new Uint8Array(bytes,28+size+(v.byteOffset||0),v.byteLength);
    };
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src); gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const loc=name=>gl.getUniformLocation(program,name);
    const uniforms=Object.fromEntries(['rotation','projection','scale','power','relief','transparent','hasMetal','edge'].map(x=>[x,loc(x)]));
    ['diffuse','emission','bump','metal'].forEach((name,i)=>gl.uniform1i(loc(name),i));
    const textures=new Map();
    const images=[];
    // Decode at most three textures at once to avoid a large temporary memory spike.
    async function uploadImage(image){
      const id=image.bufferView;
      if(textures.has(id))return textures.get(id);
      const blob=new Blob([block(image.bufferView)],{type:image.mimeType});
      const bmp=await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
      const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bmp);bmp.close();
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      textures.set(id,t);
      return t;
    }
    for(let i=0;i<doc.images.length;i+=3){
      images.push(...await Promise.all(doc.images.slice(i,i+3).map(uploadImage)));
    }
    const texture=t=>t ? images[doc.textures[t.index].source] : images[0];
    const meshes=doc.nodes.map(node=>{
      const prim=doc.meshes[node.mesh].primitives[0], attr=prim.attributes;
      const m=doc.materials[prim.material], p=m.pbrMetallicRoughness;
      const vao=gl.createVertexArray();gl.bindVertexArray(vao);
      function upload(index,target){
        const a=doc.accessors[index];
        gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,block(a.bufferView),gl.STATIC_DRAW);
        return a;
      }
      [attr.POSITION,attr.NORMAL,attr.TEXCOORD_0,attr.TEXCOORD_1].forEach((index,i)=>{
        if(index==null)return;
        const a=upload(index,gl.ARRAY_BUFFER);gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,i<2?3:2,a.componentType,!!a.normalized,doc.bufferViews[a.bufferView].byteStride||0,0);
      });
      if(attr.TEXCOORD_1==null){
        const a=doc.accessors[attr.TEXCOORD_0];gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3,2,a.componentType,!!a.normalized,0,0);
      }
      const indices=upload(prim.indices,gl.ELEMENT_ARRAY_BUFFER);
      const strength=m.extensions?.KHR_materials_emissive_strength?.emissiveStrength||1;
      return {vao,indices,scale:node.scale[0]/10,transparent:m.alphaMode==='BLEND',
        textures:[p.baseColorTexture,m.emissiveTexture,m.normalTexture,p.metallicRoughnessTexture].map(texture),
        power:(m.emissiveFactor||[0,0,0]).map(x=>x*5.1*Math.sqrt(strength)),
        relief:m.normalTexture?.scale||0,hasMetal:!!p.metallicRoughnessTexture};
    });
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
    return ({yaw,pitch,zoom})=>{
      const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);
      const w=canvas.width,h=canvas.height, k=3.12*zoom*Math.min(w,h);
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(uniforms.edge,document.documentElement.dataset.faction==='decepticons'?[1.09,.28,2.4]:[1.8,.22,.33]);
      gl.uniform2f(uniforms.projection,k/w,k/h);
      gl.uniformMatrix3fv(uniforms.rotation,false,[c,b*s,-a*s,0,a,b,s,-b*c,a*c]);
      for(const m of meshes){
        gl.bindVertexArray(m.vao);
        m.textures.forEach((tex,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);});
        gl.uniform3fv(uniforms.power,m.power);gl.uniform1f(uniforms.relief,m.relief);
        gl.uniform1i(uniforms.transparent,m.transparent);gl.uniform1i(uniforms.hasMetal,m.hasMetal);
        gl.uniform1f(uniforms.scale,m.scale);
        gl.drawElements(gl.TRIANGLES,m.indices.count,m.indices.componentType,0);
      }
    };
  }
  function draw(){
    if(!paint||still)return;
    const dpr=Math.min(devicePixelRatio||1,full()?2:1.25,1600/Math.max(1,canvas.clientWidth),1200/Math.max(1,canvas.clientHeight));
    const w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
    if(!w||!h)return;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    paint(view);positionPins();
    const angle=Math.round((view.yaw*180/Math.PI%360+360)%360)%360;
    const heading=String(angle).padStart(3,'0')+'°';
    if($('heading').textContent!==heading)$('heading').textContent=heading;
  }
  function tick(now){
    if(!last||now-last>=(full()?32:48)){
      if(last)view.yaw+=Math.min(now-last,80)*.00011;
      last=now;draw();
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);last=0;
    $('play').textContent=spin?'Ⅱ':'▶';
    $('play').ariaLabel=spin?(es?'Pausar giro':'Pause rotation'):(es?'Iniciar giro':'Start rotation');
    if(!still && paint && visible && spin && !drag && !highlighted && !document.hidden)frame=requestAnimationFrame(tick);
  }
  function adjust(x,y,z=0){
    stopFlight();
    view.yaw+=x;view.pitch=clamp(view.pitch+y,-1.55,1.55);
    view.zoom=clamp(view.zoom+z,.65,2.4);draw();
  }
  new ResizeObserver(()=>{draw();positionPins();}).observe(stage);
  function updateLighting(){
    const preview=stage.querySelector('.planet-preview');
    const purple=document.documentElement.dataset.faction==='decepticons';
    const src=purple?'../assets/cybertron-decepticons.webp':'../assets/cybertron.webp';
    if(preview && preview.getAttribute('src')!==src)preview.setAttribute('src',src);
    draw();
  }
  document.addEventListener('os:faction',updateLighting);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;sync();
    if(visible && deferred && !document.hidden && document.readyState==='complete'){
      deferred=false;if(!still&&!paint)load();
    }
  }).observe(stage);
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',()=>{spin=!motion.matches;sync();});
  canvas.onpointerdown=e=>{
    if(!paint || !e.isPrimary || e.button!==0)return;
    stopFlight();drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);sync();
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    adjust((e.clientX-drag.x)*.009,(e.clientY-drag.y)*.009);
    drag.x=e.clientX;drag.y=e.clientY;
  };
  canvas.onlostpointercapture=()=>{drag=null;sync();};
  $('play').onclick=()=>{stopFlight();spin=!spin;sync();};
  $('plus').onclick=()=>adjust(0,0,.2);
  $('minus').onclick=()=>adjust(0,0,-.2);
  $('resetPlanet').onclick=()=>{stopFlight();view={...initial};draw();};
  canvas.onkeydown=e=>{
    const op={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12],'+':[0,0,.2],'-':[0,0,-.2]}[e.key];
    if(op){e.preventDefault();adjust(...op);}
  };
  // Illustrative latitude / longitude in the GLB coordinate system (radians).
  const cities=[
    ['Iacon', .57, .43, 'WiFi Panel ESP32','proyectos/wifi-panel-esp32.html'],
    ['Metroplex',-.33,.83,'IBICE Watchdog','proyectos/ibice-watchdog.html'],
    ['Tyger Pax', .52, 2.71, 'ShockNet','https://github.com/patpuralu/ShockNet'],
    ['Crystal City',-.62,-1.69,'Titanfall Nexus','https://titanfallnexus.github.io'],
    ['Kaon', .12,1.67,'ShockwaveTR','proyectos/shockwavetr.html'],
    ['Tarn', -.50,-2.98,'ASM Viewer','proyectos/asmviewer.html'],
    ['Polyhex',.74,-.87,'HexTool','proyectos/hextool.html']
  ].map(([city,lat,lon,name,url],idx)=>({
    city,lat,lon,url,number:String(idx+1).padStart(2,'0'),
    project:cyberPrefs.projects.find(p=>p.name===name)
  })).filter(c=>c.project);
  const local=(a,b)=>es?a:b;
  let selected=cities[0], cameraFrame=0, wasSpinning=false, highlighted=false;
  const make=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
  for(const c of cities){
    const pin=make('button',c.number);
    pin.type='button';pin.className='city-pin';pin.dataset.side=c.project.side;
    pin.setAttribute('aria-label',c.city+' · '+c.project.name);pin.title=c.city+' · '+c.project.name;
    pin.onclick=()=>openMap(c);
    // Pause a moving target while it is being pointed at or reached by keyboard.
    const hold=()=>{highlighted=true;sync();};
    const release=()=>{highlighted=false;sync();};
    pin.onpointerenter=hold;pin.onpointerleave=release;pin.onfocus=hold;pin.onblur=release;
    $('cityPins').append(pin);
    const choice=make('button',c.city);
    choice.type='button';choice.dataset.side=c.project.side;
    choice.prepend(make('small',c.number));choice.onclick=()=>pick(c);
    $('cityList').append(choice);
    c.pin=pin;c.choice=choice;
  }
  function positionPins(){
    const moving=paint&&!still;
    const {yaw,pitch,zoom}=moving?view:initial;
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!width||!height)return;
    const k=3.12*zoom*Math.min(width,height)/2, a=Math.cos(pitch), b=Math.sin(pitch);
    for(const c of cities){
      // Same yaw, pitch and perspective divide as the vertex shader.
      const x=Math.cos(c.lat)*Math.sin(c.lon+yaw);
      const y=Math.sin(c.lat), z=Math.cos(c.lat)*Math.cos(c.lon+yaw);
      const depth=b*y+a*z, f=k/(4.2-depth);
      const px=width/2+x*f, py=height/2-(a*y-b*z)*f;
      const hidden=depth<.34||px<18||px>width-18||py<57||py>height-54;
      if(c.pin.hidden!==hidden)c.pin.hidden=hidden;
      if(!hidden)c.pin.style.transform='translate3d('+px.toFixed(1)+'px,'+py.toFixed(1)+'px,0) translate(-50%,-50%)';
    }
  }
  function stopFlight(){cancelAnimationFrame(cameraFrame);cameraFrame=0;}
  function centerCity(c){
    stopFlight();
    if(!paint||still)return;
    const start={...view},startTime=performance.now();
    const delta=Math.atan2(Math.sin(-c.lon-start.yaw),Math.cos(-c.lon-start.yaw));
    const step=now=>{
      const u=motion.matches?1:clamp((now-startTime)/710,0,1),t=u*u*(3-2*u);
      view.yaw=start.yaw+delta*t;
      view.pitch=start.pitch+(c.lat-start.pitch)*t;
      view.zoom=start.zoom+(1.08-start.zoom)*t;
      draw();cameraFrame=u===1?0:requestAnimationFrame(step);
    };
    if(motion.matches)step(startTime);else cameraFrame=requestAnimationFrame(step);
  }
  function savedState(){
    const saved=cyberPrefs.has(selected.project.name);
    $('citySave').textContent=saved?local('★ Guardado','★ Saved'):local('☆ Guardar','☆ Save');
    $('citySave').setAttribute('aria-pressed',String(saved));
  }
  function pick(c){
    selected=c;spin=false;highlighted=false;sync();
    const p=c.project;
    for(const other of cities){
      other.choice.setAttribute('aria-pressed',String(c===other));
      other.pin.classList.toggle('selected',c===other);
    }
    $('cityProject').dataset.side=p.side;
    $('citySector').textContent=c.city+' / '+p.side;
    $('cityName').textContent=p.name;$('cityText').textContent=p.description;
    $('cityTags').replaceChildren(...p.tags.map(tag=>make('span',tag)));
    const link=$('cityLink');
    link.href=c.url;link.target=c.url.startsWith('https:')?'_blank':'_self';link.rel='noopener noreferrer';
    $('cityAsk').textContent=local('Preguntar a ','Ask ')+(p.side==='autobots'?'Optimus':'Megatron')+' →';
    savedState();centerCity(c);
  }
  function openMap(c=selected){
    if(deferred&&!still){deferred=false;load();}
    if(!dialog.open){
      wasSpinning=spin;
      $('mapView').append(stage);
      $('expand').textContent=local('Cerrar ×','Close ×');
      dialog.showModal();
      $('expand').focus({preventScroll:true});
    }
    pick(c);draw();positionPins();
  }
  $('citySave').onclick=()=>cyberPrefs.toggle(selected.project.name);
  document.addEventListener('os:saved',savedState);
  $('cityAsk').onclick=event=>{
    event.preventDefault();
    const p=selected.project;
    dialog.close();
    document.querySelector('[data-channel="'+(p.side==='autobots'?'optimus':'megatron')+'"]').click();
    $('ask').value=local('¿Cómo funciona '+p.name+'?','How does '+p.name+' work?');
    requestAnimationFrame(()=>{$('comms').scrollIntoView({block:'start'});$('ask').focus({preventScroll:true});});
  };
  $('expand').onclick=()=>dialog.open?dialog.close():openMap();
  dialog.onclose=()=>{
    stopFlight();home.append(stage);$('expand').textContent='Cybertron Explorer ⤢';
    for(const c of cities)c.pin.classList.remove('selected');
    spin=wasSpinning;highlighted=false;sync();draw();positionPins();
    if(location.hash==='#explorer')history.replaceState(null,'',location.pathname+location.search);
  };
  if(location.hash==='#explorer')openMap();
  window.addEventListener('hashchange',()=>{if(location.hash==='#explorer'&&!dialog.open)openMap();});
  function fallback(){
    paint=null;sync();positionPins();stage.classList.remove('rendered');$('orbitState').textContent=es?'Vista previa':'Preview';
  }
  // Some hosts serve the .gz already decoded. Check the signature before inflating.
  async function readModel(signal){
    if(typeof DecompressionStream==='function'){
      try{
        const response=await fetch('../assets/cybertron.glb.gz',{signal,priority:'low'});
        if(!response.ok)throw Error('Packed GLB');
        const packed=await response.arrayBuffer();
        const header=new Uint8Array(packed,0,4);
        const bytes=header[0]===31 && header[1]===139?
          await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():packed;
        const view=new DataView(bytes);
        if(view.getUint32(0,true)===0x46546c67 && view.getUint32(8,true)===bytes.byteLength)return bytes;
      }catch(error){if(signal.aborted)throw error;}
    }
    const original=await fetch('../assets/cybertron.glb',{signal,priority:'low'});
    if(!original.ok)throw Error('GLB '+original.status);
    return original.arrayBuffer();
  }
  async function load(){
    if(loading||still)return;
    const task=new AbortController();loading=task;
    $('orbitState').disabled=true;
    $('orbitState').textContent=es?'Cargando 3D…':'Loading 3D…';
    try{
      renderer=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
      if(location.protocol==='file:'){
        fallback();
        $('orbitState').textContent=es?'Vista previa · Abre con Live Server para ver el 3D':'Preview · Open with Live Server to see 3D';
        return;
      }
      if(!renderer)return fallback();
      const bytes=await readModel(task.signal);
      if(task.signal.aborted)return;
      paint=await build(renderer,bytes);
      if(!still){stage.classList.add('rendered');draw();sync();if(dialog.open)centerCity(selected);}
    }catch(error){
      if(!task.signal.aborted){console.warn('Cybertron',error);fallback();}
    }finally{
      loading=null;
      if(task.signal.aborted&&!still&&!paint)load();
    }
  }
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();fallback();});
  canvas.addEventListener('webglcontextrestored',load);
  function applyQuality(){
    still=light();
    if(still){
      stopFlight();positionPins();
      loading?.abort();sync();
      stage.classList.remove('rendered');
      const size=typeof DecompressionStream==='function'?'7.7':'11.2';
      $('orbitState').textContent=(es?'Activar 3D · ':'Enable 3D · ')+size+' MB';
      $('orbitState').disabled=false;
      $('orbitState').onclick=()=>cyberPrefs.setQuality('full');
    }else if(paint){
      stage.classList.add('rendered');draw();sync();
    }else if(!deferred)load();
  }
  window.addEventListener('load',()=>{
    if(!deferred)return;
    requestAnimationFrame(()=>{
      const r=stage.getBoundingClientRect();
      if(deferred && r.bottom>0 && r.top<window.innerHeight){
        deferred=false;if(!still&&!paint)load();
      }
    });
  });
  document.addEventListener('os:quality',applyQuality);
  updateLighting();applyQuality();positionPins();
})();
