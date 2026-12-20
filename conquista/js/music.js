// Reproductor voluntario de archivos propios. El audio se queda en el dispositivo.

function musicControl(t) {
  const music = document.getElementById('music');
  const file = document.getElementById('musicFile');
  const toggle = document.getElementById('musicToggle');
  const slider = document.getElementById('musicMix');
  let url = null;

  function labels() {
    toggle.textContent = music.paused ? t('Reproducir', 'Play') : t('Pausar', 'Pause');
    music.volume = Number(slider.value) / 100;
    document.getElementById('musicValue').textContent = slider.value + '%';
    music.muted = !SFX.enabled();
  }

  function play() {
    music.play().catch(error => {
      console.warn('Local audio:', error.message);
      toggle.textContent = t('No se pudo reproducir', 'Playback failed');
    });
  }
  slider.oninput = labels;
  file.onchange = () => {
    if (!file.files[0]) return;
    if (url) URL.revokeObjectURL(url);
    music.src = url = URL.createObjectURL(file.files[0]);
    toggle.disabled = false;
    labels();
    play();
  };
  music.onplay = music.onpause = labels;
  toggle.onclick = () => music.paused ? play() : music.pause();
  labels();
  return labels;
}
