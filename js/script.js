/* Shared settings for both languages. Only preference values and project IDs persist. */
const cyberPrefs = (() => {
  'use strict';
  const es=document.documentElement.lang==='es', t=(a,b)=>es?a:b;
  const starKey='cybertron.saved.v1',qualityKey='cybertron.quality.v1';
  const levels=['auto','lite','full'];
  const $=id=>document.getElementById(id);
  const projects=JSON.parse($('catalogue')?.textContent||'[]');
  const id=name=>name.toLowerCase().replace(/[^a-z0-9]/g,'');
  function read(k){try{return localStorage.getItem(k);}catch{return null;}}
  function store(k,value){
    try{localStorage.setItem(k,value);}
    catch{
      let alert=$('prefWarning');
      if(!alert){
        alert=document.createElement('p');alert.id='prefWarning';alert.setAttribute('role','status');
        ($('modules')||document.querySelector('.project-tools')||document.body).before(alert);
      }
      alert.textContent=t('El navegador solo conserva estos cambios hasta recargar.','These changes will only last until you reload.');
    }
  }
  function saved(){
    try{
      const data=JSON.parse(read(starKey));
      if(Array.isArray(data))return new Set(data.filter(x=>typeof x==='string'));
    }catch{}
    return new Set();
  }
  let stars=saved(), quality='auto';
  const has=name=>stars.has(id(name));
  const favorites=()=>projects.filter(p=>has(p.name));
  const lite=()=>quality==='lite'||(quality==='auto'&&(
    navigator.connection?.saveData||(navigator.deviceMemory||8)<=4||
    (navigator.hardwareConcurrency||8)<=4||matchMedia('(prefers-reduced-motion: reduce)').matches));
  function setQuality(level,save=true){
    if(!levels.includes(level))return;
    quality=level;
    if(save)store(qualityKey,quality);
    document.documentElement.dataset.quality=lite()?'lite':quality;
    if($('quality'))$('quality').value=quality;
    document.dispatchEvent(new CustomEvent('os:quality'));
  }
  setQuality(levels.includes(read(qualityKey))?read(qualityKey):'auto',false);
  if($('quality'))$('quality').onchange=e=>setQuality(e.target.value);
  const panel=$('savedPanel');
  const pages={wifipanelesp32:'wifi-panel-esp32',ibicewatchdog:'ibice-watchdog',shockwavetr:'shockwavetr',asmviewer:'asmviewer',hextool:'hextool'};
  function renderSaved(){
    if(!panel)return;
    const records=favorites();
    $('savedCount').textContent=String(records.length);
    const list=$('savedList');list.replaceChildren();
    for(const p of records){
      const row=document.createElement('li'),link=document.createElement('a'),remove=document.createElement('button');
      const page=pages[id(p.name)];
      link.textContent=p.name+' ↗';
      link.href=page?'proyectos/'+page+'.html':p.repo?'https://github.com/patpuralu/'+encodeURIComponent(p.repo):'https://titanfallnexus.github.io';
      if(!page){link.target='_blank';link.rel='noopener noreferrer';}
      remove.type='button';remove.textContent='★';
      remove.setAttribute('aria-label',t('Quitar de favoritos · ','Remove favorite · ')+p.name);
      remove.onclick=()=>{toggle(p.name);(list.querySelector('button')||panel.querySelector('button')).focus();};
      row.dataset.side=p.side;row.append(link,remove);list.append(row);
    }
  }
  function refresh(){renderSaved();document.dispatchEvent(new CustomEvent('os:saved'));}
  function toggle(name){
    if(has(name))stars.delete(id(name));else stars.add(id(name));
    store(starKey,JSON.stringify([...stars]));refresh();
  }
  function open(){if(panel&&!panel.open){renderSaved();panel.showModal();}}
  if(panel){
    renderSaved();$('openSaved').onclick=open;
    panel.addEventListener('click',e=>{if(e.target===panel)panel.close();});
  }
  window.addEventListener('storage',e=>{
    if(!e.key||e.key===starKey){stars=saved();refresh();}
    if(!e.key||e.key===qualityKey)setQuality(e.newValue||'auto',false);
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted){stars=saved();refresh();setQuality(read(qualityKey)||'auto',false);}
  });
  return {has,toggle,open,projects,favorites,lite,setQuality,level:()=>quality};
})();

/* A faction is a visual preference. It does not filter the project catalogue. */
(() => {
  const root=document.documentElement;
  const es=root.lang==='es', key='cybertron.faction.v1';
  const fallback=document.body.classList.contains('decepticons-page')?'decepticons':'autobots';
  const get=()=>{try{return localStorage.getItem(key);}catch{return null;}};
  const nav=document.querySelector('.navbar-left');
  const picker=document.createElement('div');
  picker.className='faction-picker';
  picker.setAttribute('role','group');
  picker.setAttribute('aria-label',es?'Modo de facción':'Faction mode');
  const icons=new URL('../img/',document.currentScript.src);
  for(const name of ['Autobots','Decepticons']){
    const button=document.createElement('button'),icon=document.createElement('img');
    button.type='button';button.title=name;button.setAttribute('aria-label',name);
    button.dataset.side=name.toLowerCase();
    icon.src=new URL(button.dataset.side+'.png',icons).href;icon.alt='';
    button.append(icon);picker.append(button);
    button.onclick=()=>apply(button.dataset.side,true);
  }
  function apply(side,save){
    if(!['autobots','decepticons'].includes(side))side=fallback;
    root.dataset.faction=side;
    for(const button of picker.children)button.setAttribute('aria-pressed',String(side===button.dataset.side));
    if(save)try{localStorage.setItem(key,side);}catch{}
    document.dispatchEvent(new CustomEvent('os:faction'));
  }
  if(nav)nav.append(picker);
  else if(document.querySelector('.lang-screen')){
    picker.classList.add('landing-picker');document.body.append(picker);
  }
  apply(get(),false);
  window.addEventListener('storage',e=>{if(!e.key||e.key===key)apply(get(),false);});
  window.addEventListener('pageshow',e=>{if(e.persisted)apply(get(),false);});
  document.addEventListener('os:select-faction',e=>apply(e.detail,true));
})();

/* PATPURALU // interaction layer*/

