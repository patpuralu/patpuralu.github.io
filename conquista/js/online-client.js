// Transporte común a ES y EN. Nunca se reenvía automáticamente una escritura.
(() => {
  'use strict';
  const base = 'https://cybertron-conquest-api.patpuralu.workers.dev/api/';
  const key = 'cybertron.conquest.session.v2';
  const previous = 'cybertron.conquest.session.v1';

  function restore() {
    try {
      const item = JSON.parse(localStorage.getItem(key) || localStorage.getItem(previous) || 'null');
      if (typeof item?.token === 'string' && typeof item.username === 'string') return item;
    } catch { /* La sesión se puede usar en memoria. */ }
    return null;
  }

  let session = restore();

  function remember(value) {
    session = value;
    try {
      localStorage.removeItem(previous);
      if (value) localStorage.setItem(key, JSON.stringify(value));
      else localStorage.removeItem(key);
    } catch { /* El navegador puede impedir el almacenamiento. */ }
  }

  async function request(path, body, authenticated = true) {
    const headers = {};
    if (authenticated) {
      if (!session) return { success: false, code: 'UNAUTHORIZED' };
      headers.Authorization = 'Bearer ' + session.token;
    }
    if (body) headers['Content-Type'] = 'application/json';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers,
        body: body && JSON.stringify(body),
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
        cache: 'no-store'
      });
      if (response.status === 429) return { success: false, code: 'RATE_LIMITED' };
      const data = await response.json();
      if (typeof data?.success !== 'boolean') return { success: false, code: 'INVALID_RESPONSE' };
      if (!response.ok) data.success = false;
      return data;
    } catch {
      return { success: false, code: 'SERVER_OFFLINE' };
    } finally {
      clearTimeout(timer);
    }
  }

  async function identify(path, body) {
    const data = await request(path, body, false);
    if (!data.success) return data;
    if (!data.sessionToken || !data.commander?.username) return {success:false, code:'INVALID_RESPONSE'};
    remember({ username: data.commander.username, token: data.sessionToken });
    delete data.sessionToken;
    return data;
  }

  const match = (kind, ref, command) => request('matches/' + kind, {
    matchId: ref.matchId, version: ref.version, command, historyDelta:true
  });

  window.CybertronOnline = Object.freeze({
    user: () => session?.username,
    clear: () => remember(null),
    overview: () => request('overview'),
    world: () => request('world'),
    profile: frame => request('profile', {frame}),
    admin: data => request('admin',data),
    login: (username, password) => identify('login', {username,password}),
    register: (username, password) => identify('register', {username,password}),
    recover: (username, recoveryCode, newPassword) => identify('account/recover', {username,recoveryCode,newPassword}),
    setPassword: password => request('account/password', {password}),
    async logout() {
      const result = await request('logout', {});
      remember(null);
      return result;
    },
    leaderboard: () => request('leaderboard', null, false),
    current: () => request('matches/current'),
    create: (rank, playerSide, replace, options) => request('matches/create', {
      rules: { rank, scenario: 'split' }, playerSide, replace, sector:options.sector, mission:options.mission
    }),
    discard: ref => match('discard', ref),
    surrender: ref => match('surrender', ref),
    endTurn: ref => match('end-turn', ref),
    action(ref, command) {
      const order = {};
      for (const k of ['type','i','from','amount','bases','shares','support','jump']) {
        if (command[k] !== undefined) order[k] = command[k];
      }
      return match('action', ref, order);
    }
  });
})();
