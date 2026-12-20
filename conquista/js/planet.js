/* WebGL 2 renderer for the existing portfolio GLB. Borders follow the mesh. */
const Planet = (() => {
  'use strict';

  const canvas = document.getElementById('planet');
  const vertex = `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 uv;
    layout(location=3) in vec2 uv1;
    uniform mat3 rotation;
    uniform vec2 projection;
    uniform float scale;
    uniform vec4 basins[60];
    uniform int basinCount;
    out vec3 N,P,localPos;
    out vec2 tex,lightTex;
    void main(){
      localPos=position;
      vec3 dir=normalize(position);
      float depth=0.;
      // Se desplazan solo los vértices próximos a una ciudad dañada.
      for (int i=0; i<60; ++i) {
        if (i>=basinCount) break;
        float proximity=dot(dir,basins[i].xyz);
        float level=basins[i].w;
        float cut=smoothstep(.998-.00142*level,.9995,proximity);
        depth=max(depth,cut*(.012+.014*level));
      }
      P=rotation*(position*scale*(1.-depth));
      N=rotation*normal;
      tex=uv; lightTex=uv1;
      float w=4.2-P.z;
      gl_Position=vec4(P.xy*projection,(3.2-P.z)*1.25-1.6,w);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 N,P,localPos;
    in vec2 tex,lightTex;
    uniform sampler2D diffuse,emission,bump,metal;
    uniform vec3 power;
    uniform vec3 edge;
    uniform vec4 regions[20];
    uniform vec3 wave;
    uniform vec4 strike;
    uniform mat3 rotation;
    uniform float damage[20];
    uniform vec3 sites[60];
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
      vec3 direction=normalize(localPos);
      float first=-2.,second=-2.,team=0.,zone=-1.;
      for(int i=0;i<20;i++){
        float d=dot(direction,regions[i].xyz);
        if(d>first){second=first;first=d;team=regions[i].w;zone=float(i);}
        else second=max(d,second);
      }
      float ring=0.;
      if(zone==wave.x && wave.y<1.){
        float dist=sqrt(max(0.,2.-2.*first));
        float dx=dist-wave.y*1.35;
        if(dx>0.)team=wave.z;
        ring=(1.-smoothstep(.0,.08,abs(dx)))*(1.-wave.y);
      }
      vec3 tint=team<.5?vec3(.20,.53,.73):team<1.5?vec3(1.,.075,.045):vec3(.56,.14,1.);
      float city=1.-smoothstep(.0,.12,sqrt(max(0.,2.-2.*first)));
      col+=tint*city*(.7+1.6*max(0.,dot(n,eye)));
      col+=vec3(.11,.36,.78)*pow(1.-clamp(dot(normalize(P),eye),0.,1.),4.);
      float diff=first-second;
      float line=1.-smoothstep(.001,.0035+fwidth(diff),diff);
      float glow=exp(-diff*37.);
      col=col*(.66+.44*tint)+tint*((team<.5?.036:.175)+.29*glow+1.25*line);

      // Hundimiento escalonado de planchas, borde de acero y núcleo térmico.
      float scar=damage[int(zone)];
      if (scar>0. && first>.90) {
        int base=int(zone)*3;
        vec3 axis=sites[base];
        for(int j=1;j<3;j++){
          vec3 q=sites[base+j];
          if(dot(direction,q)>dot(direction,axis))axis=q;
        }
        vec3 u=normalize(cross(axis,vec3(0.,1.,0.)));
        vec2 plane=vec2(dot(direction,u),dot(direction,cross(axis,u)));
        vec2 tile=floor(plane*94.);
        float pattern=fract(sin(dot(tile,vec2(34.15,71.81)))*137.78);
        float r=length(plane)/(.046+.022*scar)+.14*pattern;
        float edgeLight=1.-smoothstep(.015,.10,abs(r-.89));
        float hole=1.-smoothstep(.81,1.08,r);
        float ember=step(.73,pattern)*(1.-smoothstep(.49,.84,r));
        vec3 steel=vec3(.18,.25,.32)*edgeLight*(.3+pattern);
        vec3 core=vec3(.69,.14,.026)*(ember+.21)*(scar*.45);
        col=col*(1.-.88*hole)+steel+core;
      }
      // Iluminación local del terreno y frente de onda en el espacio del modelo.
      if(strike.x>=0.){
        vec3 axis=regions[int(strike.x)].xyz;
        vec3 beam=strike.z<1.5?vec3(1.,.18,.06):vec3(.59,.23,1.);
        if(strike.w<0.)beam=vec3(.13,.83,1.);
        float d=distance(direction,axis);
        if(strike.w>=0.){
          int base=int(strike.x)*3;
          d=min(distance(direction,sites[base]),min(distance(direction,sites[base+1]),distance(direction,sites[base+2])));
        }
        float age=max(0.,strike.y);
        float peak=pow(1.-abs(strike.y),3.);
        float reach=strike.w>0.?.224:.185;
        float spread=exp(-d*d/(reach*reach));
        float illumination=max(.12,dot(n,normalize(rotation*axis*1.6-P)));
        col+=beam*peak*spread*(.43+illumination*2.7);
        if(strike.y>=0.){
          float radius=(1.-pow(1.-age,2.))*reach*1.38;
          float ripple=1.-smoothstep(.0,.032,abs(d-radius));
          col+=beam*(1.-age)*ripple*1.75;
          col+=vec3(1.,.8,.47)*spread*peak*illumination;
        }
      }
      pixel=vec4(1.-exp(-col*1.35-ring*vec3(.75,1.15,1.4)),1.);
    }`;

  async function build(gl, bytes) {
    const data = new DataView(bytes);
    if (data.getUint32(0, true) !== 0x46546c67 || data.getUint32(8, true) !== bytes.byteLength) throw Error('GLB');
    const size = data.getUint32(12, true);
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size)));
    const block = i => {
      const v = doc.bufferViews[i];
      return new Uint8Array(bytes, 28 + size + (v.byteOffset || 0), v.byteLength);
    };
    const resources = [];
    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const loc = name => gl.getUniformLocation(program, name);
    const uniforms = Object.fromEntries(['strike', 'damage[0]', 'wave', 'regions[0]', 'rotation', 'projection', 'scale', 'power', 'relief', 'transparent', 'hasMetal', 'edge'].map(x => [x, loc(x)]));
    ['diffuse', 'emission', 'bump', 'metal'].forEach((name, i) => gl.uniform1i(loc(name), i));
    const textures = new Map();
    const images = [];

    // Decode at most three textures at once to avoid a large temporary memory spike.
    async function uploadImage(image) {
      const id = image.bufferView;
      if (textures.has(id)) return textures.get(id);
      const blob = new Blob([block(image.bufferView)], {
        type: image.mimeType
      });
      const bmp = await createImageBitmap(blob, {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none'
      });
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      bmp.close();
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      textures.set(id, t);
      return t;
    }
    for (let i = 0; i < doc.images.length; i += 3) {
      images.push(...(await Promise.all(doc.images.slice(i, i + 3).map(uploadImage))));
    }
    const texture = t => t ? images[doc.textures[t.index].source] : images[0];
    const meshes = doc.nodes.map(node => {
      const prim = doc.meshes[node.mesh].primitives[0],
        attr = prim.attributes;
      const m = doc.materials[prim.material],
        p = m.pbrMetallicRoughness;
      const vao = gl.createVertexArray();
      resources.push(() => gl.deleteVertexArray(vao));
      gl.bindVertexArray(vao);

      function upload(index, target) {
        const a = doc.accessors[index];
        const buffer = gl.createBuffer();
        resources.push(() => gl.deleteBuffer(buffer));
        gl.bindBuffer(target, buffer);
        gl.bufferData(target, block(a.bufferView), gl.STATIC_DRAW);
        return a;
      }
      [attr.POSITION, attr.NORMAL, attr.TEXCOORD_0, attr.TEXCOORD_1].forEach((index, i) => {
        if (index == null) return;
        const a = upload(index, gl.ARRAY_BUFFER);
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, i < 2 ? 3 : 2, a.componentType, !!a.normalized, doc.bufferViews[a.bufferView].byteStride || 0, 0);
      });
      if (attr.TEXCOORD_1 == null) {
        const a = doc.accessors[attr.TEXCOORD_0];
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 2, a.componentType, !!a.normalized, 0, 0);
      }
      const indices = upload(prim.indices, gl.ELEMENT_ARRAY_BUFFER);
      const strength = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength || 1;
      return {
        vao,
        indices,
        scale: node.scale[0] / 10,
        transparent: m.alphaMode === 'BLEND',
        textures: [p.baseColorTexture, m.emissiveTexture, m.normalTexture, p.metallicRoughnessTexture].map(texture),
        power: (m.emissiveFactor || [0, 0, 0]).map(x => x * 5.1 * Math.sqrt(strength)),
        relief: m.normalTexture?.scale || 0,
        hasMetal: !!p.metallicRoughnessTexture
      };
    });
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    const fleet = ShipGL.create(gl);
    const basins = new Float32Array(60 * 4);
    const locations = new Float32Array(60 * 3);
    const siteData = loc('sites[0]');
    let lastSize=0;
    const basinCount = loc('basinCount');
    const basinData = loc('basins[0]');
    function paint({
      poses,
      yaw,
      pitch,
      zoom,
      wave,
      damage,
      strike
    }, regions) {
      gl.useProgram(program);
      const c = Math.cos(yaw),
        s = Math.sin(yaw),
        a = Math.cos(pitch),
        b = Math.sin(pitch);
      const w = canvas.width,
        h = canvas.height,
        k = 3.12 * zoom * Math.min(w, h);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(uniforms.edge, document.documentElement.dataset.faction === 'decepticons' ? [1.09, .28, 2.4] : [1.8, .22, .33]);
      gl.uniform4fv(uniforms.strike, strike || [-1, 0, 0, 0]);
      gl.uniform1fv(uniforms['damage[0]'], damage);
      if (lastSize!==damage.length) {
        lastSize=damage.length;
        for(let i=0;i<damage.length;i++) Geometry.sites(i).forEach(({axis},j)=>locations.set(axis,9*i+3*j));
        gl.uniform3fv(siteData,locations);
      }
      let count = 0;
      for (let i=0;i<damage.length;i++) {
        if (!damage[i]) continue;
        for (const {axis} of Geometry.sites(i)) {
          basins.set(axis,count*4);
          basins[count*4+3]=damage[i];
          count++;
        }
      }
      gl.uniform1i(basinCount,count);
      if (count) gl.uniform4fv(basinData,basins);
      gl.uniform3fv(uniforms.wave, wave || [-1, 1, 0]);
      gl.uniform4fv(uniforms['regions[0]'], regions);
      gl.uniform2f(uniforms.projection, k / w, k / h);
      gl.uniformMatrix3fv(uniforms.rotation, false, [c, b * s, -a * s, 0, a, b, s, -b * c, a * c]);
      for (const m of meshes) {
        gl.bindVertexArray(m.vao);
        m.textures.forEach((tex, i) => {
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, tex);
        });
        gl.uniform3fv(uniforms.power, m.power);
        gl.uniform1f(uniforms.relief, m.relief);
        gl.uniform1i(uniforms.transparent, m.transparent);
        gl.uniform1i(uniforms.hasMetal, m.hasMetal);
        gl.uniform1f(uniforms.scale, m.scale);
        gl.drawElements(gl.TRIANGLES, m.indices.count, m.indices.componentType, 0);
      }
      fleet.draw(poses,k,w,h);
    }
    // Plano de la nave sobre fondo transparente. Se reutilizan las texturas de la partida.
    paint.closeup = (pose, w, h, focal) => {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      fleet.draw([pose], 2 * focal, w, h);
      return canvas;
    };
    paint.dispose = () => {
      fleet.dispose();
      resources.forEach(drop => drop());
      textures.forEach(tex => gl.deleteTexture(tex));
      gl.deleteProgram(program);
    };
    return paint;
  }

  async function model() {
    if (!window.cybertronModel) throw Error('Missing model');
    const binary = atob(window.cybertronModel);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }
  return async () => {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power'
    });
    if (!gl || !window.createImageBitmap || gl.isContextLost()) throw Error('WebGL 2');
    const paint = await build(gl, await model());
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error("GPU");
    const regions = new Float32Array(80);
    function draw(view, owners, moving) {
      const {ratio,limit}=Graphics.preset;
      const dpr = Math.min(devicePixelRatio || 1, moving ? ratio*.82 : ratio,
        limit / Math.max(canvas.clientWidth,canvas.clientHeight,1));
      const w = Math.round(canvas.clientWidth * dpr),
        h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      regions.fill(0);
      War.cities.forEach((city,i) => {
        regions.set(city.xyz,4*i);
        regions[4*i+3]=owners[i];
      });
      paint(view,regions);
    }
    draw.closeup = paint.closeup;
    draw.dispose = paint.dispose;
    return draw;
  };
})();
