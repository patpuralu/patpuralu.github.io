// Efectos locales. La voz se reproduce directamente desde el MP3 para admitir file://.
const SFX = (() => {
  const byId = id => document.getElementById(id);
  const key = 'patpuralu.conquista.fx';
  const bounded = value => Math.max(0, Math.min(1, value));
  let enabled = true;
  let level = .78;
  let voice = .92;
  let ctx, noise, clean, echo, master, variable;
  let onAir = false;
  const sampler = createSampler();
  try {
    enabled = localStorage.getItem(key) !== 'off';
    const prefs = JSON.parse(localStorage.getItem(key + '.mix'));
    if (Number.isFinite(prefs?.voice)) voice = bounded(prefs.voice);
    if (Number.isFinite(prefs?.level)) level = bounded(prefs.level);
  } catch (error) {
    console.info('Audio preferences unavailable', error.message);
  }

  function gain(node, value, seconds) {
    if (!node) return;
    node.gain.setTargetAtTime(value, ctx.currentTime, seconds);
  }

  function mix() {
    gain(master, enabled ? level : 0, .018);
    gain(variable, onAir ? .145 : .78, onAir ? .017 : .23);
  }
  const radio = createRadio({
    get 1() { return byId(document.documentElement.lang === 'en' ? 'voiceAutEn' : 'voiceAut'); },
    get 2() { return byId(document.documentElement.lang === 'en' ? 'voiceDecEn' : 'voiceDec'); }
  }, (talking, side, preview, failed) => {
    const es = document.documentElement.lang === 'es';
    const status = byId('voiceStatus');
    if (preview || failed) {
      status.textContent = failed ? (es ? 'No se pudo reproducir la voz.' : 'Voice playback failed.') :
        talking ? (es ? 'Reproduciendo · ' : 'Playing · ') + (side===1 ? 'Autobots' : 'Decepticons') :
        (es ? 'Prueba finalizada' : 'Test complete');
    } else status.textContent = '';
    onAir = talking;
    const indicator = byId('onAir');
    indicator.hidden = !talking;
    indicator.dataset.t = side || 0;
    indicator.textContent = side === 1 ? '◖ RADIO  /  AUTOBOTS' : '◖ RADIO  /  DECEPTICONS';
    mix();
  });

  function prepareVoices() {
    // Solo se precarga el idioma que el usuario va a escuchar.
    const english = document.documentElement.lang === 'en';
    for (const id of ['voiceAut','voiceDec','voiceAutEn','voiceDecEn']) {
      const clip = byId(id);
      clip.preload = enabled && voice && id.endsWith('En')===english ? 'auto' : 'none';
    }
  }

  for (const [id,p] of [['sampleAut',1],['sampleDec',2]]) {
    byId(id).onclick = () => {
      const es = document.documentElement.lang === 'es';
      if (!enabled || !voice) {
        byId('voiceStatus').textContent = es ? 'Activa el sonido y sube las voces.' : 'Unmute and raise voice volume.';
        return;
      }
      radio.transmit(p,0,true);
    };
  }
  byId('mixPanel').addEventListener('close', () => {
    if (byId('mixPanel').open) return;
    if (byId('voiceStatus').textContent) radio.stop();
    byId('voiceStatus').textContent='';
  });

  function configure() {
    byId('voiceMix').value = Math.round(100 * voice);
    byId('fxMix').value = Math.round(100 * level);
    byId('voiceValue').textContent = byId('voiceMix').value + '%';
    byId('fxValue').textContent = byId('fxMix').value + '%';
    radio.setVolume(voice);
    mix();
    try {
      localStorage.setItem(key, enabled ? 'on' : 'off');
      localStorage.setItem(key + '.mix', JSON.stringify({
        level,
        voice
      }));
    } catch (error) {
      console.info('Audio preferences unavailable', error.message);
    }
  }
  byId('voiceMix').oninput = e => {
    voice = Number(e.target.value) / 100;
    configure();
  };
  byId('fxMix').oninput = e => {
    level = Number(e.target.value) / 100;
    configure();
  };
  byId('fxMix').onchange = () => play('pick');
  configure();

  // Respuesta impulsional corta. Los dos canales tienen reflexiones distintas.
  function chamber(c) {
    const size = Math.floor(c.sampleRate * 1.16);
    const room = c.createBuffer(2, size, c.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = room.getChannelData(channel);
      for (let i = 0; i < size; i++) {
        const sec = i / c.sampleRate;
        if (sec > .018) data[i] = (Math.random() * 2 - 1) * Math.exp(-6.3 * sec);
      }
      for (const t of [.027, .046, .078, .123]) {
        data[Math.floor((t + channel * .004) * c.sampleRate)] = 6 * Math.exp(-9 * t);
      }
    }
    const reverb = c.createConvolver();
    reverb.buffer = room;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3700;
    reverb.connect(filter);
    filter.connect(variable);
    return reverb;
  }

  function unlock() {
    if (!enabled) return;
    try {
      if (!ctx) {
        const AudioEngine = window.AudioContext || window.webkitAudioContext;
        if (!AudioEngine) return;
        ctx = new AudioEngine();
        clean = ctx.createGain();
        variable = ctx.createGain();
        master = ctx.createGain();
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.ratio.value = 7;
        limiter.attack.value = .003;
        limiter.release.value = .23;
        clean.connect(variable);
        variable.connect(limiter);
        limiter.connect(master);
        master.connect(ctx.destination);
        echo = chamber(ctx);
        sampler.prepare(ctx,clean);
        noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        mix();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(error => console.warn('Audio suspended', error.message));
    } catch (error) {
      console.warn('Audio engine unavailable', error.message);
      ctx = null;
    }
  }

  // La película tiene una salida propia. Omitirla desvanece también las
  // colas de los cañones sin cortar la voz o los controles de la partida.
  let film = null;
  function filmBus() {
    if (!ctx || !clean) return () => {};
    const dry = ctx.createGain(), wet = ctx.createGain();
    dry.connect(clean);
    wet.connect(echo);
    film = {dry, wet};
    sampler.route(dry);
    return () => {
      film = null;
      sampler.route(clean);
      gain(dry, 0, .012);
      gain(wet, 0, .012);
      setTimeout(() => {
        dry.disconnect();
        wet.disconnect();
      }, 120);
    };
  }

  function play(kind, pan = 0, target = pan, speed = 1, faction = 1) {
    if (!enabled || !ctx || !noise || document.hidden || !level) return;
    if (kind === 'tracer' && (film || onAir)) return;
    const c = ctx;
    const origin = c.currentTime;
    const source = c.createGain();

    // Perspectiva acústica según el recorrido en pantalla.
    const distance = Math.min(1, Math.abs(pan - target) * .5);
    source.gain.value = 1 - .22 * distance;
    const wet = c.createGain();
    const stereo = c.createStereoPanner?.();
    const output = stereo || source;
    if (stereo) {
      source.connect(stereo);
      stereo.pan.setValueAtTime(Math.max(-.9, Math.min(.9, pan)), origin);
      stereo.pan.linearRampToValueAtTime(Math.max(-.9, Math.min(.9, target)), origin + .66 / speed);
    }
    output.connect(film?.dry || clean);
    output.connect(wet);
    wet.connect(film?.wet || echo);
    wet.gain.value = kind === 'impact' ? .43 : kind === 'pick' ? .04 : .23;
    wet.gain.value += distance * .12;
    if (kind === 'tracer') wet.gain.value = 0;
    const detune = (.95 + Math.random() * .1) * (faction === 2 ? .77 : 1);

    function envelope(input, at, duration, amount, attack) {
      const amp = c.createGain();
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(amount, at + attack / speed);
      amp.gain.exponentialRampToValueAtTime(.0001, at + duration / speed);
      input.connect(amp);
      amp.connect(source);
    }

    function burst(start, duration, from, to, amount, attack = .006, filter = 'lowpass', q = .85) {
      const at = origin + start / speed;
      const src = c.createBufferSource();
      const f = c.createBiquadFilter();
      src.buffer = noise;
      f.type = filter;
      f.Q.value = q;
      f.frequency.setValueAtTime(from * detune, at);
      f.frequency.exponentialRampToValueAtTime(to * detune, at + duration / speed);
      src.connect(f);
      envelope(f, at, duration, amount, attack);
      src.start(at, Math.random() * .4);
      src.stop(at + duration / speed);
    }

    // Barridos cortos de retroceso, descarga y presión.
    function pressure(start, from, to, duration, power, type = 'sine') {
      const at = origin + start / speed;
      const src = c.createOscillator();
      src.type = type;
      src.frequency.setValueAtTime(from * detune, at);
      src.frequency.exponentialRampToValueAtTime(to * detune, at + duration * .63 / speed);
      envelope(src, at, duration, power, .005);
      src.start(at);
      src.stop(at + duration / speed);
    }

    function cannon(time, strength) {
      burst(time, .115, 6900, 900, strength * .44, .003, 'highpass');
      burst(time, .47, 5100, 220, strength * .88, .011, 'bandpass', 5);
      pressure(time, 1420, 50, .26, strength * .22, 'triangle');
      pressure(time + .01, 164, 34, .33, strength * .4);
      burst(time + .075, .19, 3300, 670, .16, .008, 'bandpass', 6);
    }
    switch (kind) {
      case 'tracer':
        burst(0, .076, 5400, 820, .078, .003, 'bandpass', 3);
        pressure(0, 1420, 121, .095, .031, 'triangle');
        break;
      case 'occupy':
        burst(0, .86, 360, 1850, .36, .34, 'bandpass', 3);
        burst(.44, .54, 1900, 4200, .22, .21, 'bandpass', 4);
        break;
      case 'secure':
        burst(0, .62, 5300, 790, .33, .09, 'bandpass', 3);
        burst(.13, .52, 420, 1200, .21, .22);
        break;
      case 'orbit':
        burst(0, 1.68, 95, 2200, .72, .59);
        burst(.33, 1.52, 1100, 70, .83, .4);
        pressure(.4, 225, 49, .85, .27);
        break;
      case 'intercept':
      case 'duel': {
        const duration = kind === 'duel' ? 2.24 : 1.59;
        for (const [j, at] of [.14, .27, .39, .55, .69].entries()) {
          cannon((at + .028*faction)*duration, j === 3 ? .78 : .4);
        }
        burst(.12, .48, 350, 3600, .25, .24, 'bandpass', 3);
        pressure(.5*duration, 202, 44, .47, .24);
        break;
      }
      case 'alarm':
        burst(0, .68, 1410, 400, .68, .12, 'bandpass', 8);
        burst(.29, .83, 2200, 290, .48, .21, 'bandpass', 6);
        break;
      case 'collapse':
        pressure(0, 94, 23, 1.92, .74);
        burst(0, 2.1, 1300, 85, 1.02);
        for (let i = 0; i < 12; i++) burst(i * .096, .65, 650 + i * 315, 90, .33, .09, 'bandpass', 2);
        break;
      case 'repair':
        for (let i = 0; i < 4; i++) burst(.17 * i, .35, 300 + i * 500, 4800, .24, .1, 'bandpass');
        break;
      case 'deploy':
        burst(0, .21, 3100, 265, .46);
        pressure(.1, 162, 25, .26, .27);
        burst(.23, .94, 440, 2800, .45, .36, 'bandpass');
        break;
      case 'cover':
      case 'shieldCast':
        burst(0, .86, 250, 4600, .53, .42, 'bandpass', 4);
        pressure(.25, 111, 290, .46, .085);
        break;
      case 'precision':
        cannon(.06, .8);
        break;
      case 'heavy':
        cannon(.2, 1.35);
        pressure(.25, 125, 34, .8, .42);
        break;
      case 'salvo':
        for (let k = 0; k < 4; k++) cannon(k * .14, .55);
        break;
      case 'pick':
        burst(0, .053, 5900, 1350, .17, .002, 'bandpass');
        burst(.023, .087, 1540, 310, .26);
        break;
      case 'scan':
        burst(0, .48, 6200, 420, .3, .035, 'bandpass', 7);
        burst(.04, .42, 250, 3600, .25, .19, 'bandpass');
        break;
      case 'open':
      case 'move':
      case 'retreat':
        burst(0, .87, 320, 4200, .37, .31, 'bandpass');
        burst(.11, .83, 960, 72, .9, .18);
        pressure(.19, kind === 'retreat' ? 450 : 235, 47, .61, .14);
        burst(.4, .45, 4900, 220, .24, .035, 'bandpass', 3);
        break;
      case 'boost':
        burst(0, .7, 250, 6500, .32, .36, 'bandpass');
        burst(.28, .4, 4200, 125, .41);
        break;
      case 'latch':
        burst(0, .13, 4200, 310, .7, .004, 'bandpass', 2);
        pressure(.02, 124, 31, .29, .3);
        burst(.16, .55, 1900, 350, .29, .025, 'highpass');
        break;
      case 'engines':
        burst(0, 2.45, 80, 1040, 1.05, 1.48, 'bandpass', 1.4);
        burst(.15, 2.1, 150, 2600, .37, 1.64);
        pressure(.42, 37, 98, 1.8, .26);
        break;
      case 'flyby':
        burst(0, 1.38, 4300, 165, .62, .18, 'bandpass', 2);
        pressure(.11, 268, 52, .94, .19);
        break;
      case 'exitBurn':
        burst(0, 1.44, 90, 4600, .85, .45, 'bandpass', 1.5);
        pressure(.19, 61, 249, .59, .25);
        burst(.66, 1.18, 5800, 140, .71);
        break;
      case 'escape':
        burst(0, .56, 410, 5800, .57, .29, 'bandpass', 3);
        pressure(.32, 169, 39, .58, .6);
        burst(1.46, .71, 5600, 111, .84);
        pressure(1.67, 144, 43, .56, .39);
        break;
      case 'warp':
        burst(0, .54, 280, 6900, .48, .24, 'bandpass', 2);
        pressure(.19, 255, 31, .46, .38);
        burst(.29, .72, 4600, 146, .47);
        break;
      case 'charge':
        burst(0, .94, 135, 3400, .44, .68, 'bandpass', 3);
        pressure(.04, 49, 201, .86, .175);
        break;
      case 'battery':
        cannon(.012, 1.05);
        cannon(.125, .54);
        burst(.16, .6, 4800, 97, .5);
        pressure(.02, 113, 24, .69, .65);
        break;
      case 'fracture':
        for (let i=0; i<10; i++) {
          const start = i*.047 + Math.random()*.04;
          burst(start, .31, 1200 + i*590, 183, .28, .008, 'bandpass', 4);
        }
        pressure(.01, 131, 32, .62, .39);
        break;
      case 'detonation':
        pressure(0, 147, 29, 1.78, .82);
        burst(0, .38, 7300, 350, 1.1);
        burst(.07, 2.3, 780, 57, 1.37);
        pressure(.24, 84, 25, 1.23, .62);
        for (let i=0; i<14; i++) {
          burst(.16 + Math.random() * 1.3, .46, 2900 + i*330, 211, .2, .006, 'bandpass', 4);
        }
        break;
      case 'shot':
      case 'combo':
        cannon(.03, .86);
        cannon(.186, .62);
        cannon(.325, .57);
        break;
      case 'siege':
        burst(0, .54, 280, 3200, .62, .28, 'bandpass');
        cannon(.32, 1.33);
        break;
      case 'impact':
      case 'hit':
        {
          const heavy = kind === 'impact';
          pressure(0, 151, 30, heavy ? 1.58 : .72, heavy ? .78 : .5);
          burst(0, .32, 6400, 280, .67);
          burst(.014, heavy ? 2.4 : 1.19, 715, 65, 1.48);
          burst(.07, .71, 1560, 178, .48, .04, 'bandpass');
          if (heavy) {
            pressure(.19, 78, 28, .93, .38);
            burst(.23, 1.62, 740, 78, .87);
          }
          for (let j = 0; j < (heavy ? 15 : 6); j++) {
            const time = .062 + Math.random() * (heavy ? 1.16 : .58);
            burst(time, .09 + Math.random() * .31, 1900 + Math.random() * 5100, 610, .24, .002, 'bandpass', 5);
          }
          break;
        }
      case 'shield':
        burst(0, .23, 3100, 900, .32);
        burst(.032, .51, 890, 120, .82);
        pressure(.04, 147, 48, .32, .2);
        break;
    }
  }

  function toggle() {
    enabled = !enabled;
    byId('music').muted = !enabled;
    if (enabled) unlock();
    else radio.stop();
    configure();
    play('pick');
  }
  return {
    unlock,
    filmBus,
    toggle,
    play,
    radio: (side, round, priority=false) => enabled && !document.hidden && radio.transmit(side, round, false, priority),
    sample(kind,p,delay,speed,pan=0) {
      if (!enabled || !ctx || !level || document.hidden) return false;
      return sampler.trigger(kind,p,delay,speed,pan);
    },
    silenceVoice: radio.stop,
    prepareVoices,
    stopVoice: radio.reset,
    enabled: () => enabled
  };
})();
