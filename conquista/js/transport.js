// Proyección de NavePEQ-AUT_DEC.obj con los materiales recuperados del GLB. Cada cara conserva el color y
// la rugosidad de su muestra UV. Los tres niveles evitan procesar 198 300 caras
// para una lanzadera que en el mapa apenas ocupa unas decenas de píxeles.
const Transport = (() => {
  // Acero cepillado y carenados de titanio frente a grafito azulado y cerámica.
  // Los seis índices son casco, juntas, cabina, bandas, motores y balizas.
  const finishes = [null,
    {plates: [[166,181,194],[66,79,96],[27,109,153],[190,48,31],[51,87,121],[93,226,255]],
      specular:[.72,.80,.92], exhaust:'#55d7ff', emission:[.29,.82,1]},
    {plates: [[87,96,116],[37,39,58],[112,61,163],[110,54,164],[62,50,85],[215,142,255]],
      specular:[.70,.69,.97], exhaust:'#bd65ff', emission:[.81,.32,1]}
  ];
  const buffers = [];
  const levels = [];
  function decode(data, Type) {
    if (Uint8Array.fromBase64) {
      const bytes = Uint8Array.fromBase64(data);
      return new Type(bytes.buffer, bytes.byteOffset, bytes.length/Type.BYTES_PER_ELEMENT);
    }
    const raw = atob(data);
    const bytes = new Uint8Array(raw.length);
    for (let i=0; i<raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Type(bytes.buffer);
  }

  function model(index) {
    if (levels[index]) return levels[index];
    const raw = window.transportMesh[index];
    const vertices = Float32Array.from(decode(raw.points, Int16Array), x => x / 60000);
    window.transportMesh[index] = null;
    levels[index] = {
      vertices, screen: new Float32Array(vertices.length),
      normals: decode(raw.normals, Int8Array), indices: decode(raw.faces, Uint16Array), colors: decode(raw.colors, Uint8Array)
    };
    return levels[index];
  }

  function target(level) {
    if (buffers[level]) return buffers[level];
    const width = [108, 252, 520][level];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = width;
    const context = canvas.getContext('2d');
    return buffers[level] = {width, canvas, context,
      image: context.createImageData(width, width), depth: new Float32Array(width*width)};
  }

  // Ejes de la nave vistos por la cámara. Z positivo se acerca al observador.
  function render(level, axes, side) {
    const {vertices, screen, indices, colors, normals} = model(level);
    const {canvas, image, depth, width, context} = target(level);
    const pixels = image.data;
    const [right,up,front] = axes;
    pixels.fill(0);
    depth.fill(-10);
    for (let k=0;k<vertices.length;k+=3) {
      const x=vertices[k], y=vertices[k+1], z=vertices[k+2];
      const d=x*right[2]+y*up[2]+z*front[2];
      const f=width*.84/(1-d*.2);
      screen[k]=width/2+f*(x*right[0]+y*up[0]+z*front[0]);
      screen[k+1]=width/2-f*(x*right[1]+y*up[1]+z*front[1]);
      screen[k+2]=d;
    }
    const finish = finishes[side];
    for (let k=0, j=0;k<indices.length;k+=3, j+=4) {
      const a=indices[k]*3, b=indices[k+1]*3, c=indices[k+2]*3;
      const X=screen[a], Y=screen[a+1], Z=screen[a+2];
      const dx=screen[b]-X, dy=screen[b+1]-Y, dz=screen[b+2]-Z;
      const ex=screen[c]-X, ey=screen[c+1]-Y, ez=screen[c+2]-Z;
      const det=dx*ey-dy*ex;
      if (Math.abs(det)<.015) continue;
      const left=Math.max(0, Math.ceil(X+Math.min(0,dx,ex)-.5));
      const top=Math.max(0, Math.ceil(Y+Math.min(0,dy,ey)-.5));
      const end=Math.min(width-1, Math.floor(X+Math.max(0,dx,ex)-.5));
      const bottom=Math.min(width-1, Math.floor(Y+Math.max(0,dy,ey)-.5));
      if (left>end || top>bottom) continue;
      const vx=normals[k]/126, vy=normals[k+1]/126, vz=normals[k+2]/126;
      const nx=vx*right[0]+vy*up[0]+vz*front[0];
      const ny=vx*right[1]+vy*up[1]+vz*front[1];
      const nz=vx*right[2]+vy*up[2]+vz*front[2];
      const sun = Math.max(0, -.45*nx + .72*ny + .51*nz);
      const zone = colors[j+2];
      const plate = finish.plates[zone];
      const rough = colors[j+1] / 255;
      const shine = Math.max(0, -.23*nx + .45*ny + .86*nz);
      const spec = shine ** (zone===2 ? 40 : 10+28*(1-rough));
      const rim = (1-Math.min(1,Math.abs(nz))) ** 3;
      const gloss = rim*37 + (1-.76*rough)*spec*113;
      const lit = (.69 + .44*sun) * Math.min(1.18, .64 + colors[j]/72);
      const hot = zone===5 ? 165 : zone===4 ? 47 : zone===2 ? 22 : 0;
      const r = plate[0]*lit + gloss*finish.specular[0] + hot*finish.emission[0];
      const g = plate[1]*lit + gloss*finish.specular[1] + hot*finish.emission[1];
      const blue = plate[2]*lit + gloss*finish.specular[2] + hot*finish.emission[2] + colors[j+3]*.04;
      for(let y=top; y<=bottom; y++) for(let x=left; x<=end; x++) {
        const u=((x+.5-X)*ey-(y+.5-Y)*ex)/det;
        if(u<0 || u>1) continue;
        const v=((y+.5-Y)*dx-(x+.5-X)*dy)/det;
        if(v<0 || v+u>1) continue;
        const offset=x+y*width, d=Z+dz*u+ez*v;
        if (d<=depth[offset]) continue;
        depth[offset]=d;
        const i=offset*4;
        pixels[i]=r;
        pixels[i+1]=g;
        pixels[i+2]=blue;
        pixels[i+3]=255;
      }
    }
    context.putImageData(image,0,0);
    context.save();
    context.globalCompositeOperation = 'source-atop';
    const coat = context.createLinearGradient(0, width*.29, 0, width*.72);
    coat.addColorStop(0, '#99bdff44');
    coat.addColorStop(.52, side===1 ? '#bacdde2d' : '#6a53951a');
    coat.addColorStop(1, '#03081588');
    context.fillStyle = coat;
    context.fillRect(0,0,width,width);
    context.restore();
    return canvas;
  }

  // Un convoy comparte actitudes de vuelo. Reutiliza únicamente vistas
  // pequeñas y conserva la orientación exacta en los planos cercanos.
  const views = new Map();
  function sprite(level, axes, side, elevation, bank) {
    if (level === 2) return render(level, axes, side);
    const key = [level, side, Math.round(elevation*26), Math.round(bank*26)].join('/');
    if (views.has(key)) return views.get(key);
    const image = render(level, axes, side);
    const cached = document.createElement('canvas');
    cached.width = cached.height = image.width;
    cached.getContext('2d').drawImage(image, 0, 0);
    if (views.size >= 24) views.delete(views.keys().next().value);
    views.set(key, cached);
    return cached;
  }

  function draw(ctx, x, y, length, heading, elevation, bank, side, opacity=1) {
    if (!(length>3) || !Number.isFinite(x+y+heading+elevation+bank)) return;
    if (x < -length || y < -length || x > ctx.canvas.width + length ||
        y > ctx.canvas.height + length) return;
    const cp=Math.cos(elevation), sp=Math.sin(elevation);
    const cr=Math.cos(bank), sr=Math.sin(bank);
    const axes=[[-sp*cr,sr,cp*cr], [sp*sr,cr,-cp*sr], [cp,0,sp]];
    const level=length>294 ? 2 : length>95 ? 1 : 0;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(x,y);
    ctx.rotate(heading);
    const size=length/.84;
    const jet=finishes[side].exhaust;
    for (const sign of [-1,1]) {
      const tx=length*(-.414*cp-sign*.112*sp*cr+.055*sp*sr);
      const ty=length*(-.055*cr-sign*.112*sr);
      const plume=ctx.createLinearGradient(tx,0,tx-length*.50,0);
      plume.addColorStop(0,'#ffffff');
      plume.addColorStop(.19,jet);
      plume.addColorStop(1,jet+'00');
      ctx.fillStyle=plume;
      ctx.beginPath();
      ctx.moveTo(tx,ty-length*.025);
      ctx.lineTo(tx-length*.6,ty);
      ctx.lineTo(tx,ty+length*.025);
      ctx.fill();
      const r = length*.115;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(Optics.halo(jet),tx-r,ty-r,2*r,2*r);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalCompositeOperation='source-over';
    ctx.drawImage(sprite(level, axes, side, elevation, bank),-size/2,-size/2,size,size);
    ctx.restore();
  }
  return {draw, model, finishes};
})();
