// Cola vacía por diseño. Una orden repetida nunca deja una frase pendiente.
function createRadio(clips, onAir, clock = () => performance.now()) {
  const announced = new Map();
  const cooldown = 10000;
  let active = null;
  let volume = .92;
  let serial = 0;

  function stop() {
    serial++;
    if (active) {
      active.onended = active.onerror = null;
      active.pause();
    }
    active = null;
    onAir(false);
  }

  function transmit(side, round, preview = false, priority = false) {
    const clip = clips[side];
    const previous = announced.get(side);
    const now = clock();

    if (!clip || !volume) return false;
    if (!preview && previous && (previous.round === round || now-previous.time < cooldown)) return false;
    if (active && (preview || (priority && clip!==active))) stop();
    if (active) return false;

    // Reservar el turno antes de iniciar la promesa de reproducción.
    const token = ++serial;
    if (!preview) announced.set(side, { round, time: now });
    active = clip;
    clip.volume = volume;
    onAir(true, side, preview);

    function finish(failed) {
      if (token !== serial) return;
      clip.onended = clip.onerror = null;
      if (failed && !preview) announced.delete(side);
      serial++;
      active = null;
      onAir(false, side, preview, failed);
    }

    let attempt = 0;
    function play() {
      const current = ++attempt;
      const fail = () => {
        if (token !== serial || attempt !== current) return;
        const backup = clip.dataset?.backup;
        if (backup && !clip.src.endsWith(backup) && current===1) {
          clip.src = backup;
          play();
        } else finish(true);
      };
      clip.onended = () => finish(false);
      clip.onerror = fail;
      try {
        clip.currentTime = 0;
        clip.play()?.catch(fail);
      } catch {
        fail();
      }
    }
    play();
    return true;
  }

  function setVolume(value) {
    volume = Math.max(0, Math.min(1, value));
    if (!volume) stop();
    else if (active) active.volume = volume;
  }

  function reset() {
    stop();
    announced.clear();
  }

  return { transmit, setVolume, reset, stop };
}

if (typeof module !== 'undefined') module.exports = createRadio;
