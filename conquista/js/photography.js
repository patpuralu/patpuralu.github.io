// Cámara de segundo plano, óptica y efectos compartidos por el puerto y la órbita.
const Optics = (() => {
  const {add,mul,cross,unit,clamp} = V;
  const tau=Math.PI*2;
  const color=['','#ff5231','#ad59ff'];
  const random = n => {
    const k=Math.sin(n*431.37+3.921)*17682.74;
    return k-Math.floor(k);
  };
  const make = (w,h) => {
    const cv=document.createElement('canvas');
    cv.width=w; cv.height=h;
    return cv;
  };
  const mix = (a,b,u) => [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];

  function noise(x,y) {
    const a=Math.floor(x), b=Math.floor(y)*431;
    const i=V.ease(x-a), j=V.ease(y-Math.floor(y));
    return ((1-i)*random(a+b)+i*random(a+b+1))*(1-j) +
      ((1-i)*random(a+b+431)+i*random(a+b+432))*j;
  }

  // Textura de turbulencia propia, precalculada una sola vez. Las partículas
  // se desplazan con profundidad, velocidades y tiempos de enfriamiento distintos.
  const textures = new Map();
  function cloud(hot) {
    if (textures.has(hot)) return textures.get(hot);
    const cv=make(144,144), c=cv.getContext('2d'), data=c.createImageData(144,144);
    for(let i=0,j=0;i<144*144;i++,j+=4) {
      const x=(i%144)/72-1,y=Math.floor(i/144)/72-1;
      const r=Math.hypot(x,y);
      if (r>=1) continue;
      let v=0;
      for(let f=3;f<120;f*=2) v+=Math.abs(noise(x*f+4,y*f+16)-.48)*Math.pow(3/f,.68);
      const n=clamp(1.48-1.41*r-v*.85);
      const a=hot ? [318,39+233*n,16+172*n*n,clamp(n*2)*235] :
        [24+47*v,20+32*v,33+29*v,clamp((1-r)*1.75-v*.55)*216];
      data.data.set(a,j);
    }
    c.putImageData(data,0,0);
    textures.set(hot,cv);
    return cv;
  }

  let sheet;
  function horizon() {
    if (sheet) return sheet;
    const image=document.getElementById('baked');
    if (image && !image.src && window.cybertronSkin) image.src = window.cybertronSkin;
    if (!image?.naturalWidth || !image.complete) return null;
    // Curvatura de la superficie a partir de la textura incluida de Cybertron.
    sheet=make(1780,540);
    const ctx=sheet.getContext('2d'), face=image.naturalWidth/3;
    for(let x=0;x<sheet.width;x++) {
      const f=(x-890)/890, d=138*f*f;
      ctx.drawImage(image,(.5+.47*f)*face,.054*face,1,face*.8,x,d,1,534);
    }
    ctx.globalCompositeOperation='source-atop';
    const g=ctx.createLinearGradient(0,0,0,450);
    g.addColorStop(0,'#378ac977');g.addColorStop(.24,'#060b21b8');g.addColorStop(1,'#010517ee');
    ctx.fillStyle=g;ctx.fillRect(0,0,1780,540);
    ctx.globalCompositeOperation='lighter';
    for (let i=0;i<4800;i++) {
      const x=random(i)*1780,y=138*((x-890)/890)**2+(random(i+24)**2)*331;
      ctx.fillStyle=i%3?'#3296de87':'#ffb171c7';
      ctx.fillRect(x,y,random(i+15)*3,.45+random(91+i));
    }
    return sheet;
  }

  // Las mismas ópticas se usan en todos los planos. Una textura por color
  // evita reconstruir cientos de degradados en cada fotograma.
  const halos = new Map();
  function halo(color) {
    if (halos.has(color)) return halos.get(color);
    const cv = make(160, 160);
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(80, 80, 0, 80, 80, 80);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(.055, color);
    g.addColorStop(.31, color + '56');
    g.addColorStop(1, color + '00');
    c.fillStyle = g;
    c.fillRect(0, 0, 160, 160);
    halos.set(color, cv);
    return cv;
  }

  let stars;
  function starField(w, h, k) {
    if (stars && stars.width === w && stars.height === h) return stars;
    stars = make(w, h);
    const c = stars.getContext('2d');
    c.fillStyle = '#01040b';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 180; i++) {
      const r = (.024 + random(i + 11) * .19) * w;
      const x = random(i + 772) * w;
      const y = (.14 + .26 * (1 - x / w) + random(i + 3) * .25) * h;
      c.globalAlpha = .05 * random(i + 8);
      c.drawImage(halo(i % 5 ? '#36538a' : '#9a5673'), x - r, y - .42*r, 2*r, .84*r);
    }
    for (let i = 0; i < 1480; i++) {
      c.fillStyle = i % 3 ? '#bddfff' : '#fbcdb6';
      c.globalAlpha = .09 + .78 * random(i + 31);
      const d = Math.max(.6, (.39 + random(i + 27) ** 7 * 1.27) * k);
      c.fillRect(random(i)*w, random(i + 19)*h, d, d);
    }
    return stars;
  }

  function tools(canvas) {
    const ctx=canvas.getContext('2d');
    const w=canvas.width,h=canvas.height, k=Math.min(h/560,w/1020);

    function glow(pt,r,hue,alpha=1,stretch=1) {
      if (!pt || r < .2 || alpha <= 0 || pt[0] < -r || pt[0] > w + r ||
          pt[1] < -r * stretch || pt[1] > h + r * stretch) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(alpha);
      ctx.drawImage(halo(hue), pt[0]-r, pt[1]-r*stretch, 2*r, 2*r*stretch);
      ctx.restore();
    }

    function streak(a,b,tint,width,opacity=1) {
      if (!a || !b || opacity<=0) return;
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      ctx.lineWidth=Math.max(.44,width);
      ctx.strokeStyle=tint;ctx.globalAlpha=clamp(opacity);
      ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
      ctx.restore();
    }

    function bolt(a,b,u,tint,r=1) {
      if (!a || !b || u<-.21 || u>1.17) return;
      const q=mix(a,b,clamp(u)), tail=mix(a,b,clamp(u-.135));
      const f=clamp(1-Math.max(0,u-1)*6);
      if (u<.05) glow(a,39*k*r,tint,(u+.21)*3);
      if (u<0) return;
      for(const [size,weight] of [[15,.08],[6,.32],[2.65,.96],[.98,1]]) {
        streak(tail,q,size<1?'#ffeada':tint,size*k*r,weight*f);
      }
      glow(q,k*11*r,tint,f);
      if(u>1) glow(b,57*k*r,tint,f);
    }

    function puff(pt,r,angle,alpha,hot) {
      if (!pt || alpha<=0 || r<.4) return;
      ctx.save();ctx.translate(pt[0],pt[1]);ctx.rotate(angle);
      ctx.globalAlpha=clamp(alpha);
      ctx.globalCompositeOperation=hot?'lighter':'source-over';
      ctx.drawImage(cloud(hot),-r,-r,2*r,2*r);
      ctx.restore();
    }

    function blast(pt,u,r,seed=1) {
      if (!pt || u<0 || u>1) return;
      const [x,y]=pt, fade=1-u, speed=1-fade**3;
      for (let i=0; i<10; i++) {
        const a=i*2.4+seed;
        const age=clamp(u*1.23-random(i+seed)*.21);
        const d=r*(.13+.56*random(seed+i+4))*speed;
        const q=[x+Math.cos(a)*d,y+Math.sin(a)*d*.74-r*age*.29];
        const radius=r*(.2+.67*age+.15*random(i+45));
        puff(q,radius*1.23,a+age,.84*Math.sin(age*Math.PI),false);
        puff(q,radius,a-age*1.7,.96*clamp((.88-age)*2.1)*clamp(age*18),true);
      }
      glow(pt,r*(.58+speed), '#ff6f18',Math.pow(fade,3));
      glow(pt,r*3.35,'#ffa32b',Math.pow(fade,7),.033);
      for(let i=0;i<46;i++) {
        const a=i*2.4+seed, dist=r*(.49+2*random(i+seed))*speed;
        const tip=[x+Math.sin(a)*dist,y+Math.cos(a)*dist*.8+r*u*u*.47];
        streak(mix(pt,tip,.83+u*.16),tip,i%4?'#ff8b38':'#fff3c7',(.4+random(i)*2.15)*k,fade**1.5);
        if (i%6===0) glow(tip,r*.1,'#fe6a13',fade*.94);
      }
    }

    function sky(time,tilt=-.12,sunX=.735) {
      ctx.globalAlpha=1;
      ctx.drawImage(starField(w, h, k), 0, 0);
      glow([w*.3,h*.39], w*.68,'#304681',.29,.47);
      glow([w*.84,h*.18], w*.53,'#884e98',.19,.54);
      for (let i=0; i<70; i++) {
        const d = (.9 + random(i)) * k;
        ctx.globalAlpha = .24 + random(i+1) * .48;
        ctx.fillStyle = '#bcdfff';
        ctx.fillRect((random(i+729)*w+time*(2+i%4))%w,random(i+219)*h,d,d);
      }
      ctx.globalAlpha = 1;
      const sun=[w*sunX+time*w*.003,h*.19];
      glow(sun,w*.25,'#ffc095',.36);
      glow(sun,w*.06,'#ffe2bc',1);
      glow(sun,w*.41,'#ffd9a1',.49,.018);
      ctx.save();ctx.translate(w*.5,h*(.63+.028*Math.sin(time*.7)));ctx.rotate(tilt);
      const face=horizon();
      const f=w*1.28/1780;
      if (face) ctx.drawImage(face,-w*.64,0,w*1.28,Math.max(h*.7,540*f));
      for(let i=0;i<5;i++) {
        ctx.beginPath();
        ctx.moveTo(-w*.64,138*f);ctx.quadraticCurveTo(0,-138*f,w*.64,138*f);
        ctx.strokeStyle=i===0?'#9ae8ff':'#3493f4';
        ctx.lineWidth=(1+i*i*3)*k;ctx.globalAlpha=.8/(i*2+1);
        ctx.globalCompositeOperation='lighter';ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha=1;
    }

    // Centro del vehículo y orientación en espacio de cámara. Se comparte la
    // proyección de la malla con las bocas de los cañones y los impactos.
    function vessel(scene,p,x,y,span,yaw,pitch,roll,flash=0,broken=0,drive=1) {
      const forward=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
      const right=unit(cross([0,1,0],forward));
      const normal=unit(cross(forward,right));
      const bank=add(mul(right,Math.cos(roll)),mul(normal,Math.sin(roll)));
      const up=unit(cross(forward,bank));
      const size=broken ? .81 : 1.53;
      const focal=span*3.8/size;
      const pose={side:p,size,center:[0,0,.4],basis:[...bank,...up,...forward],
        closeup:true,flash,power:drive,broken,
        fragments:broken ? Flight.fracture(broken,new Float32Array(24*12)):null};
      const project=(a,b,c)=>{
        const local=add(mul(bank,a),add(mul(up,b),mul(forward,c)));
        const f=span*3.8/(3.8-size*local[2]);
        return [x+local[0]*f,y-local[1]*f];
      };
      const box = broken ? Math.ceil(span*3.7) : Math.ceil(span*1.65);
      // Reutiliza el búfer entre fotogramas cercanos durante el travelling.
      const limit = scene.low() ? 608 : 1600;
      const resolution = Math.min(limit, Math.max(128, Math.ceil(box / 128) * 128));
      const src=scene.closeup(pose,resolution,resolution,focal*resolution/box);
      ctx.save();
      ctx.globalAlpha=1;
      ctx.drawImage(src,x-box/2,y-box/2,box,box);
      ctx.restore();
      if (drive>0 && !broken) {
        const tint=p===1?'#58caff':'#be6cff';
        for(const lane of p===1?[-.315,-.15,0,.15,.315]:[-.06,.06]) {
          const rear=project(lane,-.06,-.46);
          const tail=project(lane,-.06,-.46-drive*.17);
          streak(rear,tail,tint,span*.033,.23);
          glow(mix(rear,tail,.36),span*.084,tint,.22);
          glow(rear,span*.16,tint,.28,.039);
          streak(rear,tail,'#f3feff',span*.007,.76);
          glow(rear,span*.092,tint,.64);
        }
      }
      return {project, pose};
    }

    return {ctx,w,h,k,glow,streak,bolt,blast,puff,sky,vessel};
  }
  return {tools,random,color,mix,halo};
})();
