// La esfera ligera emplea la textura del planeta y no utiliza el GLB de alta
// resolución. Solicitar el GLB solo cuando el contexto definitivo admite WebGL 2.
const Graphics = (() => {
  const key = 'patpuralu.conquista.graphics';
  const levels = {
    lite:     {limit:640, motion:328, idle:96, action:49, ratio:1},
    balanced: {limit:1120, motion:416, idle:65, action:32, ratio:1.13},
    high:     {limit:1680, motion:512, idle:50, action:22, ratio:1.65}
  };
  let mode = navigator.connection?.saveData ? 'lite' :
    (window.innerWidth<900 || navigator.hardwareConcurrency<=4) ? 'balanced' : 'high';
  try {
    const saved = localStorage.getItem(key);
    if (Object.prototype.hasOwnProperty.call(levels,saved)) mode = saved;
  } catch { /* Almacenamiento privado */ }

  function select(value) {
    if (!Object.prototype.hasOwnProperty.call(levels,value)) return;
    mode = value;
    try { localStorage.setItem(key,value); } catch { /* Solo esta sesión */ }
  }

  return {select,get mode(){return mode;},get preset(){return levels[mode];}};
})();

async function loadGlobe() {
  const view = document.getElementById('planet');
  if (!window.WebGL2RenderingContext || !window.createImageBitmap) return false;
  try {
    const gl = view.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power'
    });
    if (!gl || gl.isContextLost()) return false;
    return await new Promise(resolve => {
      const asset = document.createElement('script');
      asset.src = 'assets/cybertron.js';
      asset.async = true;
      let waiting = true;
      const timer = setTimeout(() => {
        waiting = false;
        resolve(false);
      }, 20000);
      asset.onload = asset.onerror = () => {
        clearTimeout(timer);
        asset.remove();
        if (!waiting) window.cybertronModel = null;
        resolve(!!window.cybertronModel);
      };
      document.head.append(asset);
    });
  } catch {
    return false;
  }
}

// En Ligero evitamos pedir el modelo de casi 15 MB, incluso cuando hay GPU.
let globeSource = Graphics.mode === 'lite' ? null : loadGlobe();
