// Materiales reconstruidos a partir de usemtl, sin solicitudes de red.
const ShipModels = (() => {
  const names = ['', 'Ark', 'Nemesis'];
  const meshes = [null];
  let pending;

  async function decode(key) {
    const image = new Image();
    image.src = 'data:image/jpeg;base64,' + window.shipAssets[key];
    await image.decode();
    return image;
  }

  function filenames(name) {
    const stem = name.split('_Color')[0] + '_';
    const files = Object.keys(window.shipAssets).filter(f => f.startsWith(stem));
    const find = tag => {
      const key = files.find(f => f.includes(tag));
      if (!key) throw Error('Missing texture ' + name + tag);
      return key;
    };
    return [find('_Color'), find('_E_'), find('_Norm_copia.jpg')];
  }

  function texture(image, size) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.drawImage(image, 0, 0, size, size);
    return ctx.getImageData(0, 0, size, size).data;
  }

  async function loadAll() {
    for (const side of [1, 2]) {
      const text = atob(window.shipAssets[names[side] + '.obj']);
      meshes[side] = OBJ.parse(text, side);
      for (const group of meshes[side]) {
        group.images = await Promise.all(filenames(group.name).map(decode));
        group.engine = group.name.includes('Engine');
      }
    }
    window.shipAssets = null;
    return meshes;
  }

  function softwareTextures(limit = 512) {
    for (const groups of meshes.slice(1)) for (const mesh of groups) {
      if (mesh.maps) continue;
      mesh.mapSize = Math.min(limit, Math.max(512,mesh.images[0].naturalWidth));
      mesh.maps = mesh.images.map(image => texture(image, mesh.mapSize));
      mesh.projected = new Float32Array(mesh.data.length / 9 * 6);
    }
  }
  return {
    meshes,
    softwareTextures,
    load: () => pending || (pending = loadAll())
  };
})();