(() => {
  'use strict';

  const MUSIC_KEY = 'patpur_music_v2';
  let musicStarted = false;
  let rafPending = false;
  let lastScrollY = window.scrollY || 0;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;

  /* -------------------- MUSIC -------------------- */
  function getAudio() { return $('#bgm'); }
  function getMusicBtn() { return $('#musicBtn'); }

  function updateMusicUI(playing) {
    const btn = getMusicBtn();
    if (!btn) return;
    const icon = $('.music-icon', btn);
    const label = $('.music-label', btn);
    if (icon) icon.textContent = playing ? '♫' : '♩';
    if (label) label.textContent = playing ? 'MUSIC ON' : 'MUSIC OFF';
    btn.classList.toggle('playing', playing);
  }

  function startMusic() {
    if (musicStarted) return;
    const audio = getAudio();
    if (!audio || sessionStorage.getItem(MUSIC_KEY) === 'off') return;
    audio.volume = 0;
    audio.play().then(() => {
      musicStarted = true;
      if (reducedMotion) {
        audio.volume = 0.28;
      } else {
        let v = 0;
        const fade = setInterval(() => {
          v = Math.min(v + 0.012, 0.28);
          audio.volume = v;
          if (v >= 0.28) clearInterval(fade);
        }, 80);
      }
      updateMusicUI(true);
    }).catch(() => {});
  }

  window.toggleMusic = function toggleMusic() {
    const audio = getAudio();
    if (!audio) return;
    if (!musicStarted) {
      sessionStorage.removeItem(MUSIC_KEY);
      audio.volume = 0.28;
      audio.play().then(() => {
        musicStarted = true;
        updateMusicUI(true);
      }).catch(() => {});
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => {});
      sessionStorage.removeItem(MUSIC_KEY);
      updateMusicUI(true);
    } else {
      audio.pause();
      sessionStorage.setItem(MUSIC_KEY, 'off');
      updateMusicUI(false);
    }
  };

  function onInteraction() {
    startMusic();
    document.removeEventListener('click', onInteraction);
    document.removeEventListener('keydown', onInteraction);
    document.removeEventListener('touchstart', onInteraction);
  }

  /* -------------------- NAVIGATION -------------------- */
  function buildMobileNav() {
    $$('.navbar').forEach(nav => {
      if ($('.nav-toggle', nav)) return;
      const links = $('.nav-links', nav);
      if (!links) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-toggle';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Open navigation');
      btn.innerHTML = '<span></span><span></span><span></span>';
      nav.appendChild(btn);

      const close = () => {
        nav.classList.remove('nav-open');
        btn.setAttribute('aria-expanded', 'false');
      };

      btn.addEventListener('click', () => {
        const open = !nav.classList.contains('nav-open');
        nav.classList.toggle('nav-open', open);
        btn.setAttribute('aria-expanded', String(open));
      });

      links.addEventListener('click', e => {
        if (e.target.closest('a')) close();
      });

      document.addEventListener('click', e => {
        if (!nav.contains(e.target)) close();
      });
    });
  }

  function setupPageTransitions() {
    window.addEventListener('pageshow',event=>{if(event.persisted)document.body.classList.remove('fade-out');});
    document.addEventListener('click', e => {
      const link = e.target.closest('a[href]');
      if (!link) return;
      if (link.target === '_blank' || link.hasAttribute('download')) return;

      const raw = link.getAttribute('href');
      if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) return;
      if (/^https?:\/\//i.test(raw)) return;
      if (reducedMotion) return;

      e.preventDefault();
      document.body.classList.add('fade-out');
      window.setTimeout(() => { window.location.href = raw; }, 360);
    });
  }

  /* -------------------- AMBIENT SCENE -------------------- */
  function ensureScene() {
    if (!$('.scene-noise')) {
      const noise = document.createElement('div');
      noise.className = 'scene-noise';
      document.body.appendChild(noise);
    }
    if (!$('.scene-grid')) {
      const grid = document.createElement('div');
      grid.className = 'scene-grid';
      document.body.appendChild(grid);
    }
    if (!$('.lang-screen') && !$('.scroll-progress')) {
      const progress = document.createElement('div');
      progress.className = 'scroll-progress';
      document.body.appendChild(progress);
    }
  }

  /* -------------------- PARTICLES -------------------- */
  function setupParticles() {
    let canvas = $('#particles');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'particles';
      document.body.prepend(canvas);
    }

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const mobile = window.innerWidth < 700;
    const count = reducedMotion ? 45 : mobile ? 60 : 115;
    let W = 0, H = 0, dpr = 1;
    let pts = [];
    let mouseX = -9999, mouseY = -9999;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.45 + 0.25,
        vx: (Math.random() - 0.5) * 0.16,
        vy: (Math.random() - 0.5) * 0.16,
        a: Math.random() * 0.55 + 0.15,
        tw: Math.random() * Math.PI * 2
      }));
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    if (!coarsePointer) {
      window.addEventListener('pointermove', e => {
        mouseX = e.clientX;
        mouseY = e.clientY;
      }, { passive: true });
    }

    let animation=0,previous=0;
    const draw = time => {
      if(cyberPrefs.lite()||document.hidden)return;
      if(time-previous<(cyberPrefs.level()==='full'?16:40)){
        animation=requestAnimationFrame(draw);return;
      }
      previous=time;
      const glow=document.documentElement.dataset.faction==='decepticons'?'194,136,255':'255,118,127';
      ctx.clearRect(0, 0, W, H);
      const grid = 112;
      const buckets = new Map();

      for (const p of pts) {
        p.x += p.vx;
        p.y += p.vy;
        p.tw += 0.018;
        if (p.x < -4) p.x = W + 4;
        if (p.x > W + 4) p.x = -4;
        if (p.y < -4) p.y = H + 4;
        if (p.y > H + 4) p.y = -4;

        if (!coarsePointer && !reducedMotion) {
          const dx = p.x - mouseX;
          const dy = p.y - mouseY;
          const d2 = dx * dx + dy * dy;
          if (d2 < 13000 && d2 > 50) {
            const d = Math.sqrt(d2);
            const force = (1 - d / 114) * 0.012;
            p.x += dx * force;
            p.y += dy * force;
          }
        }

        const alpha = p.a * (0.7 + Math.sin(p.tw + time * 0.0003) * 0.3);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${glow},${Math.max(0.04, alpha * 0.34)})`;
        ctx.fill();

        const gx = Math.floor(p.x / grid);
        const gy = Math.floor(p.y / grid);
        const key = `${gx}:${gy}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(p);
      }

      const seen = new Set();
      for (const [key, arr] of buckets) {
        const [gx, gy] = key.split(':').map(Number);
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const list = buckets.get(`${gx + ox}:${gy + oy}`);
            if (!list) continue;
            for (const a of arr) {
              for (const b of list) {
                if (a === b) continue;
                const id = a.x < b.x || (a.x === b.x && a.y <= b.y) ? `${a.x}:${a.y}|${b.x}:${b.y}` : `${b.x}:${b.y}|${a.x}:${a.y}`;
                if (seen.has(id)) continue;
                seen.add(id);
                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const d = Math.hypot(dx, dy);
                if (d < 96) {
                  ctx.beginPath();
                  ctx.moveTo(a.x, a.y);
                  ctx.lineTo(b.x, b.y);
                  ctx.strokeStyle = `rgba(${glow},${(1 - d / 96) * 0.055})`;
                  ctx.lineWidth = 0.45;
                  ctx.stroke();
                }
              }
            }
          }
        }
      }

      animation=requestAnimationFrame(draw);
    };

    const resume=()=>{
      cancelAnimationFrame(animation);
      if(!cyberPrefs.lite()&&!document.hidden)animation=requestAnimationFrame(draw);
    };
    document.addEventListener('visibilitychange',resume);
    document.addEventListener('os:quality',resume);
    resume();
  }

  /* -------------------- HOMEPAGE EXTRAS -------------------- */
  /* -------------------- CINEMATIC FACTION VIDEO -------------------- */
  function setupScrollVideo() {
    const tracks = $$('.video-scroll-track.faction-video-intro');
    if (!tracks.length) return;

    tracks.forEach(track => {
      const video = $('.scroll-video', track);
      if (!video) return;

      const body = document.body;
      if(cyberPrefs.lite()){
        const mobileSource=video.querySelector('source[media]');
        if(mobileSource && mobileSource.src && window.innerWidth>700){
          video.src=mobileSource.src;
        }
      }
      body.classList.add('faction-intro-locked');
      video.muted = true;
      video.defaultMuted = true;
      video.volume = 0;
      video.autoplay = false;
      video.loop = false;
      video.playsInline = true;
      video.pause();

      const skip = document.createElement('button');
      skip.type = 'button';
      skip.className = 'faction-intro-skip';
      skip.textContent = document.documentElement.lang === 'en' ? 'SKIP' : 'SALTAR';
      skip.setAttribute('aria-label', document.documentElement.lang === 'en' ? 'Skip intro' : 'Saltar introducción');
      track.querySelector('.video-scroll-sticky')?.appendChild(skip);

      let frame = null, delay = null, released = false;
      function cancelScroll() {
        clearTimeout(delay);
        if (frame !== null) cancelAnimationFrame(frame);
        delay = frame = null;
      }
      // Only real scrolling intent interrupts the automatic movement.
      function interrupt(event) {
        if (!released || event.target === skip) return;
        if (event.type === 'pointerdown' && event.pointerType !== 'mouse') return;
        if (event.type === 'keydown' && !['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) return;
        cancelScroll();
      }
      for (const type of ['wheel','touchmove','pointerdown','keydown']) {
        window.addEventListener(type,interrupt,{passive:true});
      }
      function smoothScrollTo(element,duration=1900) {
        cancelScroll();
        const from = window.scrollY;
        const to = element === track ? 0 : Math.max(0,
          element.offsetTop + (element.offsetParent?.getBoundingClientRect().top || 0)
          + from - ($('.navbar')?.offsetHeight || 0) - 12);
        const start = performance.now();
        function move(now) {
          const t = reducedMotion ? 1 : Math.max(0,Math.min((now-start)/duration,1));
          const eased = t*t*(3-2*t);
          window.scrollTo({top:from+(to-from)*eased,behavior:'instant'});
          frame = t < 1 ? requestAnimationFrame(move) : null;
        }
        frame = requestAnimationFrame(move);
      }

      const backTop = document.createElement('button');
      backTop.type = 'button';
      backTop.className = 'faction-back-top';
      backTop.textContent = document.documentElement.lang === 'en' ? '↑ BACK TO TOP' : '↑ VOLVER ARRIBA';
      backTop.setAttribute('aria-label', document.documentElement.lang === 'en' ? 'Back to the top of this section' : 'Volver al inicio de esta sección');
      backTop.addEventListener('click', () => smoothScrollTo(track, 1900));
      document.body.appendChild(backTop);

      const syncBack = () => { backTop.hidden = !released || window.scrollY < 120; };
      window.addEventListener('scroll',syncBack,{passive:true});
      syncBack();
      const releaseIntro = () => {
        if (released) return;
        released = true;
        video.pause();
        track.classList.add('is-complete');
        body.classList.remove('faction-intro-locked');
        body.classList.add('faction-intro-released');
        skip.disabled = true;
        skip.classList.add('is-hidden');
        syncBack();
        const destination = $('.projects-page > .page-header');
        if (destination && window.scrollY < 70) {
          delay = setTimeout(() => {
            if (window.scrollY < 70) smoothScrollTo(destination);
          },180);
        }
      };
      video.addEventListener('ended',releaseIntro,{once:true});
      video.addEventListener('error',releaseIntro,{once:true});
      skip.addEventListener('click',releaseIntro,{once:true});
      if (video.error || window.scrollY >= 70) { releaseIntro(); return; }
      // An unavailable or blocked video must never leave the page locked.
      try { video.play()?.catch(releaseIntro); } catch { releaseIntro(); }
    });
  }

  function setupHomeExtras() {
    const hero = $('.hero-wrapper');
    if (!hero || $('.scroll-cue')) return;

    const cue = document.createElement('div');
    cue.className = 'scroll-cue';
    cue.innerHTML = '<span>SCROLL TO EXPLORE</span><i></i>';
    hero.appendChild(cue);

    if (!$('.home-command')) {
      const lang = document.documentElement.lang === 'en' ? 'en' : 'es';
      const isEn = lang === 'en';
      const section = document.createElement('section');
      section.className = 'home-command';
      section.id = 'explore';
      section.innerHTML = `
        <div class="home-command-head">
          <p class="section-kicker">${isEn ? 'SYSTEM // NAVIGATION' : 'SISTEMA // NAVEGACIÓN'}</p>
          <h2>${isEn ? 'Explore the archive' : 'Explora el archivo'}</h2>
          <p>${isEn ? 'A layered portfolio built around projects, experiments and low-level systems.' : 'Un portfolio por capas construido alrededor de proyectos, experimentos y sistemas de bajo nivel.'}</p>
        </div>
        <div class="home-module-grid">
          <a class="home-module autobot-module" href="${isEn ? 'autobots-en.html' : 'autobots-es.html'}">
            <span class="module-index">01</span><img src="../img/autobots.png" alt="Autobots"><div><strong>AUTOBOTS</strong><span>${isEn ? 'Utility · automation · hardware' : 'Utilidad · automatización · hardware'}</span></div><b>↗</b>
          </a>
          <a class="home-module decep-module" href="${isEn ? 'decepticons-en.html' : 'decepticons-es.html'}">
            <span class="module-index">02</span><img src="../img/decepticons.png" alt="Decepticons"><div><strong>DECEPTICONS</strong><span>${isEn ? 'ASM · binaries · low level' : 'ASM · binarios · bajo nivel'}</span></div><b>↗</b>
          </a>
          <a class="home-module about-module" href="${isEn ? 'about-en.html' : 'about-es.html'}">
            <span class="module-index">03</span><img src="../img/info.png" alt="About"><div><strong>${isEn ? 'ABOUT' : 'SOBRE MÍ'}</strong><span>${isEn ? 'Profile · stack · stats' : 'Perfil · herramientas · estadísticas'}</span></div><b>↗</b>
          </a>
        </div>
        <div class="home-system-line"><span>SYS.STATUS</span><i></i><span>${isEn ? 'ONLINE' : 'EN LÍNEA'}</span><span>PORTFOLIO.V3</span><span>ES // EN</span></div>
      `;
      hero.insertAdjacentElement('afterend', section);
    }
  }

  /* -------------------- NAV STATE / BACK TO TOP -------------------- */


  function updateScroll() {
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const y = Math.max(0, window.scrollY || 0);
    const ratio = Math.min(1, y / max);
    const dir = y >= lastScrollY ? 1 : -1;
    lastScrollY = y;

    doc.style.setProperty('--scroll', ratio.toFixed(4));
    doc.style.setProperty('--scroll-y', `${y}px`);

    if (document.body.classList.contains('cybertron-bg') && !reducedMotion) {
      const bgShift = 50 + Math.min(9, y * 0.012);
      doc.style.setProperty('--cybertron-bg-y', `${bgShift}%`);
      doc.style.setProperty('--cybertron-drift', `${Math.min(34, y * -0.018).toFixed(1)}px`);
    }

    const bar = $('.scroll-progress');
    if (bar) bar.style.transform = `scaleX(${ratio})`;

    const nav = $('.navbar');
    if (nav) {
      nav.classList.toggle('scrolled', y > 24);
      nav.classList.toggle('nav-hidden', !reducedMotion && dir > 0 && y > 160 && document.body.classList.contains('nav-autohide'));
    }

    const hero = $('.hero-wrapper');
    if (hero && !reducedMotion) {
      const fade = Math.min(1, y / Math.max(1, window.innerHeight * 0.72));
      hero.style.setProperty('--hero-fade', String(1 - fade * 0.82));
      hero.style.setProperty('--hero-shift', `${y * 0.16}px`);
    }

    document.querySelectorAll('[data-parallax]').forEach(el => {
      const speed = Number(el.dataset.parallax) || 0.1;
      const rect = el.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      const offset = (window.innerHeight / 2 - center) * speed;
      el.style.setProperty('--parallax-y', `${offset}px`);
    });

    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(() => {
        document.body.classList.toggle('scrolling', Math.abs(dir) === 1);
        rafPending = false;
      });
    }
  }

  function setupScroll() {
    const isHome = !!$('.hero-wrapper');
    if (isHome) document.body.classList.add('nav-autohide');
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    updateScroll();
  }

  function setupReveals() {
    const selectors = [
      '.faction-card', '.project-card', '.detail-section', '.about-section',
      '.about-banner', '.about-header', '.detail-hero', '.detail-screenshot',
      '.wip-box', '.home-module', '.lang-btn', '.fake-terminal', '.fake-panel'
    ];
    const elements = $$(selectors.join(','));
    if (!elements.length) return;

    elements.forEach((el, i) => {
      el.classList.add('reveal-ready');
      if (el.style.getPropertyValue('--reveal-delay') === '') {
        el.style.setProperty('--reveal-delay', `${Math.min(i * 55, 450)}ms`);
      }
    });

    if (reducedMotion || !('IntersectionObserver' in window)) {
      elements.forEach(el => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' });

    elements.forEach(el => observer.observe(el));
  }

  function tiltTargets() {
    return $$('.faction-card, .project-card, .detail-section, .detail-screenshot, .about-section, .lang-btn, .home-module');
  }

  function setupTilt() {
    if (coarsePointer || reducedMotion) return;

    tiltTargets().forEach(card => {
      if (card.dataset.tiltReady) return;
      card.dataset.tiltReady = '1';
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
      card.style.setProperty('--lift', '0px');
      card.style.setProperty('--tilt-scale', '1');

      const glow = document.createElement('span');
      glow.className = 'card-glow';
      card.appendChild(glow);

      const reset = () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--lift', '0px');
        card.style.setProperty('--tilt-scale', '1');
        glow.style.setProperty('--gx', '50%');
        glow.style.setProperty('--gy', '50%');
      };

      card.addEventListener('pointermove', e => {
        if(cyberPrefs.lite())return;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        const rx = (0.5 - y) * 8;
        const ry = (x - 0.5) * 9;
        card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        card.style.setProperty('--lift', '-8px');
        card.style.setProperty('--tilt-scale', '1.012');
        glow.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
        glow.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
      });

      card.addEventListener('pointerleave', reset);
    });
  }

  function setupMicroFX() {
    if (coarsePointer || reducedMotion) return;
    $$('.btn, .btn-large, .btn-back, .music-btn').forEach(btn => {
      if (btn.dataset.microReady) return;
      btn.dataset.microReady = '1';
      btn.addEventListener('pointermove', e => {
        if(cyberPrefs.lite())return;
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        btn.style.setProperty('--bx', `${(x * 5).toFixed(2)}px`);
        btn.style.setProperty('--by', `${(y * 4).toFixed(2)}px`);
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.setProperty('--bx', '0px');
        btn.style.setProperty('--by', '0px');
      });
    });

    $$('.project-img, .about-banner, .detail-screenshot img').forEach(img => {
      img.addEventListener('load', () => img.closest('.project-card, .about-page, .project-detail')?.classList.add('media-ready'), { once: true });
    });
  }

  function setupNavState() {
    const current = location.pathname.split('/').pop().toLowerCase();
    $$('.nav-links a').forEach(link => {
      const href = (link.getAttribute('href') || '').split('/').pop().toLowerCase();
      if (!href || href.startsWith('http') || href === '#') return;
      if (href === current) {
        link.classList.add('current');
        link.setAttribute('aria-current', 'page');
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      $$('.navbar.nav-open').forEach(nav => nav.classList.remove('nav-open'));
    });
  }

  function setupBackTop() {
    if ($('.lang-screen, .back-top, .faction-back-top')) return;
    const btn = document.createElement('button');
    btn.className = 'back-top';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Back to top');
    btn.innerHTML = '↑';
    document.body.appendChild(btn);
    const sync = () => btn.classList.toggle('show', window.scrollY > window.innerHeight * 0.65);
    window.addEventListener('scroll', sync, { passive:true });
    sync();
    btn.addEventListener('click', () => window.scrollTo({ top:0, behavior: reducedMotion ? 'auto' : 'smooth' }));
  }

  /* -------------------- LANGUAGE MEMORY -------------------- */
  function setupLanguageMemory() {
    const page = location.pathname;
    const isLanguageChooser = page.endsWith('/index.html') || page.endsWith('/');
    if (isLanguageChooser) return;
    const current = document.documentElement.lang === 'en' ? 'en' : 'es';
    try { localStorage.setItem('patpur_language', current); } catch (_) {}
  }



  /* -------------------- V4 GLOBAL CHROME -------------------- */
  function setupLanguageSwitch() {
    $$('.navbar').forEach(nav => {
      const links = $('.nav-links', nav);
      if (!links || $('.nav-language', links)) return;

      // Build the language target from the real /es/ or /en/ segment.
      // This works both on GitHub Pages and when opening the site locally
      // from a file:// path (where those segments are not at pathname[0]).
      const path = decodeURIComponent(location.pathname.replace(/\\/g, '/'));
      const match = path.match(/(?:^|\/)(es|en)\/(proyectos\/)?([^\/]+\.html)$/i);
      if (!match) return;

      const currentLang = match[1].toLowerCase();
      const projectPath = match[2] || '';
      const currentName = match[3];
      const targetLang = currentLang === 'en' ? 'es' : 'en';
      const cleanName = currentName.replace(/\.html+$/i, '').replace(/-(en|es)$/i, '');

      let relativeRoot;
      let targetName;
      if (projectPath) {
        relativeRoot = '../../';
        targetName = cleanName + '.html';
      } else {
        relativeRoot = '../';
        targetName = cleanName + (targetLang === 'en' ? '-en.html' : '-es.html');
      }

      const target = relativeRoot + targetLang + '/' + projectPath + targetName;

      const li = document.createElement('li');
      li.className = 'nav-language';
      const a = document.createElement('a');
      a.href = target;
      a.setAttribute('lang', targetLang);
      a.textContent = targetLang.toUpperCase();
      a.setAttribute('aria-label', targetLang === 'es' ? 'Cambiar a español' : 'Switch to English');
      li.appendChild(a);
      links.appendChild(li);
    });
  }

  function setupSectionMarkers() {
    const content = document.querySelector('.projects-page, .about-page, .project-detail, .home-command');
    if (!content || $('.page-marker')) return;
    const marker = document.createElement('div');
    marker.className = 'page-marker';
    marker.innerHTML = '<span></span><b></b><small>SCROLL</small>';
    document.body.appendChild(marker);
  }

  function setupPageFooter() {
    if ($('.site-footer, .os-footer') || location.pathname.endsWith('/index.html') || location.pathname === '/' || location.pathname.endsWith('index.html') && !document.querySelector('.hero-wrapper')) return;
    const isEn = document.documentElement.lang === 'en';
    const footer = document.createElement('footer');
    footer.className = 'site-footer';
    footer.innerHTML = `
      <div class="site-footer-line"><span></span></div>
      <div class="site-footer-grid">
        <strong>PATPUR<em>ALU</em></strong>
        <span>${isEn ? 'PERSONAL PORTFOLIO · ES / EN' : 'PORTFOLIO PERSONAL · ES / EN'}</span>
        <span>${isEn ? 'SYSTEM ONLINE' : 'SISTEMA EN LÍNEA'}</span>
        <a href="${location.pathname.includes('/proyectos/') ? '../' : ''}${isEn ? 'index-en.html' : 'index-es.html'}">${isEn ? 'BACK TO HOME ↗' : 'VOLVER AL INICIO ↗'}</a>
      </div>`;
    document.body.appendChild(footer);
  }

  function setupVideoCleanup() {}

  function setupCardDepthDecor() {
    $$('.faction-card, .project-card, .about-section, .detail-section, .detail-screenshot, .home-module').forEach(card => {
      if (card.dataset.chromeReady) return;
      card.dataset.chromeReady = '1';
      const mark = document.createElement('span');
      mark.className = 'card-corner';
      card.appendChild(mark);
    });
  }

  /* -------------------- TRANSFORMER ATMOSPHERE -------------------- */
  function setupTransformerAtmosphere() {
    const body = document.body;
    if (!$('.cybertron-layer') && body.classList.contains('cybertron-bg')) {
      const bg = document.createElement('div');
      bg.className = 'cybertron-layer';
      document.body.prepend(bg);
    }

    if ($('.tf-atmosphere')) return;
    const faction = body.classList.contains('autobots-page') ? 'autobots' :
      body.classList.contains('decepticons-page') ? 'decepticons' :
      body.classList.contains('about-page') || $('.about-page') ? 'core' :
      $('.hero-wrapper') ? 'cybertron' : 'core';

    const atmosphere = document.createElement('div');
    atmosphere.className = `tf-atmosphere tf-${faction}`;
    atmosphere.setAttribute('aria-hidden', 'true');
    atmosphere.innerHTML = `
      <div class="tf-frame tf-frame-a"></div>
      <div class="tf-frame tf-frame-b"></div>
      <div class="tf-emblem-watermark"></div>
      <div class="tf-status-readout">
        <span>${faction === 'autobots' ? 'AUTOBOTS' : faction === 'decepticons' ? 'DECEPTICONS' : faction === 'cybertron' ? 'CYBERTRON' : 'PATPUR'}</span>
        <i></i>
        <b>${faction === 'autobots' ? 'NODE 01' : faction === 'decepticons' ? 'NODE 02' : 'ARCHIVE'}</b>
      </div>
    `;
    document.body.appendChild(atmosphere);
  }



  /* -------------------- V7 // CINEMATIC HOME SYSTEM -------------------- */
  function setupV7CinematicHome() {
    const hero = $('.hero-wrapper');
    if (!hero) return;

    // Boot overlay: lightweight, skippable, and only used on the homepage.
    if (!$('.system-boot')) {
      const boot = document.createElement('div');
      boot.className = 'system-boot';
      const en = document.documentElement.lang === 'en';
      boot.innerHTML = `
        <div class="boot-grid"></div>
        <div class="boot-core">
          <div class="boot-mark"><span></span><b>SR</b><span></span></div>
          <p class="boot-kicker">PATPURALU // ${en ? 'CYBERTRON LINK' : 'ENLACE CYBERTRON'}</p>
          <div class="boot-line"><span class="boot-caret"></span><strong class="boot-message">${en ? 'INITIALIZING SYSTEM' : 'INICIANDO SISTEMA'}</strong></div>
          <div class="boot-progress"><i></i></div>
          <small class="boot-status">00 // 04</small>
        </div>`;
      document.body.appendChild(boot);
      document.body.classList.add('system-booting');

      const messages = en
        ? ['INITIALIZING SYSTEM','LINKING CYBERTRON','SYNCING FACTION DATA','SYSTEM READY']
        : ['INICIANDO SISTEMA','CONECTANDO CYBERTRON','SINCRONIZANDO DATOS','SISTEMA LISTO'];
      let index = 0;
      const msg = $('.boot-message', boot);
      const status = $('.boot-status', boot);
      const progress = $('.boot-progress i', boot);
      const advance = () => {
        index += 1;
        if (index < messages.length) {
          if (msg) msg.textContent = messages[index];
          if (status) status.textContent = `0${index} // 04`;
          if (progress) progress.style.width = `${Math.round((index / (messages.length - 1)) * 100)}%`;
          window.setTimeout(advance, 310);
        } else {
          window.setTimeout(() => {
            document.body.classList.remove('system-booting');
            boot.classList.add('boot-complete');
            window.setTimeout(() => boot.remove(), 620);
          }, 340);
        }
      };
      window.setTimeout(advance, 320);
    }

    if (!$('.hero-orbit')) {
      const orbit = document.createElement('div');
      orbit.className = 'hero-orbit';
      orbit.innerHTML = '<span class="orbit-ring ring-1"></span><span class="orbit-ring ring-2"></span><span class="orbit-node node-1"></span><span class="orbit-node node-2"></span>';
      hero.appendChild(orbit);
    }

    if (!$('.hero-techreadout')) {
      const readout = document.createElement('div');
      readout.className = 'hero-techreadout';
      const en = document.documentElement.lang === 'en';
      readout.innerHTML = `
        <span>${en ? 'CYBERTRON SKYLINE' : 'CYBERTRON SKYLINE'}</span>
        <i></i><span>${en ? 'SIGNAL LOCKED' : 'SEÑAL BLOQUEADA'}</span>
        <i></i><span>SR-01</span>`;
      hero.appendChild(readout);
    }

    if (!$('.hero-scroll-label')) {
      const label = document.createElement('div');
      label.className = 'hero-scroll-label';
      label.innerHTML = '<span>01</span><i></i><b>SCROLL</b><i></i><span>03</span>';
      hero.appendChild(label);
    }

    // Pointer movement only adjusts a very subtle scene light; no custom cursor is rendered.
    if (!coarsePointer && !reducedMotion) {
      let px = 50, py = 50, pending = false;
      hero.addEventListener('pointermove', e => {
        const r = hero.getBoundingClientRect();
        px = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
        py = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
          hero.style.setProperty('--hero-mx', `${px.toFixed(1)}%`);
          hero.style.setProperty('--hero-my', `${py.toFixed(1)}%`);
          pending = false;
        });
      }, { passive: true });
      hero.addEventListener('pointerleave', () => {
        hero.style.setProperty('--hero-mx', '50%');
        hero.style.setProperty('--hero-my', '50%');
      }, { passive: true });
    }

  }

  /* -------------------- V7 // PROJECT DOSSIER FX -------------------- */
  function setupV7ProjectChrome() {
    const cards = $$('.project-card');
    cards.forEach((card, index) => {
      card.style.setProperty('--node-index', `0${Math.min(9,index+1)}`);
      if (!card.querySelector('.project-node-chip')) {
        const chip = document.createElement('span');
        chip.className = 'project-node-chip';
        chip.textContent = `NODE 0${Math.min(9,index+1)} // READY`;
        card.appendChild(chip);
      }
    });
    $$('.project-detail').forEach(detail => detail.classList.add('dossier-detail'));
  }

  /* -------------------- V7 // ABOUT TERMINAL / DATA FX -------------------- */
  function setupV7About() {
    const page = $('.about-redesign');
    if (!page || $('.about-side-status')) return;
    const status = document.createElement('aside');
    status.className = 'about-side-status';
    status.innerHTML = '<span>PROFILE NODE</span><i></i><b>ONLINE</b><small>SHOCKROOT</small>';
    document.body.appendChild(status);
  }



  /* -------------------- V10 // CYBERTRON EXPERIENCE -------------------- */
  function setupV10Experience() {
    const lang = document.documentElement.lang === 'en';
    const home = $('.hero-wrapper');
    const projectList = $('.projects-grid');
    const detail = $('.project-detail');
    const about = $('.about-redesign');
    const chooser = $('.language-entry-screen');

    // Cleaner, stronger homepage command console.
    if (home && !$('.home-console')) {
      const consolePanel = document.createElement('div');
      consolePanel.className = 'home-console';
      consolePanel.innerHTML = `
        <div class="home-console-left">
          <span class="console-live"><i></i>${lang ? 'LIVE LINK' : 'ENLACE ACTIVO'}</span>
          <span>${lang ? 'CYBERTRON NODE // SR-01' : 'NODO CYBERTRON // SR-01'}</span>
        </div>
        <div class="home-console-mid"><span></span><b></b><span></span><em></em></div>
        <div class="home-console-right"><span>${lang ? 'ARCHIVE' : 'ARCHIVO'}</span><strong>03</strong></div>`;
      home.appendChild(consolePanel);
    }

    // Faction pages get a slim identity band after the main heading.
    if (projectList && !$('.faction-identity-band')) {
      const faction = document.body.classList.contains('decepticons-page') ? 'DECEPTICONS' : 'AUTOBOTS';
      const node = faction === 'DECEPTICONS' ? 'NODE 02' : 'NODE 01';
      const band = document.createElement('div');
      band.className = 'faction-identity-band';
      band.innerHTML = `
        <div><span class="identity-dot"></span><b>${faction}</b><small>${lang ? 'FACTION CHANNEL' : 'CANAL DE FACCION'}</small></div>
        <div class="identity-line"></div>
        <div><small>${lang ? 'ACTIVE ARCHIVE' : 'ARCHIVO ACTIVO'}</small><b>${node}</b></div>`;
      const header = $('.page-header', projectList.parentElement);
      (header || projectList).insertAdjacentElement('afterend', band);
    }

    // Project cards: lightweight technical footer instead of extra heavy widgets.
    if (projectList) {
      $$('.project-card').forEach((card, index) => {
        if (card.querySelector('.project-techline')) return;
        const title = $('.project-title', card)?.textContent.trim() || 'PROJECT';
        const tech = document.createElement('div');
        tech.className = 'project-techline';
        const node = String(index + 1).padStart(2, '0');
        tech.innerHTML = `<span>UNIT ${node}</span><i></i><span>${title}</span><b>${lang ? 'OPEN' : 'ABRIR'} ↗</b>`;
        const body = $('.project-body', card);
        if (body) body.insertBefore(tech, body.firstChild);
      });
    }

    // Project detail: add a compact dossier header with data derived from the page itself.
    if (detail && !$('.detail-dossier-bar', detail)) {
      const faction = document.body.classList.contains('decepticons-page') ? 'DECEPTICONS' : 'AUTOBOTS';
      const title = $('.detail-title', detail)?.textContent.trim() || 'PROJECT';
      const status = $('.project-status', detail)?.textContent.trim() || (lang ? 'ACTIVE' : 'ACTIVO');
      const bar = document.createElement('div');
      bar.className = 'detail-dossier-bar';
      bar.innerHTML = `
        <span><i></i>${faction}</span>
        <span>PROJECT // <b>${title.toUpperCase()}</b></span>
        <span>${lang ? 'STATUS' : 'ESTADO'} // <b>${status.toUpperCase()}</b></span>`;
      detail.prepend(bar);
    }

    // About gets a compact profile strip and a soft image treatment.
    if (about && !$('.about-command-strip', about)) {
      const strip = document.createElement('div');
      strip.className = 'about-command-strip';
      strip.innerHTML = `
        <span><i></i>${lang ? 'PROFILE NODE' : 'NODO DE PERFIL'}</span>
        <span>${lang ? 'SHOCKROOT' : 'SHOCKROOT'}</span>
        <span>${lang ? 'STATUS // ONLINE' : 'ESTADO // EN LÍNEA'}</span>`;
      const head = $('.about-command-head', about);
      (head || about).insertAdjacentElement('beforebegin', strip);
    }

    // Language chooser becomes a true entry console.
    if (chooser && !$('.language-system-line', chooser)) {
      const line = document.createElement('div');
      line.className = 'language-system-line';
      line.innerHTML = `<span>CYBERTRON // LANGUAGE NODE</span><i></i><span>02 CHANNELS</span><i></i><span>READY</span>`;
      chooser.appendChild(line);
    }
  }



  /* -------------------- PROJECT SHOWCASE: SEARCH, FILTERS, DETAILS & GITHUB -------------------- */
  function setupProjectShowcase() {
    const grid = $('.projects-grid');
    if (!grid || grid.dataset.showcaseReady === 'true') return;
    grid.dataset.showcaseReady = 'true';

    const lang = (document.documentElement.lang || 'es').toLowerCase().startsWith('en');
    const isDecepticon = document.body.classList.contains('decepticons-page');
    const t = lang ? {
      search: 'Search projects…', all: 'All categories', tech: 'All technologies', status: 'All statuses', active: 'Active', wip: 'In development',
      count: 'projects found', details: 'Details', close: 'Close', technologies: 'TECHNOLOGIES', overview: 'PROJECT OVERVIEW',
      github: 'GITHUB REPOSITORY', stars: 'Stars', forks: 'Forks', updated: 'Last push', loading: 'Loading GitHub data…',
      unavailable: 'GitHub data unavailable', noResults: 'No projects match your search.', openRepo: 'Open repository',
      categories: { 'Web App':'Web', 'Android':'Mobile', 'Base de datos':'Data', 'Networking':'Networking', 'ARP':'Networking', 'Port Scan':'Security', 'OSINT':'Security', 'Assembly':'Low level', 'C':'Low level', 'C++':'Development', 'Python':'Development', 'ESP32':'Hardware', 'PlatformIO':'Hardware' }
    } : {
      search: 'Buscar proyectos…', all: 'Todas las categorías', tech: 'Todas las tecnologías', status: 'Todos los estados', active: 'Activo', wip: 'En desarrollo',
      count: 'proyectos encontrados', details: 'Detalles', close: 'Cerrar', technologies: 'TECNOLOGÍAS', overview: 'RESUMEN DEL PROYECTO',
      github: 'REPOSITORIO GITHUB', stars: 'Estrellas', forks: 'Forks', updated: 'Último push', loading: 'Cargando datos de GitHub…',
      unavailable: 'Datos de GitHub no disponibles', noResults: 'No hay proyectos que coincidan con la búsqueda.', openRepo: 'Abrir repositorio',
      categories: { 'Web App':'Web', 'Android':'Móvil', 'Base de datos':'Datos', 'Networking':'Redes', 'ARP':'Redes', 'Port Scan':'Seguridad', 'OSINT':'Seguridad', 'Assembly':'Bajo nivel', 'C':'Bajo nivel', 'C++':'Desarrollo', 'Python':'Desarrollo', 'ESP32':'Hardware', 'PlatformIO':'Hardware' }
    };

    const cards = $$('.project-card', grid);
    const categoryFor = card => {
      const tags = $$('.stack-tag', card).map(el => el.textContent.trim());
      const declared = {
        networking: t.categories.Networking, hardware: t.categories.ESP32,
        security: t.categories.OSINT
      }[card.dataset.category];
      if (declared) return declared;
      const categories = [...new Set(tags.map(tag => t.categories[tag] || (/(web|html|css|javascript)/i.test(tag) ? 'Web' : /(python|java|c\+\+)/i.test(tag) ? 'Desarrollo' : 'Otros')) )];
      return categories[0] || (lang ? 'Other' : 'Otros');
    };
    const readRepo = card => {
      const link = $$('a[href*="github.com/"]', card).find(a => {
        try { const u = new URL(a.href); return u.pathname.split('/').filter(Boolean).length >= 2; } catch (_) { return false; }
      });
      if (!link) return null;
      try {
        const parts = new URL(link.href).pathname.split('/').filter(Boolean);
        if (parts.length < 2 || parts[1].toLowerCase() === 'patpuralu') return null;
        return { owner: parts[0], repo: parts[1].replace(/\.git$/, ''), url: `https://github.com/${parts[0]}/${parts[1]}` };
      } catch (_) { return null; }
    };

    const toolbar = document.createElement('section');
    toolbar.className = 'project-tools';
    toolbar.setAttribute('aria-label', lang ? 'Project search and filters' : 'Buscador y filtros de proyectos');
    toolbar.innerHTML = `
      <div class="project-tools-top">
        <label class="project-search"><span aria-hidden="true">⌕</span><input type="search" autocomplete="off" placeholder="${t.search}" aria-label="${t.search}"></label>
        <label class="project-filter-label"><span class="sr-only">${t.all}</span><select class="project-category-filter" aria-label="${t.all}"><option value="">${t.all}</option></select></label>
        <label class="project-filter-label"><span class="sr-only">${t.tech}</span><select class="project-tech-filter" aria-label="${t.tech}"><option value="">${t.tech}</option></select></label>
        <label class="project-filter-label"><span class="sr-only">${t.status}</span><select class="project-status-filter" aria-label="${t.status}"><option value="">${t.status}</option><option value="active">${t.active}</option><option value="wip">${t.wip}</option></select></label>
      </div>
      <div class="project-tools-meta"><span class="project-results-count" aria-live="polite"></span><span class="project-tools-line"></span><span class="project-tools-faction">${isDecepticon ? 'DECEPTICON ARCHIVE' : 'AUTOBOT ARCHIVE'}</span></div>`;
    grid.parentNode.insertBefore(toolbar, grid);

    const search = $('.project-search input', toolbar);
    const categorySelect = $('.project-category-filter', toolbar);
    const techSelect = $('.project-tech-filter', toolbar);
    const statusSelect = $('.project-status-filter', toolbar);
    const count = $('.project-results-count', toolbar);
    const categories = [...new Set(cards.map(categoryFor))].sort((a,b)=>a.localeCompare(b));
    categories.forEach(category => { const option = document.createElement('option'); option.value = category; option.textContent = category; categorySelect.appendChild(option); });
    const technologies = [...new Set(cards.flatMap(card => $$('.stack-tag', card).map(tag => tag.textContent.trim())))].sort((a,b)=>a.localeCompare(b));
    technologies.forEach(technology => { const option = document.createElement('option'); option.value = technology.toLocaleLowerCase(); option.textContent = technology; techSelect.appendChild(option); });

    cards.forEach((card, index) => {
      const title = $('.project-title', card)?.textContent.trim() || 'Project';
      const description = $('.project-desc', card)?.textContent.trim() || '';
      const tags = $$('.stack-tag', card).map(el => el.textContent.trim());
      const status = card.querySelector('.status-wip') ? 'wip' : 'active';
      const repo = readRepo(card);
      card.dataset.search = [title, description, ...tags].join(' ').toLocaleLowerCase();
      card.dataset.category = categoryFor(card);
      card.dataset.status = status;
      card.dataset.technologies = tags.map(tag => tag.toLocaleLowerCase()).join('|');
      card.dataset.version = card.dataset.version || 'unreleased';
      card.dataset.projectIndex = String(index + 1);
      card.dataset.repo = repo ? `${repo.owner}/${repo.repo}` : '';

      const body = $('.project-body', card);
      const buttons = $('.project-buttons', card);
      if (body && buttons && !$('.project-details-trigger', buttons)) {
        const detailButton = document.createElement('button');
        detailButton.type = 'button';
        detailButton.className = `btn project-details-trigger ${isDecepticon ? 'project-details-decep' : 'project-details-auto'}`;
        detailButton.textContent = t.details;
        detailButton.setAttribute('aria-label', `${t.details}: ${title}`);
        buttons.appendChild(detailButton);
      }

      if (repo && !$('.project-github-stats', body)) {
        const stats = document.createElement('div');
        stats.className = 'project-github-stats';
        stats.innerHTML = `<span class="github-stats-loading">${t.loading}</span>`;
        body.insertBefore(stats, buttons || null);
        fetch(`https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}`, { headers: { Accept: 'application/vnd.github+json' } })
          .then(response => { if (!response.ok) throw new Error('GitHub API'); return response.json(); })
          .then(data => {
            stats.replaceChildren();
            const metric = (symbol, label, value) => { const el = document.createElement('span'); el.className = 'github-stat'; const strong = document.createElement('b'); strong.textContent = `${symbol} ${typeof value === 'number' ? value.toLocaleString() : value}`; const small = document.createElement('small'); small.textContent = label; el.append(strong, small); return el; };
            stats.append(metric('★', t.stars, Number(data.stargazers_count || 0)), metric('⑂', t.forks, Number(data.forks_count || 0)));
            if (data.language) stats.append(metric('⌘', '', data.language));
            const updatedDate = data.pushed_at ? new Date(data.pushed_at).toLocaleDateString(lang ? 'en' : 'es') : '—';
            stats.append(metric('↻', t.updated, updatedDate));
            stats.title = `${t.updated}: ${updatedDate}`;
            stats.dataset.updated = data.pushed_at || '';
            card.dataset.githubUpdated = data.pushed_at || '';
            card.dataset.githubStars = String(data.stargazers_count || 0);
            card.dataset.githubForks = String(data.forks_count || 0);
            card.dataset.githubLanguage = data.language || '';
          })
          .catch(() => { stats.textContent = t.unavailable; stats.classList.add('is-unavailable'); });
      }
    });

    let favoritesOnly=false;
    const favoriteFilter=document.createElement('button');
    favoriteFilter.className='favorite-filter';
    favoriteFilter.type='button';
    favoriteFilter.setAttribute('aria-pressed','false');
    $('.project-tools-meta',toolbar).prepend(favoriteFilter);
    const stars=cards.map(card=>{
      const title=$('.project-title',card),name=title.textContent.trim();
      const row=document.createElement('div'),button=document.createElement('button');
      row.className='favorite-row';button.className='save-project';button.type='button';
      title.before(row);row.append(title,button);
      button.onclick=()=>cyberPrefs.toggle(name);
      return {name,button,card};
    });
    function updateStars(){
      let total=0;
      for(const {name,button,card} of stars){
        const saved=cyberPrefs.has(name);
        card.dataset.saved=String(saved);
        if(saved)total++;
        button.textContent=saved?'★':'☆';
        button.setAttribute('aria-pressed',String(saved));
        button.title=(saved?(lang?'Remove favorite':'Quitar de favoritos'):(lang?'Save favorite':'Añadir a favoritos'))+' · '+name;
        button.setAttribute('aria-label',button.title);
      }
      favoriteFilter.textContent='★ '+(lang?'Favorites':'Favoritos')+' ('+total+')';
    }
    updateStars();
    favoriteFilter.onclick=()=>{
      favoritesOnly=!favoritesOnly;
      favoriteFilter.setAttribute('aria-pressed',String(favoritesOnly));applyFilters();
    };
    document.addEventListener('os:saved',()=>{updateStars();applyFilters();});
    const applyFilters = () => {
      const term = search.value.trim().toLocaleLowerCase();
      const category = categorySelect.value;
      const technology = techSelect.value;
      const status = statusSelect.value;
      let visible = 0;
      cards.forEach(card => {
        const show = (!favoritesOnly || card.dataset.saved === 'true') && (!term || card.dataset.search.includes(term)) && (!category || card.dataset.category === category) && (!technology || card.dataset.technologies.split('|').includes(technology)) && (!status || card.dataset.status === status);
        card.hidden = !show;
        if (show) visible++;
      });
      count.textContent = `${visible} ${t.count}`;
      let empty = $('.project-empty-state', grid.parentNode);
      if (!visible) {
        if (!empty) { empty = document.createElement('p'); empty.className = 'project-empty-state'; empty.textContent = t.noResults; grid.insertAdjacentElement('afterend', empty); }
        empty.textContent=favoritesOnly?(lang?'No saved projects match. Turn off Favorites to see all.':'Sin favoritos que coincidan. Desactiva Favoritos para ver todos.'):t.noResults;
        empty.hidden = false;
      } else if (empty) empty.hidden = true;
    };
    search.addEventListener('input', applyFilters);
    categorySelect.addEventListener('change', applyFilters);
    techSelect.addEventListener('change', applyFilters);
    statusSelect.addEventListener('change', applyFilters);
    applyFilters();

    // One shared accessible project dossier; content is populated from the selected card.
    let modal = $('.project-detail-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'project-detail-modal';
      modal.hidden = true;
      modal.innerHTML = `<div class="project-detail-backdrop" data-detail-close></div><section class="project-detail-panel" role="dialog" aria-modal="true" aria-labelledby="project-detail-title"><button type="button" class="project-detail-close" data-detail-close aria-label="${t.close}">×</button><div class="project-detail-kicker">${isDecepticon ? 'DECEPTICONS // PROJECT FILE' : 'AUTOBOTS // PROJECT FILE'}</div><h2 id="project-detail-title"></h2><p class="project-detail-description"></p><div class="project-detail-stats"></div><h3>${t.technologies}</h3><div class="project-detail-tags"></div><div class="project-detail-actions"></div></section>`;
      document.body.appendChild(modal);
    }
    const closeModal = () => { modal.hidden = true; document.body.classList.remove('project-detail-open'); };
    modal.addEventListener('click', event => { if (event.target.closest('[data-detail-close]')) closeModal(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !modal.hidden) closeModal(); });
    grid.addEventListener('click', event => {
      const trigger = event.target.closest('.project-details-trigger');
      if (!trigger) return;
      const card = trigger.closest('.project-card');
      if (!card) return;
      const title = $('.project-title', card)?.textContent.trim() || 'Project';
      const description = $('.project-desc', card)?.textContent.trim() || '';
      const repo = readRepo(card);
      $('#project-detail-title', modal).textContent = title;
      $('.project-detail-description', modal).textContent = description;
      const tagWrap = $('.project-detail-tags', modal); tagWrap.replaceChildren();
      $$('.stack-tag', card).forEach(tag => { const chip = document.createElement('span'); chip.className = 'stack-tag'; chip.textContent = tag.textContent; tagWrap.appendChild(chip); });
      const statsWrap = $('.project-detail-stats', modal); statsWrap.replaceChildren();
      const statusLabel = $('.project-status', card)?.textContent.trim() || t.active;
      const statusEl = document.createElement('span'); statusEl.className = 'detail-status'; statusEl.textContent = statusLabel; statsWrap.appendChild(statusEl);
      if (card.dataset.version && card.dataset.version !== 'unreleased') {
        const versionEl = document.createElement('span');
        versionEl.className = 'detail-version';
        versionEl.textContent = `v${card.dataset.version}`;
        statsWrap.appendChild(versionEl);
      }
      if (card.dataset.repo) {
        const repoEl = document.createElement('span'); repoEl.textContent = `${t.github}: ${card.dataset.repo}`; statsWrap.appendChild(repoEl);
        if (card.dataset.githubStars !== undefined) { const stars = document.createElement('span'); stars.textContent = `★ ${card.dataset.githubStars} · ⑂ ${card.dataset.githubForks || 0}`; statsWrap.appendChild(stars); }
        if (card.dataset.githubLanguage) { const language = document.createElement('span'); language.textContent = `⌘ ${card.dataset.githubLanguage}`; statsWrap.appendChild(language); }
        if (card.dataset.githubUpdated) { const updated = document.createElement('span'); updated.textContent = `${t.updated}: ${new Date(card.dataset.githubUpdated).toLocaleDateString(lang ? 'en' : 'es')}`; statsWrap.appendChild(updated); }
      }
      const actions = $('.project-detail-actions', modal); actions.replaceChildren();
      if (repo) { const a = document.createElement('a'); a.href = repo.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.className = 'btn'; a.textContent = `↗ ${t.openRepo}`; actions.appendChild(a); }
      const existing = $$('a', $('.project-buttons', card) || card).filter(a => !a.href.includes('github.com/'));
      existing.forEach(source => { const a = document.createElement('a'); a.href = source.href; a.className = 'btn'; a.textContent = source.textContent.trim(); if (source.target === '_blank') { a.target = '_blank'; a.rel = 'noopener noreferrer'; } actions.appendChild(a); });
      const chatLink = document.createElement('a');
      const assistant = isDecepticon ? 'Megatron' : 'Optimus';
      chatLink.className = 'btn assistant-link';
      chatLink.textContent = (lang ? 'Ask ' : 'Preguntar a ') + assistant + ' ↗';
      chatLink.href = 'index-' + (lang ? 'en' : 'es') + '.html?project=' + encodeURIComponent(title) + '#comms';
      actions.appendChild(chatLink);
      modal.hidden = false; document.body.classList.add('project-detail-open'); $('.project-detail-close', modal).focus();
    });
  }

  /* -------------------- BOOT -------------------- */
  function init() {
    document.body.classList.add('enhanced');
    ensureScene();
    setupTransformerAtmosphere();
    setupV7CinematicHome();
    setupV7About();
    setupV10Experience();
    setupV7ProjectChrome();
    setupVideoCleanup();
    setupSectionMarkers();
    setupPageFooter();
    setupCardDepthDecor();
    buildMobileNav();
    setupPageTransitions();
    setupHomeExtras();
    setupScrollVideo();
    setupScroll();
    setupReveals();
    setupTilt();
    setupMicroFX();
    setupParticles();
    setupNavState();
    setupBackTop();
    setupProjectShowcase();
    setupLanguageMemory();

    document.addEventListener('click', onInteraction, { passive: true });
    document.addEventListener('keydown', onInteraction, { passive: true });
    document.addEventListener('touchstart', onInteraction, { passive: true });
    window.addEventListener('load', startMusic, { once: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();


/* CYBERTRON OS // boot sequence + local command terminal */
(() => {
  'use strict';
  const boot = document.getElementById('osBoot');
  if (boot && (location.hash||cyberPrefs.lite())) boot.remove();
  else if (boot) {
    const finish = () => { boot.classList.add('done'); window.setTimeout(() => boot.remove(), 750); };
    document.getElementById('skipBoot')?.addEventListener('click', finish);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
    else window.setTimeout(finish, 2450);
  }
  const form = document.getElementById('osTerminalForm');
  const input = document.getElementById('osCommand');
  const output = document.getElementById('osTerminalOutput');
  if (!form || !input || !output) return;
  const lang = document.documentElement.lang === 'es' ? 'es' : 'en';
  const routes = lang === 'es'
    ? {autobots:'autobots-es.html',decepticons:'decepticons-es.html',about:'about-es.html'}
    : {autobots:'autobots-en.html',decepticons:'decepticons-en.html',about:'about-en.html'};
  const es=lang==='es',t=(a,b)=>es?a:b;
  const commands=['help','projects','search','favorites','chat','optimus','megatron','autobots','decepticons','about','github','planet','analytics','faction','quality','status','hint','clear'];
  const recall=[], found=new Set();
  let cursor=0,draft='';
  const hints=[
    t('El combustible de Cybertron. E _ E _ G _ N','Cybertron’s fuel. E _ E _ G _ N'),
    t('El cubo. A L L _ P A R K','The cube. A L L _ P A R K'),
    t('El origen de la inteligencia. V E C T O R  S I G M A','The source of intelligence. V E C T O R  S I G M A')
  ];
  function line(text,cls='terminal-result'){
    const p=document.createElement('p');p.className=cls;p.textContent=text;output.append(p);
    if(output.childElementCount>100)output.firstElementChild.remove();
    output.scrollTop=output.scrollHeight;
  }
  function secret(code,index,label){
    found.add(index);
    line('◈ '+code.toUpperCase()+' · '+found.size+'/3 · '+label,'secret-result');
    if(found.size===3)line(t('Archivo completo. Código de acceso concedido · 03/03','Archive complete. Access granted · 03/03'),'secret-result');
  }
  input.addEventListener('keydown',e=>{
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){
      e.preventDefault();
      if(cursor===recall.length)draft=input.value;
      cursor=Math.max(0,Math.min(recall.length,cursor+(e.key==='ArrowUp'?-1:1)));
      input.value=recall[cursor]??draft;
    }else if(e.key==='Tab'&&!e.shiftKey&&input.value.trim()){
      const matches=commands.filter(c=>c.startsWith(input.value.trim().toLowerCase()));
      if(matches.length===1&&matches[0]!==input.value){e.preventDefault();input.value=matches[0];}
      else if(matches.length>1)line(matches.join('  '));
    }
  });
  function focusChat(name){
    if(name!=='chat')document.querySelector('[data-channel="'+name+'"]')?.click();
    document.getElementById('comms').scrollIntoView({block:'start'});
    document.getElementById('ask').focus({preventScroll:true});
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const raw=input.value.trim().slice(0,140);if(!raw)return;
    input.value='';recall.push(raw);if(recall.length>30)recall.shift();cursor=recall.length;draft='';
    line('root@cybertron:~$ '+raw,'terminal-command');
    const [cmd,...args]=raw.toLowerCase().split(/\s+/), arg=args.join(' ');
    const prefs=cyberPrefs;
    if(Object.hasOwn(routes,cmd)){location.href=routes[cmd];return;}
    switch(cmd){
      case 'clear':output.replaceChildren();break;
      case 'help':
        line(commands.join('  '));
        line(t('Ejemplos · search python · quality lite · ↑ ↓ historial · Tab completa','Examples · search python · quality lite · ↑ ↓ history · Tab completes'));
        break;
      case 'status':line([document.getElementById('mode').textContent,prefs.level(),prefs.projects.length+t(' proyectos',' projects'),'★ '+prefs.favorites().length].join(' · '));break;
      case 'projects':case 'search':{
        const results=prefs.projects.filter(p=>[p.name,p.side,p.description,...p.tags].join(' ').toLowerCase().includes(arg));
        if(!results.length)line(t('Sin resultados.','No matches.'));
        for(const p of results)line((prefs.has(p.name)?'★ ':'› ')+p.name+' · '+p.tags.slice(0,3).join(' / '));
        break;
      }
      case 'favorites':case 'favoritos':prefs.open();break;
      case 'optimus':case 'megatron':case 'chat':focusChat(cmd);break;
      case 'github':window.open('https://github.com/patpuralu','_blank','noopener,noreferrer');break;
      case 'planet':case 'explorer':document.getElementById('expand').click();break;
      case 'analytics':document.getElementById('analytics').scrollIntoView({block:'start'});break;
      case 'faction':
        if(['autobots','decepticons'].includes(arg))document.dispatchEvent(new CustomEvent('os:select-faction',{detail:arg}));
        line('faction [ autobots | decepticons ] · '+document.documentElement.dataset.faction);break;
      case 'quality':
        if(['auto','lite','full'].includes(arg))prefs.setQuality(arg);
        line('quality [ auto | lite | full ] · '+prefs.level());break;
      case 'hint':line(hints.find((_,i)=>!found.has(i))||t('Has descubierto todos los secretos.','All secrets found.'));break;
      case 'energon':
        document.body.classList.toggle('energized');
        secret(cmd,0,t('Iluminación de la consola alternada','Console lighting toggled'));break;
      case 'allspark':
        secret(cmd,1,t('Frecuencia del núcleo · 440 THz. Prueba «vector sigma».','Core frequency · 440 THz. Try “vector sigma”.'));break;
      case 'vector':case 'vector-sigma':
        if(cmd==='vector'&&arg!=='sigma'){line('vector …');break;}
        secret('vector sigma',2,t('Memoria de Cybertron · ','Cybertron memory · ')+prefs.projects.map(p=>p.name).reverse().join(' / '));break;
      default:line(t('Comando desconocido. Prueba help.','Unknown command. Try help.'));
    }
  });
})();


/* Public GitHub activity. A commit, a Pages run and a push are separate events. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const refresh = $('refreshGithub');
  if (!refresh && !$('analytics')) return;
  const es = document.documentElement.lang === 'es';
  const t = (a,b) => es ? a : b;
  const site = 'patpuralu.github.io';
  const owner = 'patpuralu';
  const base = 'https://api.github.com';
  const repo = '/repos/'+owner+'/'+site;
  const web = 'https://github.com/'+owner+'/';
  const excluded = new Set(['ibiceos','obsidian-xmind','hotel-azariel']);
  const date = new Intl.DateTimeFormat(es?'es-ES':'en-GB',{
    day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',
    hourCycle:'h23',timeZone:'Europe/Madrid'
  });
  const num = new Intl.NumberFormat(es?'es-ES':'en-GB');
  const idleLabel = refresh?.textContent;
  const valid = value => typeof value==='string' && Number.isFinite(Date.parse(value));
  const when = value => valid(value) ? date.format(new Date(value)) : '—';
  let lastCheck=0, nextCheck=0, rateLimit=0, loading=false, cache=null;

  async function get(path) {
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    try {
      const result=await fetch(base+path,{
        cache:'no-store',credentials:'omit',signal:controller.signal,
        headers:{Accept:'application/vnd.github+json'}
      });
      if(!result.ok){
        if(result.status===429 || (result.status===403 && result.headers.get('x-ratelimit-remaining')==='0')){
          const reset=Number(result.headers.get('x-ratelimit-reset'))*1000;
          const retry=Number(result.headers.get('retry-after'))*1000;
          rateLimit=Math.max(rateLimit,reset||0,Date.now()+(retry||60000));
        }
        throw Error('HTTP '+result.status);
      }
      return await result.json();
    } finally {clearTimeout(timeout);}
  }

  async function profile() {
    const data=await get('/users/'+owner+'/repos?type=owner&per_page=100&sort=pushed');
    if(!Array.isArray(data))throw Error('repos');
    return data.filter(r=>r && typeof r.name==='string' && !r.private && !r.fork && !excluded.has(r.name.toLowerCase()))
      .map(r=>({name:r.name,language:r.language||'',stars:Number(r.stargazers_count)||0,
        forks:Number(r.forks_count)||0,pushed:valid(r.pushed_at)?r.pushed_at:null}));
  }

  async function website() {
    const data=await get(repo+'/commits?sha=main&per_page=3');
    if(!Array.isArray(data))throw Error('commits');
    const commits=data.map(c=>({
      sha:c.sha,time:c.commit?.committer?.date||c.commit?.author?.date,
      title:String(c.commit?.message||'').split(/\r?\n/)[0].slice(0,100)
    }));
    if(!commits.length || commits.some(c=>!valid(c.time)||!/^[a-f0-9]{40}$/i.test(c.sha)))throw Error('commit');
    return commits;
  }

  async function pages(sha) {
    const data=await get(repo+'/actions/runs?head_sha='+sha+'&per_page=20');
    if(!Array.isArray(data.workflow_runs))throw Error('runs');
    // Match GitHub's built-in Pages job and the exact commit, never an unrelated passing check.
    const run=data.workflow_runs.filter(r=>r.head_sha===sha &&
      (r.name==='pages build and deployment'||r.path==='dynamic/pages/pages-build-deployment'))
      .sort((a,b)=>b.id-a.id)[0];
    if(!run)return {status:'unknown'};
    const status=run.status!=='completed'?'pending':run.conclusion==='success'?'published':
      ['failure','timed_out','action_required'].includes(run.conclusion)?'failed':'unknown';
    return {status,id:Number.isSafeInteger(run.id)?run.id:null};
  }

  function link(el,text,url){
    el.textContent=text;
    if(url)el.href=url;else el.removeAttribute('href');
  }
  function show(snapshot,stale=false) {
    const {repos,commits,run,checked}=snapshot;
    const latest=commits?.[0];
    const sitePush=repos?.find(r=>r.name.toLowerCase()===site)?.pushed;
    const other=repos?.filter(r=>r.pushed && r.name.toLowerCase()!==site)
      .sort((a,b)=>Date.parse(b.pushed)-Date.parse(a.pushed))[0];
    $('ghRepos').textContent=repos?num.format(repos.length):'—';
    $('ghStars').textContent=repos?num.format(repos.reduce((n,r)=>n+r.stars,0)):'—';
    $('ghForks').textContent=repos?num.format(repos.reduce((n,r)=>n+r.forks,0)):'—';
    $('ghLanguages').textContent=repos?num.format(new Set(repos.map(r=>r.language).filter(Boolean)).size):'—';
    document.dispatchEvent(new CustomEvent('os:repos',{detail:repos||[]}));
    $('ghWebLabel').textContent=latest?t('Último commit de la web','Latest website commit'):
      sitePush?t('Último push de la web','Latest website push'):t('Actividad de la web','Website activity');
    $('ghUpdated').textContent=when(latest?.time||sitePush);
    link($('ghRevision'),latest?'main · '+latest.sha.slice(0,7)+' ↗':'GitHub ↗',
      web+site+(latest?'/commit/'+latest.sha:'/commits/main/'));
    const status=run?.status||'unknown';
    const statuses={
      published:t('Publicado','Published'),pending:t('En proceso','In progress'),
      failed:t('Error al publicar','Deployment failed'),unknown:t('Sin confirmar','Unconfirmed')
    };
    $('ghPages').dataset.state=status;
    link($('ghPages'),statuses[status]+' ↗',web+site+'/actions'+(run?.id?'/runs/'+run.id:''));
    link($('ghOther'),other?other.name+' ↗':'—',other?web+encodeURIComponent(other.name):null);
    $('ghOtherDate').textContent=other?when(other.pushed):'';
    const list=$('ghHistoryList');
    list.replaceChildren();
    $('ghHistory').hidden=!commits?.length;
    for(const c of commits||[]){
      const row=document.createElement('li'), a=document.createElement('a');
      const code=document.createElement('code'), label=document.createElement('span'), stamp=document.createElement('time');
      code.textContent=c.sha.slice(0,7);
      label.textContent=c.title||t('Ver cambio','View change');
      stamp.dateTime=c.time;stamp.textContent=when(c.time);
      a.href=web+site+'/commit/'+c.sha;
      a.target='_blank';a.rel='noopener noreferrer';
      a.append(code,label,stamp);row.append(a);list.append(row);
    }
    const limited=rateLimit>Date.now();
    const partial=!repos||!latest||!run;
    const state=stale?'old':!repos&&!latest?'offline':partial?'partial':'ok';
    $('githubState').dataset.state=state;
    $('githubState').textContent={
      old:t('DATOS GUARDADOS','CACHED DATA'),offline:t('SIN DATOS','NO DATA'),
      partial:t('DATOS PARCIALES','PARTIAL DATA'),ok:t('CONSULTADO','CHECKED')
    }[state];
    const warning=limited?t('Límite de GitHub. Reintento a partir de ','GitHub limit. Retry after ')+when(rateLimit)+'. ':
      stale?t('No se pudo actualizar. ','Could not refresh. '):
      partial?t('Faltan datos de GitHub. ','Some GitHub data is missing. '):'';
    $('githubNote').textContent=warning+t('Consulta del panel · ','Panel checked · ')+when(checked)+' · Madrid';
  }

  async function load(force=false){
    if(loading || (!force && (document.hidden||Date.now()<nextCheck)))return;
    if(Date.now()<rateLimit){
      $('githubNote').textContent=t('Límite de GitHub. Vuelve a probar a partir de ','GitHub limit. Retry after ')+when(rateLimit)+' · Madrid';
      return;
    }
    loading=true;
    refresh.disabled=true;
    refresh.textContent=t('Consultando GitHub…','Checking GitHub…');
    $('githubState').textContent=t('CONSULTANDO…','CHECKING…');
    $('githubState').dataset.state='busy';
    try {
      const [repos,activity]=await Promise.all([
        profile().catch(()=>null),
        website().then(async commits=>({commits,run:await pages(commits[0].sha).catch(()=>null)})).catch(()=>null)
      ]);
      lastCheck=Date.now();
      const retry=activity?.run && ['pending','unknown'].includes(activity.run.status);
      nextCheck=lastCheck+(retry?180000:600000);
      const snapshot={repos,commits:activity?.commits,run:activity?.run,checked:new Date(lastCheck).toISOString()};
      if(!repos&&!activity&&cache)show(cache,true);
      else {
        if(repos||activity)cache=snapshot;
        show(snapshot);
      }
    } finally {
      refresh.textContent=idleLabel;refresh.disabled=false;loading=false;
    }
  }
  if(!refresh){
    const publish=()=>profile().then(detail=>document.dispatchEvent(new CustomEvent('os:repos',{detail})))
      .catch(()=>document.dispatchEvent(new CustomEvent('os:repos',{detail:[]})));
    document.addEventListener('os:reload-profile',publish);
    publish();
    return;
  }
  document.addEventListener('os:reload-profile',()=>load(true));
  refresh.addEventListener('click',()=>load(true));
  document.addEventListener('visibilitychange',()=>load());
  window.addEventListener('pageshow',e=>{if(e.persisted)load();});
  window.addEventListener('online',()=>{if(!document.hidden)load(true);});
  setInterval(()=>load(),60000);
  load();
})();
