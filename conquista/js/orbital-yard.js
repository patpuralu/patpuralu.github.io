// Megaciudades bajo la línea de vuelo, estaciones de órbita.
const OrbitalYard = (() => {
  const {random, mix} = Optics;
  const tau = Math.PI*2;
  let night;

  // Cartografía de las áreas iluminadas. El escorzo y la curvatura se
  // calculan al crear el atlas. Cada plano después lo usa como una textura.
  function cities() {
    if (night) return night;
    const cv = document.createElement('canvas');
    cv.width = 2304;
    cv.height = 678;
    const c = cv.getContext('2d');
    const horizon = x => 138*((x-1152)/890)**2;
    const hubs = [];
    function wire(a,b,color,width) {
      c.beginPath();
      c.strokeStyle=color;
      c.lineWidth=width;
      c.moveTo(...a);
      c.lineTo(...b);
      c.stroke();
    }
    function lamp(x,y,r,tint,alpha) {
      c.globalAlpha=alpha;
      c.drawImage(Optics.halo(tint),x-r,y-r*.61,r*2,r*1.22);
      c.globalAlpha=1;
    }
    for (let j=0; j<4; j++) for(let i=0; i<10; i++) {
      const x = i*245+random(i+j*71)*146;
      const y = horizon(x)+17+j*j*37+random(i+30*j)*29;
      hubs.push({x,y,r:27+13*j*j+random(i+17*j)*34});
    }
    c.globalCompositeOperation='lighter';
    for (let i=0; i<hubs.length; i++) {
      const {x,y,r} = hubs[i];
      for (const n of [i+1,i+10,i+11]) {
        if (!hubs[n] || Math.abs(hubs[n].x-x)>460) continue;
        const to=[hubs[n].x,hubs[n].y];
        if (random(n*131+i)<.41) continue;
        wire([x,y],to,'#2383d71e',4);
        wire([x,y],to,'#9bdeff45',.86);
        for (let u=0; u<1; u+=.024) {
          const b=mix([x,y],to,u);
          c.fillStyle='#ffae4a8f';
          c.fillRect(b[0],b[1]+1.8,2,.81);
        }
      }
      lamp(x,y,r*1.42,i%4?'#0083ff':'#fe641b',.36);
      c.save();
      c.translate(x,y);
      c.rotate((x-1152)*.00031);
      c.scale(1,.17+r*.0014);
      for (let j=0; j<9; j++) {
        const radius=r*(.16+.126*j);
        for(let l=0;l<14;l++) {
          const a=tau*l/14+.387*j;
          const q=random(i*167+j*37+l);
          c.beginPath();
          c.strokeStyle = q>.8 ? '#ffb458bc' : (j%3 ? '#328cd37e' : '#72dcffc7');
          c.lineWidth = q>.7 ? 1.24 : .75;
          c.arc(0,0,radius,a,a+.12+.27*q);
          c.stroke();
          c.fillStyle = q>.84 ? '#ffd994' : '#b0e2ffbc';
          c.fillRect(Math.cos(a)*radius,Math.sin(a)*radius,1.3+q,2.1);
        }
      }
      c.restore();
      lamp(x,y,r*.27,'#ffb74c',.66);
    }
    // Torres con distintos perfiles. Sus siluetas rompen el borde del planeta.
    c.globalCompositeOperation='source-over';
    for (let i=0; i<1900; i++) {
      const x = random(i)*2304;
      const y = horizon(x) + random(i+61)**2*76;
      const h = random(i+767)**7*26 + (i%37===0 ? 34 : 3);
      const b = h*.093+random(i+24)*2;
      c.fillStyle='#102239c9';
      c.fillRect(x-b,y-h,2*b,h);
      wire([x-b,y-h],[x-b,y],'#5c98cc',.72);
      if (h>10) {
        c.fillStyle='#1b3c58';
        c.fillRect(x-b*.33,y-h*1.38,b*.64,h);
        wire([x,y-h*1.6],[x,y-h*.39],'#84d7ff',.65);
        lamp(x,y-h*1.6,4,i%2?'#ff8b57':'#9ae6ff',.9);
      }
    }
    night=cv;
    return cv;
  }

  function orbit(tools,time,tilt,sunX) {
    const {ctx,w,h,k,glow,streak}=tools;
    const f=w*1.28/1780;
    ctx.save();
    ctx.translate(w*.5,h*(.63+.028*Math.sin(time*.7)));
    ctx.rotate(tilt);
    ctx.scale(f,f);
    ctx.globalAlpha=.94;
    const scroll = 16*Math.sin(time*.36) + tilt*32 + 340*(sunX-.51);
    ctx.drawImage(cities(),-1152+scroll,0);
    ctx.restore();

    // Una estación al fondo y sus ascensores, a distinta velocidad que el suelo.
    const x = w*((sunX>.45 ? .83 : .165) - .032*time);
    const y = h*(.69+.015*Math.sin(time*.66))+(x-w*.5)*tilt;
    const size = h*(.089+.025*Math.cos(time*.44));
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(tilt-.135);
    ctx.scale(size,size);
    ctx.fillStyle = '#0a1422';
    ctx.globalAlpha=.91;
    ctx.fillRect(-.032,-2.16,.064,2.21);
    for(let i=0;i<5;i++) {
      ctx.fillStyle=i%2?'#17324d':'#08121f';
      const span=.29+.21*Math.sin(i*.86);
      ctx.fillRect(-span,-1.62+i*.07,span*2,.063);
    }
    for(let i=0;i<16;i++) {
      const a=i*tau/16+time*.12;
      ctx.fillStyle=i%3?'#3e5a76':'#ffb261';
      ctx.fillRect(.75*Math.cos(a)-.028,-1.42+.17*Math.sin(a)-.108*Math.cos(a),.056,.03);
    }
    ctx.lineWidth=.014;
    ctx.strokeStyle='#5299b7';
    for(let j=0; j<3; j++) {
      ctx.beginPath();
      ctx.ellipse(0,-1.42,.84,.17+.018*j,-.14,0,tau);
      ctx.stroke();
    }
    ctx.restore();
    glow([x+Math.sin(tilt-.135)*size*2.15,y-Math.cos(tilt-.135)*size*2.15],
      9*k,'#ff9049',.64+.29*Math.cos(time*3));
    glow([w*sunX,h*.19],w*.51,'#f18952',.142,.54);
    for(let j=0; j<13; j++) {
      const y0=.57+.057*Math.sin(j+time*.36);
      const x0=(.125*j+time*.017+random(77+j))%1;
      const q=[x0*w,h*y0+(x0-.5)*tilt*w];
      streak([q[0]-7*k,q[1]],q,'#afd4ff',.8*k,.71);
      glow(q,k*5,j%3?'#7ecaff':'#ffaf58',.75);
    }
  }

  return {orbit};
})();
