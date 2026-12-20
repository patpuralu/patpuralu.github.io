// Cada guerra carga solo los planos que llega a ver. Los vídeos contienen la
// geometría fija, sin texto ni pista de sonido. El motor conserva el reloj,
// las bajas, las voces, los efectos y las lanzaderas de la partida.
const Reels = (() => {
  function clips(kind, side, plan, lite = false) {
    if (kind === 'duel') return [[0, lite ? 'duel-lite' : 'duel']];
    if (!['repair', 'capital', 'evacuation'].includes(kind)) return [];
    return [[0, (kind === 'evacuation' ? 'port' : kind) + '-' + side]];
  }

  function open(video, kind, side, plan, duration, speed, lite = false) {
    const queue = clips(kind, side, plan, lite);
    let active = -1;
    let offset = 0;
    let current = 0;
    let stalledAt = 0;
    let previous = 0;
    let paused = false;
    let failed = !queue.length;
    let closed = false;

    function detach() {
      video.pause();
      video.hidden = true;
      video.removeAttribute('src');
      video.load();
    }

    function start(now) {
      const index = ++active;
      const [at, file] = queue[index];
      offset = current = at;
      stalledAt = now;
      video.muted = true;
      video.hidden = false;
      const hosted = typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
      const revision = kind === 'repair' ? '1-refit' : '1-orbit';
      video.src = 'film/' + file + '.webm' + (hosted ? '?v=' + revision : '');
      video.defaultPlaybackRate = speed;
      video.playbackRate = speed;
      const playback = video.play();
      playback?.catch(() => {
        if (!closed && active === index) failed = true;
      });
    }

    // Si hay bloqueo de reproducción, error de descarga o falta de códec,
    // continúa con la cámara 3D desde el último instante mostrado.
    function sample(now) {
      if (paused) return {time:current, native:!failed};
      const delta = previous ? Math.max(0, now - previous) : 0;
      previous = now;
      if (active < 0 && !failed) {
        if (video.canPlayType('video/webm; codecs="vp9"')) start(now);
        else failed = true;
      }
      if (!failed) {
        const at = offset + video.currentTime;
        if (video.ended) current = duration;
        else if (video.readyState >= 2 && at > current) {
          current = at;
          stalledAt = now;
        }
        // El primer fotograma puede tardar algo más en llegar por GitHub Pages.
        const initialBuffer = current === 0 && video.networkState === 2;
        failed = !!video.error || now-stalledAt > (initialBuffer ? 1500 : 720);
      }
      if (failed) {
        if (!video.hidden) detach();
        current += delta*speed/1000;
      }
      return {time:current, native:!failed};
    }

    function visibility() {
      if (closed) return;
      paused = document.hidden;
      if (!paused) previous = stalledAt = performance.now();
      if (failed || active < 0) return;
      if (document.hidden) {
        video.pause();
      } else {
        video.play()?.catch(() => { if (!closed) failed = true; });
      }
    }

    function close() {
      closed = true;
      if (!video.hidden) detach();
    }
    return {sample, close, visibility};
  }

  return {open, clips};
})();
