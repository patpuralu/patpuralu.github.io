// Industrial light, shipyard components and the command spire.
// All heights and offsets are in the same world units as Spaceport.shot.
const Foundry = (() => {
  const {random, mix} = Optics;
  const {ramp, pulse} = Flight;
  const tau = Math.PI * 2;

  function frame(tools, project, time, side, distance, detail) {
    const {ctx, w, h, k, glow, streak, puff} = tools;
    const ice = side === 1 ? '#66daff' : '#c18aff';
    const team = Optics.color[side];
    const amber = '#ff9944';

    function beam(a, b, ink, size, alpha = 1) {
      if (!a || !b || alpha <= 0) return;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.lineWidth = Math.max(.45, size);
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }

    function plate(points, ink, opacity = 1) {
      if (points.some(p => !p)) return;
      ctx.beginPath();
      for (const p of points) ctx.lineTo(p[0], p[1]);
      ctx.closePath();
      ctx.fillStyle = ink;
      ctx.globalAlpha = opacity;
      ctx.fill();
    }

    // Conduits set into the floor. Running lights guide the ship towards +Z.
    function floor() {
      ctx.save();
      const boost = ramp(time, 8.3, 10.74);
      for (let z = -24; z < 64; z += 2) {
        const c = project([0, 0, z]);
        if (!c || c[1] > h * 1.26 || c[2] < 5) continue;
        for (const sign of [-1, 1]) {
          const at = (x, dz) => project([sign*x, .016, z+dz]);
          const bar = (x, dz, l, d, ink) =>
            plate([at(x,dz), at(x+l,dz), at(x+l,dz+d), at(x,dz+d)], ink);
          const n = z/2 + 19;
          const q = at(4, 1);
          if (!q || q[0] < -q[2]*6 || q[0] > w+q[2]*6) continue;
          const s = q[2];
          const energy = .3 + .35 * Math.cos(z*.75-time*5) + .32 * boost;
          bar(.31,.05,1.02,1.88,'#050a14');
          bar(.36,.1,.087,1.82,'#425365');
          bar(1.06,.08,.19,1.8,'#243648');
          bar(1.43,.05,1.6,1.84,n%2 ? '#202e44' : '#1a2739');
          bar(3.54,.02,1.08,1.97,'#050d16');
          bar(4.85,.08,.21,1.77,'#37435a');
          bar(5.42,.09,.43,1.8,'#0a1422');
          bar(7.23,.23,.69,1.64,'#111728');
          for (let j=0; j<5; j++) {
            const offset = j*.373;
            beam(at(.56,offset+.17),at(.91,offset+.24),'#4a6179',s*.074);
            beam(at(3.68,offset+.12),at(4.5,offset+.23),'#273749',s*.109);
            if (j === 1 || j === 4) {
              streak(at(3.85,offset+.11),at(4.32,offset+.18),ice,s*.048,.45+energy*.4);
            }
            if (detail && s > 19) {
              beam(at(1.54,offset+.08),at(2.07,offset+.08),'#091421',s*.083);
              beam(at(6.11,offset+.13),at(6.7,offset+.24),'#07101b',s*.13);
            }
          }
          if (n%2) {
            beam(at(2.33,.17),at(2.33,1.45),'#455b75',s*.046);
            beam(at(2.33,1.45),at(2.83,1.82),'#455b75',s*.046);
            glow(at(4.13,.77),s*1.1,ice,.22+energy*.45);
            streak(at(5.51,.19),at(5.51,1.72),amber,s*.08,.5+energy*.45);
          }
          if (detail && s > 13) {
            const r = random(n+sign*64);
            for (let j=0; j<5; j++) {
              const x = 1.53 + random(n*97+j)*1.32;
              beam(at(x,.2),at(x,.36+r*1.21),'#5c849a',s*.032,.35);
              glow(at(x+3.1,r),s*.25,ice,.13+.07*r);
            }
          }
        }
      }
      ctx.restore();
    }

    function haze(escape) {
      if (escape >= 1) return;
      ctx.save();
      const dawn = 1 - escape;
      glow([w*.71,h*.46],w*.45,'#ffb061',.3*dawn,.27);
      glow([w*.22,h*.43],w*.43,ice,.27*dawn,.3);
      // Vapour jets along the cooling channels, pushed sideways at liftoff.
      for (const sign of [-1,1]) for (let i=0; i<10; i++) {
        const z = i*6 - 13;
        const burn = pulse(time, 10.54 + z*.035, 1.62);
        const t = (time*.31 + random(i+39*sign))%1;
        const q = project([sign*(9.1+t*.9+burn*2.7),.26+t*(2.6+burn*3),z+t*.75]);
        if (!q || q[0] < -200 || q[0] > w+200) continue;
        const size = q[2]*(1.23+t*1.9+burn*2.64);
        puff(q,size,sign*(i+t*1.47),.54*Math.sin(t*Math.PI)*dawn,false);
        glow(q,size,ice,(.17+burn*.28)*dawn);
        glow(q,size*.57,amber,(.12+burn*.23)*dawn,.6);
      }
      ctx.restore();
    }

    // Hexagonal central antenna with sliding armoured vanes and rotating collars.
    function citadel(district) {
      const t = ramp(time,.24,2.95);
      const q = project([0,3.8,0]);
      if (!q) return;
      const s = q[2];
      ctx.save();
      function rim(y,r,width,n,angle,lit) {
        const at = (a,v,b) => project([v*Math.sin(a),b,v*Math.cos(a)]);
        const span = tau/n;
        for (let j=0; j<n; j++) {
          const a = angle + span*j;
          const b = a + span*.95;
          plate([at(a,r,y),at(b,r,y),at(b,r,y-width),at(a,r,y-width)],'#172334');
          plate([at(a,r,y),at(b,r,y),at(b,r-width,y),at(a,r-width,y)],
            j%3 ? '#536179' : '#354559');
          beam(at(a,r,y),at(b,r,y),'#9db6c9',.7*k);
          streak(at(a,r,y-width*.61),at(b,r,y-width*.61),lit,s*.077,.86);
          if (j%3 === 0) glow(at(a,r,y),s*.52,lit,.63);
        }
      }
      rim(.58,7.19,.47,36,.12,ice);
      rim(1.09,5.25,.57,30,-time*.105,team);
      const top = 5.4+t*3.1;
      district.mast(0,0,.7,top,1.46,4,0,.48);
      for (let j=0; j<8; j++) {
        const a=tau*j/8+.36;
        const at = (r,y,o=0) => project([r*Math.sin(a+o),y,r*Math.cos(a+o)]);
        const y = top + (j%2 ? -1.42 : .5);
        const r = 1.26 + 1.7*t;
        const tip = at(r,y), foot = at(3.93,1);
        for (const sign of [-1,1]) {
          const edge = at(r+.48,y-1.6,.15*sign);
          plate([foot,at(3.91,1,.23*sign),edge,tip],sign<0?'#344158':'#0a1422');
          beam(edge,tip,'#b4cbe0',.91*k);
          beam(edge,at(3.91,1,.23*sign),'#4b607e',1.3*k);
        }
        beam(foot,tip,'#08101b',s*.19);
        streak(foot,tip,team,s*.065,.92);
        glow(tip,s*.74,team,.8);
      }
      rim(top*.44,2.29,.41,18,time*.37,ice);
      rim(top-.5,1.58,.44,16,-time*.47,team);
      const cap = project([0,top+.42,0]);
      glow(cap,s*3.65,team,.86);
      glow(cap,s*6.75,ice,.78,.021);
      // The beacon charges up, then expands outwards from the actual flagpole.
      for (let j=0;j<3;j++) {
        const f = (time*.33+j/3)%1;
        const at = a => project([f*14*Math.sin(a),top+.33+f*2.72,f*14*Math.cos(a)]);
        for (let i=0;i<60;i++) {
          streak(at(tau*i/60),at(tau*(i+.83)/60),team,k*1.6,.73*(1-f));
        }
      }
      ctx.restore();
      return cap;
    }

    function gate(z) {
      const d = project([0,8.5+z*.48,z]);
      if (!d) return;
      const s = d[2];
      const at = (a,r,dz=0) => project([r*Math.cos(a),8.5+z*.48+r*Math.sin(a),z-r*.48*Math.sin(a)+dz]);
      const open = pulse(distance,z,15);
      ctx.save();
      for (let j=0; j<18; j++) {
        const a = j*tau/18 + .086*time*(z===51 ? 1 : -1);
        const e = a+.31;
        const r = j%3 ? 17.45 : 19.14;
        plate([at(a,16.87),at(a+.037,r),at(e-.037,r),at(e,16.87)],'#132439');
        beam(at(a+.037,r),at(e-.037,r),'#779bb9',s*.084);
        for(let l=0;l<4;l++) {
          const b=a+.048+.052*l;
          beam(at(b,17.04),at(b+.04,r-.02),'#496480',s*.12);
        }
        if (j%3===0) {
          const peak = at(a+.146,19.1);
          beam(peak,at(a+.146,22),'#537188',s*.32);
          glow(peak,2.4*s,amber,.79);
          streak(at(a+.095,18.16),at(a+.23,18.16),amber,s*.28,.79);
        }
        streak(at(a,14.14),at(e,14.14),ice,s*.077,.92);
        if(open > 0) {
          streak(at(a,14),at(a,14,9),ice,s*.27,.45*open);
          glow(at(a,14),s*5,ice,.53*open);
        }
      }
      // The outgoing wave originates at the gate that was just crossed.
      if (distance > z) {
        const f = 1-Math.exp(-(distance-z)/27);
        for (let j=0; j<78; j++) {
          const a=tau*j/78;
          const r=15+f*28;
          streak(at(a,r),at(a+tau/78,r),ice,s*.22,(1-f)**2);
        }
      }
      ctx.restore();
    }

    return {floor, haze, gate, citadel};
  }

  return {frame};
})();
