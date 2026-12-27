(() => {
  'use strict';
  const $ = (id) => document.getElementById('v-' + id);
  if (!window.firebase?.apps?.length) {
    if ($('note')) $('note').textContent = 'No se pudo iniciar Firebase. Revisa la conexión.';
    return;
  }
  const auth = firebase.auth();
  let user,
    unsubscribe,
    selected,
    heads = [],
    epoch = 0,
    seq = 0,
    oldest,
    session,
    attempt,
    busy = false,
    retry;
  const say = (id, msg) => ($(id).textContent = msg);
  async function post(action, body = {}) {
    const actor = user;
    if (!actor || !navigator.onLine) throw Error('Inicia sesión y comprueba tu conexión.');
    const enviar = async (refrescar) => {
      const token = await actor.getIdToken(refrescar);
      const ac = typeof window.obtenerTokenAppCheckWa === 'function' ? await window.obtenerTokenAppCheckWa(refrescar) : '';
      if (actor !== user) throw Error('Sesión cambiada');
      const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
      if (ac) headers['X-Firebase-AppCheck'] = ac;
      return fetch('/api/wa/v11/' + action, {
        method: 'POST',
        headers,
        cache: 'no-store',
        body: JSON.stringify(body),
      });
    };
    let r = await enviar(false);
    if (r.status === 401 && actor === user) r = await enviar(true);
    const data = await r.json();
    if (actor !== user) throw Error('Sesión cambiada');
    if (!data.ok) throw Error(data.error || 'Error de conexión');
    return data;
  }
  if ($('provider')) {
    $('apply').onclick = async () => {
      const payload = {
        appId: $('app').value.trim(),
        configId: $('config').value.trim(),
        appSecret: $('secret').value.trim(),
        verifyToken: $('verify').value.trim(),
        coexistence: $('coex').checked,
      };
      $('secret').value = $('verify').value = '';
      $('apply').disabled = true;
      try {
        show(await post('meta', payload));
        say('platform', 'Configuración guardada. Verifica el webhook dentro de Meta.');
      } catch (e) {
        say('platform', e.message);
      } finally {
        $('apply').disabled = false;
      }
    };
    function show(data) {
      $('app').value = data.meta?.appId || '';
      $('config').value = data.meta?.configId || '';
      $('coex').checked = !!data.meta?.coexistence;
      $('provider').value = data.provider;
      const model = data.model || data.providers[data.provider]?.model || 'Solo reglas';
      if ($('model')) $('model').value = data.model || '';
      document.getElementById('cfg-modelo-ia').value = model;
      say('result', 'Proveedor activo · ' + model + '. Cada comercio requiere autorización de IA.');
    }
    auth.onAuthStateChanged((u) => {
      user = u;
      $('key').value = $('secret').value = $('verify').value = '';
      if (u)
        post('proveedor')
          .then(show)
          .catch((e) => say('result', e.message));
    });
    $('save').onclick = async () => {
      $('save').disabled = true;
      const secret = $('key').value.trim();
      $('key').value = '';
      try {
        show(await post('configurar', { provider: $('provider').value, model: $('model') ? $('model').value.trim() : '', secret }));
      } catch (e) {
        say('result', e.message);
      } finally {
        $('save').disabled = false;
      }
    };
    return;
  }
  function clear() {
    selected = null;
    seq++;
    retry = null;
    oldest = null;
    $('thread').hidden = true;
    $('log').replaceChildren();
    $('text').value = '';
    say('title', '');
  }
  const time = (ms) => new Date(ms).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  function render() {
    heads = heads.filter((x) => x.until > Date.now());
    if (selected && !heads.find((x) => x.id === selected)) clear();
    $('list').replaceChildren();
    const alerts = heads.filter((x) => x.human && x.reason !== 'manual').length;
    say(
      'count',
      heads.length +
        (heads.length === 1 ? ' activo' : ' activos') +
        ' · ' +
        alerts +
        (alerts === 1 ? ' pendiente' : ' pendientes'),
    );
    const dock = document.querySelector('[data-tab="handoff"] span');
    if (dock) dock.textContent = alerts ? 'Chats (' + alerts + ')' : 'Chats';
    const filter = $('filter').value;
    for (const h of heads) {
      const state = h.human ? (h.reason === 'manual' ? 'human' : 'alert') : 'bot';
      if (filter && filter !== state) continue;
      const b = document.createElement('button');
      b.textContent =
        h.masked +
        ' · ' +
        time(h.last) +
        '\n' +
        {
          human: 'Atiendes tú',
          alert:
            {
              pago: 'Verificar pago',
              cambios: 'Cambio solicitado',
              reclamo: 'Reclamo',
              adjunto: 'Adjunto',
              failed: 'Envío fallido',
              cuota: 'Límite del plan',
              uncertain: 'Revisar envío',
            }[h.reason] || 'Requiere atención',
          bot: 'Asistente',
        }[state];
      b.setAttribute('aria-current', String(h.id === selected));
      b.onclick = () => {
        if (busy) return;
        clear();
        selected = h.id;
        render();
        refresh();
      };
      $('list').append(b);
    }
  }
  const status = {
    sending: 'En proceso',
    accepted: 'Aceptado por Meta',
    delivered: 'Entregado',
    sent: 'Enviado',
    read: 'Leído',
    uncertain: 'Sin confirmar · revisa antes de repetir',
    failed: 'No enviado',
  };
  async function refresh(prev = false) {
    const chat = selected,
      request = ++seq;
    if (!chat) return;
    try {
      const d = await post('historial', { chat, before: prev ? oldest : null });
      if (request !== seq) return;
      epoch = d.epoch;
      $('thread').hidden = false;
      $('form').hidden = !d.human;
      if ($('close-bar')) $('close-bar').hidden = !d.human;
      say('title', heads.find((h) => h.id === chat)?.masked || 'Chat');
      say('control', d.human ? 'Devolver al asistente' : 'Atender yo');
      say('note', 'Ventana hasta ' + new Date(d.until).toLocaleString('es-CO'));
      const log = $('log'),
        nodes = [];
      if (!prev) log.replaceChildren();
      for (const m of d.items) {
        const p = document.createElement('p'),
          meta = document.createElement('small');
        p.dataset.expires = String(m.at + 86400000);
        p.textContent = m.text;
        if (m.dir !== 'in') p.className = 'out';
        meta.textContent =
          { in: 'Cliente', bot: 'Asistente', owner: 'Tú' }[m.dir] +
          ' · ' +
          time(m.at) +
          (m.dir === 'in' ? '' : ' · ' + (status[m.status] || m.status));
        p.append(meta);
        nodes.push(p);
      }
      const height = log.scrollHeight;
      log.prepend(...nodes);
      oldest = d.items.length ? { at: d.items[0].at, id: d.items[0].id } : null;
      $('prev').hidden = d.items.length < 60;
      log.scrollTop = prev ? log.scrollHeight - height : log.scrollHeight;
    } catch (e) {
      if (request === seq) {
        clear();
        say('note', e.message);
      }
    }
  }
  $('filter').onchange = render;
  document.querySelectorAll('[data-vfilter]').forEach((btn) => {
    btn.onclick = () => {
      $('filter').value = btn.getAttribute('data-vfilter') || '';
      document.querySelectorAll('[data-vfilter]').forEach((x) => x.classList.toggle('is-active', x === btn));
      render();
    };
  });
  document.querySelectorAll('[data-vtag]').forEach((btn) => {
    btn.onclick = async () => {
      if (busy || !selected) return;
      const etiqueta = btn.getAttribute('data-vtag') || '';
      if (!etiqueta) return;
      busy = true;
      try {
        const res = await post('cerrar', { chat: selected, etiqueta, epoch, devolver: true });
        say('note', 'Chat cerrado con ' + (res.etiqueta || '@' + etiqueta) + ' y devuelto al asistente.');
        await refresh();
      } catch (e) {
        say('note', e.message);
      } finally {
        busy = false;
      }
    };
  });
  $('prev').onclick = () => refresh(true);
  $('control').onclick = async () => {
    if (busy) return;
    busy = true;
    try {
      await post('control', { chat: selected, human: $('form').hidden, epoch });
      await refresh();
    } catch (e) {
      say('note', e.message);
    } finally {
      busy = false;
    }
  };
  $('form').onsubmit = async (e) => {
    e.preventDefault();
    const text = $('text').value.trim(),
      chat = selected;
    if (!text || busy) return;
    busy = true;
    $('send').disabled = true;
    $('text').disabled = true;
    if (!retry || retry.text !== text || retry.chat !== chat)
      retry = { chat, text, id: crypto.randomUUID(), epoch };
    try {
      const d = await post('enviar', retry);
      if (!['failed', 'uncertain', 'sending'].includes(d.status)) {
        $('text').value = '';
        retry = null;
      }
      await refresh();
      if (retry) {
        say('note', status[d.status] || 'Comprueba el envío.');
        if (d.status === 'failed') retry = null;
      }
    } catch (e) {
      say('note', e.message + ' · Verifica el hilo antes de repetir.');
    } finally {
      busy = false;
      $('send').disabled = false;
      $('text').disabled = false;
    }
  };
  function stop(msg) {
    attempt = null;
    say('meta-note', msg);
    $('meta').disabled = false;
  }
  async function finish() {
    const a = attempt;
    if (!a?.code || !a?.phone || a.sending) return;
    a.sending = true;
    say('meta-note', 'Verificando tu línea con Meta…');
    try {
      const d = await post('finalizar', {
        code: a.code,
        phone: a.phone,
        waba: a.waba,
        event: a.event,
        nonce: session.nonce,
      });
      attempt = null;
      say(
        'meta-note',
        'Línea conectada ' + (d.numero || '') + '. Envía una prueba desde otro teléfono y abre Chats.',
      );
      say('meta', 'Conectado');void revisarCanal();
    } catch (e) {
      stop('No se completó la conexión · ' + e.message);
      await prepare();
      say(
        'meta-note',
        'Meta · ' + e.message + '. Vuelve a intentarlo cuando completes el paso pendiente.',
      );
    }
  }
  window.addEventListener('message', (ev) => {
    if (
      !attempt ||
      ![
        'https://www.facebook.com',
        'https://web.facebook.com',
        'https://business.facebook.com',
      ].includes(ev.origin)
    )
      return;
    let m = ev.data;
    if (typeof m === 'string')
      try {
        m = JSON.parse(m);
      } catch {
        return;
      }
    if (m?.type !== 'WA_EMBEDDED_SIGNUP' || attempt.sending) return;
    if (m.event === 'FINISH_ONLY_WABA')
      return stop('Falta asociar un número. Vuelve a abrir Meta y selecciónalo.');
    if (['CANCEL', 'ERROR'].includes(m.event))
      return stop('Conexión incompleta. Puedes volver a intentarlo.');
    if (['FINISH', 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'].includes(m.event)) {
      if (!m.data?.phone_number_id || !m.data.waba_id)
        return stop('Meta no devolvió la línea. Vuelve a seleccionarla.');
      Object.assign(attempt, {
        phone: String(m.data.phone_number_id),
        waba: String(m.data.waba_id),
        event: m.event,
      });
      finish();
    }
  });
  let sdk;
  async function prepare() {
    if (!user || attempt) return;
    $('meta').disabled = true;
    try {
      const data = await post('inicio');
      session = { ...data, started: Date.now() };
      if (!window.FB)
        await (sdk ||= new Promise((ok, fail) => {
          const script = document.createElement('script');
          script.src = 'https://connect.facebook.net/es_LA/sdk.js';
          script.onload = ok;
          script.onerror = () => fail(Error('No se pudo cargar Meta'));
          document.head.append(script);
        }));
      if (!session || session.nonce !== data.nonce) return;
      FB.init({
        appId: data.appId,
        version: data.version,
        xfbml: false,
        cookie: false,
        autoLogAppEvents: false,
      });
      $('meta').disabled = false;
      say('meta', 'Conectar con Meta');
      say('meta-note', 'El titular confirma los permisos dentro de Meta.');
    } catch (e) {
      say(
        'meta-note',
        e.message === 'CONFIGURAR_META'
          ? 'El administrador debe completar la configuración de Meta.'
          : e.message,
      );
    }
  }
  $('meta').onclick = () => {
    if (!session || !user || attempt) return;
    if (Date.now() - session.started > 720000) {
      prepare().then(() => say('meta-note', 'Sesión renovada. Pulsa Conectar con Meta.'));
      return;
    }
    $('meta').disabled = true;
    const a = (attempt = {});
    say('meta-note', 'Completa la verificación en Meta. Nunca envíes códigos a soporte.');
    setTimeout(() => {
      if (attempt === a && !a.sending) stop('La sesión venció. Abre de nuevo la pestaña WhatsApp.');
    }, 600000);
    try {
      FB.login(
        (r) => {
          if (attempt !== a || a.sending) return;
          if (!r.authResponse?.code) return stop('Ventana cerrada o autorización incompleta.');
          a.code = r.authResponse.code;
          finish();
        },
        {
          config_id: session.configId,
          response_type: 'code',
          override_default_response_type: true,
          extras: {
            setup: {},
            sessionInfoVersion: '3',
            version: 'v4',
            ...(session.coexistencia ? { featureType: 'whatsapp_business_app_onboarding' } : {}),
          },
        },
      );
    } catch {
      stop('No se pudo abrir Meta. Permite las ventanas emergentes e inténtalo de nuevo.');
    }
  };
  const ficha=document.createElement('section');
  ficha.setAttribute('aria-live','polite');
  $('meta-note').after(ficha);
  let revision=0;
  async function revisarCanal(publicar){
    const actor=user,turno=++revision;
    if(!actor)return;
    ficha.textContent='Verificando el estado del servicio…';
    try{
      const r=await post('comercio',typeof publicar==='boolean'?{accion:'visibilidad',publicar}:{accion:'canal'});
      if(actor!==user||turno!==revision)return;
      const nota=document.createElement('p');nota.className='row-meta';
      nota.textContent=[r.activa?'Plan '+r.plan+' vigente':'Plan pendiente',r.vinculado?'Línea verificada':'Conecta tu número',r.revision?'Respuestas revisadas':'Revisa tus respuestas',r.disponible?'Canal habilitado':'Canal en pausa o pendiente',r.publico?'Visible en el mapa':r.consentimiento?'Mapa pendiente de verificación':'Fuera del mapa'].join(' · ');
      ficha.replaceChildren(nota);
      if(r.solicitado){
        const b=document.createElement('button');b.type='button';b.className='btn-secondary';
        b.textContent=r.consentimiento?'Retirar del mapa':'Autorizar aparición en el mapa';
        b.onclick=()=>{if(actor===user)void revisarCanal(!r.consentimiento)};
        ficha.append(b);
      }
    }catch{if(actor===user&&turno===revision)ficha.textContent='No se pudo confirmar el estado. Vuelve a abrir Conexiones.'}
  }
  const view = document.getElementById('view-conexiones');
  new MutationObserver(() => {
    if (view.classList.contains('is-active')){prepare();void revisarCanal()}
  }).observe(view, { attributes: true, attributeFilter: ['class'] });
  const LIMITE_BANDEJA_CHATS = 50;
  function desconectarBandeja() {
    if (typeof unsubscribe === 'function') {
      try { unsubscribe(); } catch (_) {}
      unsubscribe = null;
    }
  }
  function conectarBandeja(u) {
    desconectarBandeja();
    if (!u || document.visibilityState === 'hidden') return;
    say('note', 'Cargando chats…');
    unsubscribe = firebase
      .firestore()
      .collection('wa11_inbox')
      .doc(u.uid)
      .collection('wa11_chats')
      .where('until', '>', Date.now())
      .orderBy('until', 'desc')
      .limit(LIMITE_BANDEJA_CHATS)
      .onSnapshot(
        (s) => {
          if (user !== u) return;
          const rev = heads.find((h) => h.id === selected)?.revision;
          heads = s.docs.map((d) => ({ id: d.id, ...d.data() }));
          render();
          if (!selected)
            say('note', heads.length ? 'Elige una conversación.' : 'No hay conversaciones abiertas.');
          else if (heads.find((h) => h.id === selected)?.revision !== rev) refresh();
        },
        async () => {
          if (user !== u) return;
          try {
            const d = await post('bandeja', {});
            if (user !== u) return;
            heads = Array.isArray(d.heads) ? d.heads.slice(0, LIMITE_BANDEJA_CHATS) : [];
            render();
            say('note', heads.length ? 'Elige una conversación.' : 'No hay conversaciones abiertas.');
          } catch (_) {
            clear();
            heads = [];
            render();
            say('note', 'No se pudo abrir la bandeja. Revisa tu conexión e intenta de nuevo.');
          }
        },
      );
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') desconectarBandeja();
    else if (user) conectarBandeja(user);
  });
  window.addEventListener('pagehide', desconectarBandeja);
  auth.onAuthStateChanged((u) => {
    desconectarBandeja();
    clear();
    heads = [];
    render();
    session = attempt = null;
    user = u;ficha.replaceChildren();revision++;
    $('meta').disabled = true;
    if (!u) {
      say('note', 'Inicia sesión para abrir tu bandeja.');
      say('meta-note', 'Inicia sesión para conectar.');
      return;
    }
    if (view.classList.contains('is-active')){prepare();void revisarCanal()}
    conectarBandeja(u);
  });
  setInterval(() => {
    for (const row of $('log').children)
      if (Number(row.dataset.expires) <= Date.now()) row.textContent = 'Mensaje vencido';
    render();
  }, 15000);
})();
