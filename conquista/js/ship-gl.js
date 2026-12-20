// Las naves comparten proyección, cámara y búfer de profundidad con Cybertron.
const ShipGL = (() => {
  const vertex = `#version 300 es
    layout(location=0) in vec3 pos;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 uv;
    layout(location=3) in float part;
    uniform mat3 basis;
    uniform vec3 center;
    uniform vec2 projection;
    uniform float span;
    uniform float broken;
    uniform vec4 joints[72];
    out vec2 tex;
    out vec3 N,P;
    out vec3 plate;
    void main() {
      vec3 localPos = pos;
      vec3 localNormal = normal;
      if (broken > 0.) {
        int i = int(part) * 3;
        vec4 a = joints[i], b = joints[i+1], c = joints[i+2];
        vec4 v = vec4(pos, 1.);
        localPos = vec3(dot(a,v), dot(b,v), dot(c,v));
        localNormal = vec3(dot(a.xyz,normal), dot(b.xyz,normal), dot(c.xyz,normal));
      }
      P = center + basis * localPos * span;
      N = basis * localNormal;
      plate=pos;
      tex=uv;
      gl_Position=vec4(P.xy*projection,(3.2-P.z)*1.25-1.6,4.2-P.z);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D diffuseMap, lightMap, normalMap;
    uniform vec3 tint;
    uniform float engine, flash;
    in vec2 tex;
    in vec3 N,P;
    in vec3 plate;
    uniform vec3 wear;
    out vec4 pixel;
    void main() {
      vec3 n=normalize(N);
      vec3 d1=dFdx(P),d2=dFdy(P);
      vec2 t1=dFdx(tex),t2=dFdy(tex);
      vec3 T=cross(d2,n)*t1.x+cross(n,d1)*t2.x;
      vec3 B=cross(d2,n)*t1.y+cross(n,d1)*t2.y;
      vec2 xy=texture(normalMap,tex).xy*2.-1.;
      n=normalize(n+(T*xy.x+B*xy.y)*inversesqrt(max(1.e-14,max(dot(T,T),dot(B,B)))));
      vec3 l=normalize(vec3(-.48,.76,.59));
      vec3 eye=normalize(vec3(0.,0.,4.2)-P);
      float rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
      vec3 col=texture(diffuseMap,tex).rgb*(.5+1.85*max(0.,dot(n,l)));
      col+=mix(tint,vec3(.62,.85,1.),.6)*rim*.4;
      vec3 lights=texture(lightMap,tex).rgb*(3.6+engine*2.8);
      float soot=0.;
      if(wear.x>0.) {
        vec2 p=plate.xz;
        float dst=min(distance(p,vec2(.094,-.252)),distance(p,vec2(-.076,.042))+.035);
        dst=min(dst,distance(p,vec2(.045,.28))+.062);
        float edge=dst+dot(abs(xy),vec2(.021,.036));
        soot=(1.-smoothstep(.102*wear.x,.194*wear.x+.012,edge))*smoothstep(0.,.21,wear.x);
        col*=1.-.84*soot;
        col+=vec3(.69,.109,.012)*soot*wear.y*max(0.,1.-abs(xy.x)*5.);
      }
      col+=lights*(1.-soot)*wear.z;
      col+=.6*pow(max(dot(n,normalize(l+eye)),0.),22.);
      col+=vec3(1.,.48,.14)*flash;
      pixel=vec4(1.-exp(-col*1.6),1.);
    }`;

  function create(gl) {
    const program = gl.createProgram();
    const resources = [];
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const locations = {};
    locations.joints = gl.getUniformLocation(program, 'joints[0]');
    for (const name of ['basis', 'span', 'center', 'projection', 'broken', 'engine', 'tint', 'flash', 'wear']) {
      locations[name] = gl.getUniformLocation(program, name);
    }
    ['diffuseMap', 'lightMap', 'normalMap'].forEach((key, i) => gl.uniform1i(gl.getUniformLocation(program, key), i));

    function upload(mesh) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      resources.push(() => gl.deleteVertexArray(vao));
      for (const [kind, data] of [[gl.ARRAY_BUFFER, mesh.data], [gl.ELEMENT_ARRAY_BUFFER, mesh.indices]]) {
        const buffer = gl.createBuffer();
        gl.bindBuffer(kind, buffer);
        gl.bufferData(kind, data, gl.STATIC_DRAW);
        resources.push(() => gl.deleteBuffer(buffer));
      }
      [3, 3, 2, 1].forEach((n, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, [0, 12, 24, 32][i]);
      });
      const maps = mesh.images.map(image => {
        const texture = gl.createTexture();
        resources.push(() => gl.deleteTexture(texture));
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        return texture;
      });
      return {
        vao,
        maps,
        count: mesh.indices.length,
        engine: mesh.engine
      };
    }
    const groups = ShipModels.meshes.map(parts => parts?.map(upload));

    function draw(ships, k, w, h) {
      gl.useProgram(program);
      gl.uniform2f(locations.projection, k / w, k / h);
      gl.disable(gl.CULL_FACE);
      for (const pose of ships) {
        if (pose.debris) continue;
        gl.uniform3fv(locations.center, pose.center);
        gl.uniformMatrix3fv(locations.basis, false, pose.basis);
        gl.uniform1f(locations.span, pose.size);
        gl.uniform1f(locations.broken, pose.broken);
        if (pose.fragments) gl.uniform4fv(locations.joints, pose.fragments);
        const health = pose.condition;
        gl.uniform3f(locations.wear, health?.wear ?? 0, health?.heat ?? 0, health?.lamps ?? 1);
        gl.uniform1f(locations.flash, pose.flash);
        gl.uniform3fv(locations.tint, pose.side === 1 ? [1, .35, .08] : [.55, .19, 1]);
        for (const part of groups[pose.side]) {
          gl.bindVertexArray(part.vao);
          gl.uniform1f(locations.engine, part.engine ? pose.power : 0);
          part.maps.forEach((tex, i) => {
            gl.activeTexture(gl.TEXTURE0 + i);
            gl.bindTexture(gl.TEXTURE_2D, tex);
          });
          gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0);
        }
      }
      gl.enable(gl.CULL_FACE);
    }
    return {
      draw,
      dispose() {
        resources.forEach(drop => drop());
        gl.deleteProgram(program);
      }
    };
  }
  return {
    create
  };
})();
