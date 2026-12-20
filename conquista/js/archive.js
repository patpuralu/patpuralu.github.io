// Una clave por guerra. El guardado de V10 sigue intacto y se importa una sola vez.
const WarArchive = (() => {
  const prefix='patpuralu.conquista.11.';
  const legacy='patpuralu.conquista.10';
  function valid(entry) {
    const s=entry?.state;
    return War.valid(War.upgrade(s),true) && typeof entry.enemy==='boolean' &&
      Number.isInteger(entry.selected) && entry.selected>=0 && entry.selected<s.owner.length;
  }

  function open(store) {
    const wars=new Map();
    const list=()=>Array.from(wars.values()).sort((a,b)=>b.updated-a.updated);
    function save(entry) {
      const current={...entry,updated:Date.now()};
      wars.set(entry.id,current);
      if (!store) return false;
      try {
        store.setItem(prefix+entry.id,JSON.stringify(current));
        return true;
      } catch {
        // Si el navegador no tiene más espacio, se conserva la sesión en memoria.
        return false;
      }
    }

    function parse(key) {
      try {
        const entry=JSON.parse(store.getItem(key));
        return valid(entry)?entry:null;
      } catch { return null; }
    }

    if (store) {
      for(let j=0;j<store.length;j++) {
        const key=store.key(j);
        if (!key?.startsWith(prefix)) continue;
        const entry=parse(key);
        if (!entry || prefix+entry.id!==key || !Number.isFinite(entry.updated)) continue;
        wars.set(entry.id,entry);
      }
      if (!wars.has('v10') && !store.getItem(prefix+'imported')) {
        const before=parse(legacy);
        if (before) {
          const s=before.state;
          if (!s.history) {
            s.history=[];
            Chronicle.add(s,'legacy',s.side);
          }
          if (save({...before,id:'v10'})) {
            try { store.setItem(prefix+'imported','1'); } catch {}
          }
        }
      }
    }

    function remove(id) {
      if (store) {
        try {
          if (id==='v10') store.setItem(prefix+'imported','1');
          store.removeItem(prefix+id);
        } catch { return false; }
      }
      return wars.delete(id);
    }
    function id() {
      return Date.now().toString(36)+'-'+Fronts.seed().toString(36);
    }
    return {list,id,save,remove,latest:()=>list().find(e=>e.state.over===null) || null};
  }
  return {open,valid};
})();
