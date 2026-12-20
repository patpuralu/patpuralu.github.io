// El acceso, la cuenta y la clasificación viven fuera del coordinador del combate.
function createOnlineRoom({t, prepare, chooseLocal, ready, onMenu}) {
  const $ = id => document.getElementById(id);
  const api = CybertronOnline;
  const ops = createOperations({t, api, ready, onLaunch: () => prepare(false, reference())});
  const pages = ['modeSelect', 'onlinePanel', 'setupPanel'];
  const auth = {login: 'loginOnline', register: 'registerOnline', recover: 'recoverOnline'};
  let viewId = 0, boardId = 0;
  let mode = 'login', current = null, pending = false;
  let status = '', failure = false;

  function message(code) {
    const text = {
      MAINTENANCE: ['Las nuevas partidas están en pausa. Puedes continuar la tuya.', 'New games are paused. You can continue your game.'],
      SETUP_REQUIRED: ['Falta instalar la actualización de D1.', 'D1 update required.'],
      BUSY: ['Conectando…', 'Connecting…'],
      LOADING: ['Buscando tu partida…', 'Checking for an active game…'],
      LOST: ['No se ha podido confirmar la orden. Sincroniza antes de continuar.', 'Order unconfirmed. Sync before continuing.'],
      INVALID_CREDENTIALS: ['Revisa el nombre y la contraseña.', 'Check your name and password.'],
      UNAUTHORIZED: ['Tu sesión ha caducado. Vuelve a entrar.', 'Session expired. Sign in again.'],
      RATE_LIMITED: ['Demasiados intentos. Espera un minuto.', 'Too many attempts. Wait a minute.'],
      NAME_ALREADY_TAKEN: ['Ese nombre ya está en uso.', 'That name is taken.'],
      NAME_NOT_ALLOWED: ['Elige otro nombre de comandante.', 'Choose another commander name.'],
      INVALID_NAME_LENGTH: ['Usa entre 3 y 20 caracteres.', 'Use 3 to 20 characters.'],
      INVALID_NAME_CHARACTERS: ['Usa letras, números, guiones o guiones bajos.', 'Use letters, numbers, hyphens or underscores.'],
      INVALID_PASSWORD: ['La contraseña debe tener entre 10 y 128 caracteres.', 'Use 10 to 128 characters for your password.'],
      RECOVERY_FAILED: ['Revisa el nombre y el código de recuperación.', 'Check your name and recovery code.'],
      SERVER_OFFLINE: ['No hay conexión con el servidor. Inténtalo de nuevo.', 'Server unavailable. Try again.'],
      VERSION_CONFLICT: ['La partida ha cambiado. Revisa la versión actual.', 'Your game has changed. Check the latest version.'],
      MATCH_NOT_FOUND: ['Esta partida ya no está activa. Consulta tu puntuación en el menú.', 'This game is no longer active. Check your points in the lobby.'],
      ACTIVE_MATCH_EXISTS: ['Ya tienes una partida en curso. Vuelve al menú online para elegir.', 'An active game exists. Return to the online menu to choose.'],
      MATCH_STATE_CORRUPTED: ['No se puede cargar esta partida. Se ha conservado el guardado.', 'Cannot load this game. Your save was preserved.'],
      INVALID_ACTION: ['La orden no es válida para el estado actual.', 'That order is invalid for this position.'],
      ACTIONS_REMAINING: ['El servidor aún exige gastar todas las órdenes. Actualiza el Worker.', 'This server still requires spending all orders. Update the Worker.'],
      ENDPOINT_NOT_FOUND: ['Esta función requiere actualizar el Worker.', 'This feature requires a Worker update.'],
      DELETED: ['Partida eliminada. Tus puntos se conservan.', 'Game deleted. Your points are unchanged.'],
      SIGNED_OUT: ['Sesión cerrada en este dispositivo.', 'Signed out on this device.'],
      SAVED: ['Partida sincronizada.', 'Game synced.'],
      COPIED: ['Código copiado.', 'Code copied.'],
      COPY_MANUALLY: ['Selecciona y copia el código manualmente.', 'Select and copy the code manually.']
    };
    return t(...(text[code] || ['No se pudo completar la operación. Inténtalo de nuevo.', 'Could not complete the request. Try again.']));
  }

  function notify(code = '', error = false) {
    status = code;
    failure = error;
    $('onlineStatus').hidden = !code;
    $('onlineStatus').textContent = code ? message(code) : '';
    $('onlineStatus').dataset.error = String(error);
  }

  // Una única pantalla activa. Las respuestas de una visita anterior se descartan.
  function show(id) {
    viewId++;
    for (const page of pages) $(page).hidden = page !== id;
    $('intro').dataset.page = id;
    $('commanderPassword').value = $('legacyPassword').value = $('recoveryCode').value = '';
    $('recoveryValue').textContent = '';
    $('recoveryReveal').hidden = true;
    $('backFromOnline').hidden = false;
    $('retryOnline').hidden = true;
    notify();
    lock(false);
    if (id !== 'setupPanel') onMenu();
  }

  function lock(value) {
    pending = value;
    $('onlinePanel').setAttribute('aria-busy', String(value));
    $('onlinePanel').querySelectorAll('button,input').forEach(button => {
      if (button.id !== 'openLeaderboard') button.disabled = value && !(button.id === 'backFromOnline' && status === 'LOADING');
    });
    $('continueOnline').disabled = value || !ready();
    $('playOnline').disabled = value || !ready() || ops.paused();
  }

  function labels() {
    ops.labels();
    $('passwordLabel').textContent = mode === 'recover' ? t('Nueva contraseña','New password') : t('Contraseña','Password');
    $('playOnline').textContent = current ? t('Nueva partida','New game') : t('Jugar','Play');
    $('playOnline').classList.toggle('newGame', !!current);
    if (current) {
      const s = {side:current.side,level:Fronts.size(current.rank),round:current.round};
      $('netFaction').textContent = s.side === 1 ? 'Autobots' : 'Decepticons';
      $('netRound').textContent = Fronts.name(Fronts.ranks[current.rank], t) +
        t(' · Ronda ', ' · Round ') + s.round + ' / ' + Cities.rounds(s);
      $('pendingOnline').dataset.t = s.side;
    }
    if (status) notify(status, failure);
    lock(pending);
  }

  function form(next) {
    mode = next;
    $('loginTab').setAttribute('aria-pressed',String(mode === 'login'));
    $('registerTab').setAttribute('aria-pressed',String(mode === 'register'));
    $('showRecovery').hidden = mode !== 'login';
    $('recoveryPanel').hidden = mode !== 'recover';
    $('recoveryCode').required = mode === 'recover';
    $('accountHelp').hidden = mode === 'login';
    $('commanderPassword').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    $('commanderPassword').minLength = mode === 'login' ? 1 : 10;
    $('commanderPassword').value = $('recoveryCode').value = '';
    for (const key of Object.keys(auth)) $(auth[key]).hidden = mode !== key;
    notify();
    labels();
  }

  function signedOut(code = '') {
    ops.clear();
    current = null;
    $('onlineExisting').hidden = $('forgetOnline').hidden = $('retryOnline').hidden = true;
    $('onlineUsername').textContent = $('netPoints').textContent = $('netAvatar').textContent = '';
    $('onlineRegister').hidden = false;
    form('login');
    notify(code, code === 'UNAUTHORIZED');
  }

  function fail(code, retry = false) {
    if (code === 'UNAUTHORIZED') {
      api.clear();
      signedOut(code);
    } else {
      notify(code || 'INVALID_RESPONSE', true);
      $('retryOnline').hidden = !retry;
    }
  }

  function reveal(code) {
    $('recoveryValue').textContent = code;
    $('recoveryReveal').hidden = false;
    $('backFromOnline').hidden = true;
    $('onlineExisting').hidden = $('onlineRegister').hidden = $('forgetOnline').hidden = true;
    notify();
  }

  async function lobby(note = '') {
    ops.clear();
    show('onlinePanel');
    current = null;
    $('onlineActions').hidden = $('onlineExisting').hidden = $('onlineRegister').hidden = true;
    $('forgetOnline').hidden = true;
    if (!api.user()) return signedOut(note);
    const visit = viewId;
    lock(true);
    // Consultar el estado no impide volver a la pantalla de modos.
    $('backFromOnline').disabled = false;
    notify('LOADING');
    const result = await api.overview();
    if (visit !== viewId) return;
    if (!result.success || !result.commander) {
      lock(false);
      $('forgetOnline').hidden = false;
      return fail(result.code, true);
    }
    const {username, points, hasPassword} = result.commander;
    $('onlineUsername').textContent = username;
    $('netAvatar').textContent = Array.from(username)[0].toUpperCase();
    $('netPoints').textContent = points;
    $('legacyPasswordSetup').hidden = hasPassword !== false;
    $('onlineExisting').hidden = $('forgetOnline').hidden = false;
    if (hasPassword !== false) {
      current = result.match;
      ops.openSession(result);
      $('pendingOnline').hidden = !current;
      $('onlineActions').hidden = false;
    }
    lock(false);
    notify(note, !!note && note !== 'DELETED');
    labels();
  }

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    lock(true);
    notify('BUSY');
    const user = $('commanderName').value.trim();
    const password = $('commanderPassword').value;
    const result = event.target.id === 'legacyPasswordSetup' ? await api.setPassword($('legacyPassword').value) :
      mode === 'recover' ? await api.recover(user, $('recoveryCode').value, password) :
      await api[mode](user,password);
    lock(false);
    if (!result.success) return fail(result.code);
    $('commanderPassword').value = $('legacyPassword').value = $('recoveryCode').value = '';
    if (result.recoveryCode) reveal(result.recoveryCode);
    else await lobby();
  }

  function reference() {
    return current ? {matchId:current.id, version:current.version} : undefined;
  }

  function confirmChange(replace) {
    const dialog = $('netConfirm');
    $('netConfirmTitle').textContent = replace ? t('¿Sustituir la partida?', 'Replace this game?') : t('¿Borrar la partida?', 'Delete this game?');
    $('netConfirmText').textContent = $('netFaction').textContent + ' · ' + $('netRound').textContent + '. ' +
      t('Perderás el progreso de esta conquista. Tus puntos y partidas locales se conservan.',
        'Progress in this conquest will be lost. Your points and local games are unaffected.');
    $('netAccept').textContent = replace ? t('Sustituir e iniciar', 'Replace and start') : t('Borrar partida', 'Delete game');
    dialog.returnValue = '';
    return new Promise(resolve => {
      dialog.onclose = () => resolve(dialog.returnValue === 'ok');
      dialog.showModal();
    });
  }

  $('netCancel').onclick = () => $('netConfirm').close('cancel');
  $('netAccept').onclick = () => $('netConfirm').close('ok');
  $('discardOnline').onclick = async () => {
    if (!current || pending || !await confirmChange(false)) return;
    lock(true);
    notify('BUSY');
    const result = await api.discard(reference());
    lock(false);
    if (result.success) return lobby('DELETED');
    if (result.code === 'VERSION_CONFLICT') return lobby(result.code);
    fail(result.code, true);
  };

  $('chooseLocal').onclick = () => { show('setupPanel'); chooseLocal(); };
  $('chooseOnline').onclick = () => lobby();
  $('backFromOnline').onclick = () => show('modeSelect');
  $('retryOnline').onclick = () => lobby();
  $('playOnline').onclick = () => prepare(false, reference());
  $('continueOnline').onclick = () => prepare(true, reference());
  $('accountForm').onsubmit = $('legacyPasswordSetup').onsubmit = submit;
  $('loginTab').onclick = () => form('login');
  $('registerTab').onclick = () => form('register');
  $('showRecovery').onclick = () => form('recover');
  $('doneRecovery').onclick = () => lobby();
  $('copyRecovery').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('recoveryValue').textContent);
      notify('COPIED');
    } catch { notify('COPY_MANUALLY'); }
  };
  $('forgetOnline').onclick = async () => {
    lock(true);
    await api.logout();
    lock(false);
    signedOut('SIGNED_OUT');
  };

  async function ranking() {
    const visit = ++boardId;
    const dialog = $('leaderboardPanel');
    if (!dialog.open) dialog.showModal();
    $('rankTable').hidden = true;
    $('rankRows').textContent = '';
    $('rankStatus').hidden = false;
    $('rankStatus').textContent = t('Consultando clasificación…','Loading leaderboard…');
    $('refreshLeaderboard').disabled = true;
    const data = await api.leaderboard();
    if (visit !== boardId || !dialog.open) return;
    $('refreshLeaderboard').disabled = false;
    if (!data.success || !Array.isArray(data.commanders)) {
      $('rankStatus').textContent = message(data.code);
      return;
    }
    for (const entry of data.commanders) {
      if (typeof entry.username !== 'string' || !Number.isSafeInteger(entry.points)) continue;
      const row = $('rankRows').insertRow();
      row.classList.toggle('mine', entry.username === api.user());
      row.insertCell().textContent = entry.username;
      row.insertCell().textContent = entry.points;
    }
    const hasRows = !!$('rankRows').rows.length;
    $('rankTable').hidden = !hasRows;
    $('rankStatus').hidden = hasRows;
    $('rankStatus').textContent = t('Todavía no hay comandantes.', 'No commanders yet.');
  }

  document.querySelectorAll('.netBoard').forEach(button => {
    button.appendChild($('rankLabel').content.cloneNode(true));
    button.onclick = ranking;
  });
  $('refreshLeaderboard').onclick = ranking;
  $('closeLeaderboard').onclick = () => $('leaderboardPanel').close();
  return { show, lobby, labels, message, confirmChange, ops };
}
