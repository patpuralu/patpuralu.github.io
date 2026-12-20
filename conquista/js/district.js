// Paneles de aleación, nervios estructurales y gálibos del puerto.
// Las coordenadas de las fachadas se proyectan con la cámara del convoy.
const District = (() => {
  const {random:rand,mix} = Optics;
  const atlas=[];
  function material(seed) {
    if (atlas[seed]) return atlas[seed];
    const cv=document.createElement('canvas');
    cv.width=160;cv.height=432;
    const c=cv.getContext('2d');
    const strip=seed%2?'#9aefff':'#ffb766';
    c.fillStyle='#060b15';c.fillRect(0,0,160,432);
    for(let i=0;i<145;i++) {
      const index=i+seed*100;
      const x=Math.floor(rand(index)*17)*10, y=Math.floor(rand(index+59)*43)*10;
      const w=10+Math.floor(rand(index+2)*4)*10,h=10+Math.floor(rand(index+7)*9)*10;
      const ink=13+rand(index+8)*28;
      c.fillStyle='rgb('+ink+','+(ink+9)+','+(ink+24)+')';c.fillRect(x,y,w-1,h-2);
      c.fillStyle='#697481';c.fillRect(x,y,w-1,1);
      if (i%3===0) {
        c.fillStyle='#060d16';c.fillRect(x+4,y+2,5,h-7);
        c.fillStyle=strip;c.fillRect(x+5,y+5,1.6,h*.47);
      }
      if(i%4===0) for(let j=0;j<6;j++) {
        c.fillStyle=j%3===0?strip:'#040912'; c.fillRect(x+2+j*4,y+3,2,4);
      }
      if(i%5===0) for(let j=0;j<6;j++) {
        c.fillStyle='#09101a'; c.fillRect(x+3,y+8+j*4,w*.61,2);
      }
    }
    for (const x of [3,20,114,143]) {
      c.fillStyle='#070d18';c.fillRect(x,0,11,432);
      c.fillStyle='#354056';c.fillRect(x,0,2,432);
      for(let j=0;j<23;j++) {
        c.fillStyle=j%7===0?strip:'#252e43';c.fillRect(x+4,j*19,3,14);
      }
    }
    for(let i=0;i<4;i++) {
      const y=41+107*i;
      c.fillStyle='#060d19';c.fillRect(0,y,160,14);
      c.fillStyle='#555b73';c.fillRect(0,y,160,2);
      for(let a=0;a<15;a++) {
        c.fillStyle=rand(i*60+a+seed)>.53?strip:'#263747';
        c.fillRect(11*a,y+5,7,3);
      }
    }
    const shade=c.createLinearGradient(0,0,160,0);
    shade.addColorStop(0,'#00051288');shade.addColorStop(.4,'#0e203000');shade.addColorStop(1,'#01051388');
    c.fillStyle=shade;c.fillRect(0,0,160,432);
    atlas[seed]=cv;
    return cv;
  }

  function build(world) {
    // Tres cinturones de agujas, contrafuertes y plataformas entre los corredores de vuelo.
    world.spines=Array.from({length:214},(_,i)=>{
      const a=i*2.399963;
      const r=34+rand(i+432)*109;
      const x=r*Math.cos(a), z=r*Math.sin(a);
      const h=7+rand(i+20)**3*36+(i%21===0?13:0);
      return {x,z,base:-14,top:h-5,width:1.55+rand(i+191)*3.9,id:i};
    }).filter(o=>Math.abs(o.x)>15 || o.z<0);
    for (const sign of [-1,1]) for(let i=0;i<16;i++) {
      world.spines.push({x:sign*(19+rand(i+sign)*8.5),z:6*i-34,base:-19,
        top:-1+rand(63+i)*6,width:3.1,id:i+237});
    }
    return world;
  }

  function paint({ctx,w,h,k,project,eye,world,t,line,polygon,light,escape}) {
    function mapped(quad,id,shade) {
      if (quad.some(v=>!v)) return;
      const [a,b,c,d]=quad;
      const X=b[0]-a[0],Y=b[1]-a[1],U=d[0]-a[0],V=d[1]-a[1];
      if (Math.abs(X*V-Y*U)<8) return;
      ctx.save();
      ctx.beginPath();
      for(const q of quad) ctx.lineTo(q[0],q[1]);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha=1;
      ctx.fillStyle='#07101c';ctx.fill();
      ctx.transform(X/160,Y/160,U/432,V/432,a[0],a[1]);
      ctx.globalAlpha=shade;
      ctx.drawImage(material(id%7),-2,-2,164,436);
      ctx.restore();
    }

    function mast(x,z,floor,top,r,seed,shift=0,ratio=.84) {
      const ring=(y,lean,s)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
        project([x+lean+u*r*s,y,z+v*r*s]));
      const foot=ring(floor,0,1), head=ring(top,shift,ratio);
      const side=eye[0]>x ? 1:3, face=eye[2]>z ? 2:0;
      for(const i of [face,side]) {
        const j=(i+1)%4;
        const quad=[head[i],head[j],foot[j],foot[i]];
        mapped(quad,seed+i, i===side?.91:.58);
        line(head[i],head[j],'#a0b7d5',.8,.65);
        line(head[i],foot[i],'#4c6b8f',.78,.53);
      }
      if (eye[1]>top) polygon(head,'#46546a',.91,'#8797ad');
      return head;
    }

    function tower({x,z,base,top,width:r,id},q) {
      const tall=top-base, side=x<0?-1:1;
      const led=id%3===0?'#ff8b38':id%5===0?'#a689fa':'#48d5ff';
      const foot=top-tall*.3;
      const crown=top+.6*r;
      const offset=side*r*.35;
      const ledge=mast(x,z,base,foot,r,id,0,.98);
      const roof=mast(x,z,foot,top,r*.87,id+3,offset,.72);
      const head=mast(x+offset,z,top,crown,r*.56,id,offset*.45,.45);
      const ll=eye[2]>z ? 1 : -1;
      if (q[2]*r>11) {
        for(const sign of [-1,1]) {
          const X=x+sign*r*.894;
          const ridge=mast(X,z+ll*r*.46,base,foot+r*.32,r*.19,id+2,sign*r*.14,.75);
          line(ridge[1],project([X,foot-tall*.31,z+ll*r*.67]),led,q[2]*.053,.91);
          const fin=project([X+sign*r*.12,top+r*1.38,z+ll*r*.14]);
          const keel=project([X,foot,z+ll*r*.75]);
          const brace=project([X-sign*r*.51,top,z+ll*r*.45]);
          polygon([keel,fin,brace],'#18293e',.97,'#617693');
          line(fin,keel,led,.82,.59);
        }
        for(const m of [.15,.28,.66]) {
          const y=base+tall*m;
          for(let j=-4;j<=4;j++) {
            const at=(d)=>project([x+d*r*.183,y,z+ll*r]);
            line(at(j),at(j+.65),j%3===0?'#febc7e':led,Math.max(.7,q[2]*.074),.81);
          }
        }
      }
      if (id%4===0) {
        const apex=project([x+1.5*offset,crown+3*r,z]);
        line(head[0],apex,'#778694',1);
        line(head[1],apex,led,1,.59);
        light(apex,7*k,'#ff5531',.7+.3*Math.sin(t*5+id));
      }
      light(roof[0],Math.min(18,q[2]*r*.49),led,.52);
      line(ledge[0],ledge[1],led,1,.75);
    }

    function skyline() {
      const visible=[];
      for (const o of world.spines) {
        const q=project([o.x,o.top,o.z]);
        if (!q || q[0]<-170 || q[0]>w+170 || q[1]>h*1.5) continue;
        visible.push([o,q]);
      }
      visible.sort((a,b)=>a[1][2]-b[1][2]);
      let fog=true;
      for(const [o,q] of visible) {
        if(fog && q[2]>h/54) {
          light([w*.48,h*.47],w*.81,'#6885bb',.3,.28);
          fog=false;
        }
        // Conserva la silueta lejana sin proyectar ventanas subpíxel.
        if (q[2] * o.width < 8 * Math.max(.8, k)) {
          const base = project([o.x, o.base, o.z]);
          const size = Math.max(.6, q[2]*o.width);
          line(base, q, '#14243a', size*1.72, .91);
          line(q, project([o.x, o.top+o.width, o.z]), '#629ac5', size*.37, .82);
          if (o.id % 3 === 0) light(q, size*.61, '#ff9261', .65);
        } else tower(o,q);
      }
      // Anillos de tráfico elevados: vigas, luces de posición y convoyes que avanzan.
      for (const sign of [-1,1]) for (const e of [0,1,2]) {
        const path=i=>project([sign*(15.6+e*5+Math.cos(i*.085)*1.3),-1+e*3.1+.75*Math.sin(i*.065),i]);
        for (let j=-54;j<79;j+=3) {
          const a=path(j),b=path(j+3);
          if (!a||!b || a[2]>w*.14 || a[0]<-w*.1 || a[0]>w*1.1) continue;
          const r=a[2];
          line(a,b,'#08101d',r*.92,1);
          line(a,b,'#4e586e',r*.64,.7);
          line(a,b,'#101d2d',r*.43,1);
          line(a,b,e%2?'#ffc169':'#4cbbc5',r*.067,.79);
          line(a,project([sign*(16+e*5),-6,j+2]),'#283246',r*.21,.98);
        }
        const offset=((t*16+29*e)%80)-31;
        light(path(offset),10*k,'#fffada',.9);
        line(path(offset),path(offset-3), '#81ffff',2*k,.88);
      }
    }

    function deck(front) {
      for (const sign of [-1,1]) for (let i=0;i<9;i++) {
        const z=5*i-15;
        const x=sign*12.3;
        const q=project([x,1,z]);
        if(!q||q[0]<-85||q[0]>w+85||q[2]>w*.17) continue;
        if ((q[2]>h/22)!==front) continue;
        mast(x,z,-3,.97,1.83,i,.23*sign);
        for (let j=0;j<5;j++) {
          const d=9.16+j*.209;
          const a=project([sign*d,.24,z-2.57]), b=project([sign*d,.24,z+2.55]);
          line(a,b,'#071625',q[2]*.21);
          line(a,b,j===2?'#ff9434':'#658097',q[2]*.097);
          line(a,b,j===2?'#fff39c':'#afcdd4',q[2]*.035);
        }
        for(let j=0;j<9;j++) {
          const a=project([sign*(6.9+j*.14),.08,z]);
          line(a,project([sign*(7.36+j*.14),.08,z+1]),j%2?'#0c1820':'#b67638',q[2]*.083,.71);
        }
      }
    }

    function clampArm(side,z,y,tip,swivel,q) {
      const x=side*11;
      const dir=eye[2]>z?1:-1;
      for(let j=0;j<6;j++) {
        const from=1.3+(y-1.3)*j/6, end=1.3+(y-1.3)*(j+1)/6;
        const X=x+tip*j/6;
        mast(X,z,from,end,1.15,j+3,tip/6,.93);
        const a=project([X-side*1.16,from,z+1.16*dir]);
        const b=project([X+tip/6-side*.49,end,z+1.21*dir]);
        line(a,b,'#566779',q[2]*.126);
        line(a,b,'#ffbc4c',q[2]*.044,.75);
      }
      for(const h of [.31,.76]) {
        const stem=x+tip*h, end=stem-side*(3.46-3.1*swivel);
        const a=project([stem,y*h,z]), b=project([end,y*h+1,z]);
        line(a,b,'#111824',q[2]*.57);line(a,b,'#687686',q[2]*.34);
        line(a,b,'#263345',q[2]*.21);line(a,b,'#8acedf',q[2]*.045);
        light(b,Math.min(30,q[2]*.38),'#ff793b',.85);
      }
      for(let i=0;i<4;i++) {
        const cable=u=>project([x+tip*(1-u)+side*(u*5+i*.19),y*(1-u)**2+u*.44,z+u*5]);
        for(let j=0;j<8;j++) line(cable(j/8),cable((j+1)/8),i%2?'#445770':'#101622',q[2]*.06);
      }
    }
    return {skyline,deck,clampArm,mast};
  }
  return {build,paint};
})();
