// GEOKATU · Adaptador Zero-Scroll, Iconos tipo App y Sesion Unificada para Agente WhatsApp CMV (SA-12)
// Convierte la vista inicio con scroll largo en iconos tactiles que abren ventanas flotantes,
// elimina el doble login con Google cuando KATU ya tiene sesion e hidrata #tenant-label y #modo-badge.
// Cero CDN, cero select nativo, cero dialogos nativos, cero emojis UI.
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var parentAuthState = { autenticado: false, email: '' };

  function leerContextoNegocio() {
    try {
      var raw = localStorage.getItem('geokatu.katu.contexto.v1');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function hidratarIdentidadHeader() {
    var ctx = leerContextoNegocio();
    if (!ctx || !ctx.nombre || ctx.nombre === 'Mi Negocio') return;
    var label = document.getElementById('tenant-label');
    if (label && label.textContent !== ctx.nombre) {
      label.textContent = ctx.nombre;
    }
    var badge = document.getElementById('modo-badge');
    if (badge && ctx.nicho && badge.textContent !== ctx.nicho) {
      badge.textContent = ctx.nicho;
    }
  }

  function ocultarDobleLoginSiAplica() {
    var banner = document.getElementById('auth-home-banner');
    if (!banner) return;
    var enEmbed = document.documentElement.dataset.saEmbed === '1' || window.self !== window.top;
    if (enEmbed && (parentAuthState.autenticado || leerContextoNegocio()?.nombre)) {
      banner.hidden = true;
      banner.style.display = 'none';
    }
  }

  function inyectarEstilosZeroScroll() {
    if (document.getElementById('katu-wa-zs-css')) return;
    var st = document.createElement('style');
    st.id = 'katu-wa-zs-css';
    st.textContent = [
      '#view-estado.sa-zs-active{overflow:hidden!important;display:flex;flex-direction:column;justify-content:center;padding:12px!important}',
      '#view-estado.sa-zs-active > *:not(#wa-zs-launchpad){display:none!important}',
      '#wa-zs-launchpad{display:flex;flex-direction:column;gap:12px;height:100%;justify-content:center}',
      '.wa-zs-head{text-align:center;padding:2px 4px}',
      '.wa-zs-head h2{margin:0;font-size:1.12rem;color:#ffffff}',
      '.wa-zs-head p{margin:4px 0 0;font-size:.84rem;color:#cbd5e1}',
      '.wa-zs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}',
      '.wa-zs-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px;min-height:96px;padding:12px 10px;border-radius:18px;border:1.5px solid rgba(255,255,255,.14);background:rgba(18,24,38,.94);color:#f8fafc;cursor:pointer;font:inherit}',
      '.wa-zs-tile:active{border-color:#ff8a35;transform:scale(.98)}',
      '.wa-zs-tile .ico{width:38px;height:38px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,138,53,.18);color:#ff9c54}',
      '.wa-zs-tile strong{font-size:.88rem;line-height:1.18;color:#ffffff}',
      '.wa-zs-tile small{font-size:.74rem;color:#cbd5e1}',
      '#wa-zs-modal-bg{position:fixed;inset:0;z-index:95;background:rgba(3,5,11,.8);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:14px}',
      '#wa-zs-modal-bg[hidden]{display:none}',
      '#wa-zs-modal{width:min(480px,100%);max-height:84dvh;overflow-y:auto;background:#121726;border:1.5px solid rgba(255,138,53,.5);border-radius:22px;padding:16px;display:flex;flex-direction:column;gap:12px;box-shadow:0 24px 60px rgba(0,0,0,.72)}',
      '.wa-zs-mhead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,.12)}',
      '.wa-zs-mhead strong{font-size:1rem;color:#ffffff}',
      '.wa-zs-mclose{min-height:34px;padding:4px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:transparent;color:#f8fafc;font:700 .8rem system-ui,sans-serif;cursor:pointer}',
    ].join('');
    document.head.appendChild(st);
  }

  var cardActual = null;
  var placeholderOriginal = null;

  function cerrarModalFlotante() {
    var bg = document.getElementById('wa-zs-modal-bg');
    if (cardActual && placeholderOriginal && placeholderOriginal.parentNode) {
      placeholderOriginal.parentNode.replaceChild(cardActual, placeholderOriginal);
      cardActual = null;
      placeholderOriginal = null;
    }
    if (bg) bg.hidden = true;
  }

  function abrirTarjetaEnModal(titulo, selectorOrEl) {
    var target = typeof selectorOrEl === 'string' ? document.querySelector(selectorOrEl) : selectorOrEl;
    if (!target) return;
    cerrarModalFlotante();

    var bg = document.getElementById('wa-zs-modal-bg');
    if (!bg) {
      bg = document.createElement('div');
      bg.id = 'wa-zs-modal-bg';
      bg.hidden = true;
      bg.addEventListener('click', function (ev) {
        if (ev.target === bg) cerrarModalFlotante();
      });
      var box = document.createElement('div');
      box.id = 'wa-zs-modal';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      bg.appendChild(box);
      document.body.appendChild(bg);
    }

    var boxEl = document.getElementById('wa-zs-modal');
    boxEl.replaceChildren();

    var head = document.createElement('div');
    head.className = 'wa-zs-mhead';
    var st = document.createElement('strong');
    st.textContent = titulo;
    var btnX = document.createElement('button');
    btnX.type = 'button';
    btnX.className = 'wa-zs-mclose';
    btnX.textContent = 'Cerrar';
    btnX.addEventListener('click', cerrarModalFlotante);
    head.appendChild(st);
    head.appendChild(btnX);

    placeholderOriginal = document.createComment('wa-zs-ph');
    target.parentNode.replaceChild(placeholderOriginal, target);
    cardActual = target;
    target.style.display = '';

    boxEl.appendChild(head);
    boxEl.appendChild(target);
    bg.hidden = false;
  }

  function montarLaunchpadZeroScroll() {
    if (document.getElementById('card-handle-negocio') || document.querySelector('.gk-auth-hero')) return;
    var view = document.getElementById('view-estado');
    if (!view || document.getElementById('wa-zs-launchpad')) return;
    inyectarEstilosZeroScroll();

    var cards = Array.from(view.querySelectorAll('article.card'));
    var cardRev = document.getElementById('card-tarea-auditoria') || cards[0];
    var cardAct = cards.find(function (c) { return c.querySelector('#kpi-mensajes'); }) || cards[1];
    var cardPerf = cards.find(function (c) { return c.querySelector('#perfil-progreso-badge'); }) || cards[2];
    var cardLogros = document.getElementById('card-analytics-huellas') || cards[3];

    var pad = document.createElement('div');
    pad.id = 'wa-zs-launchpad';

    var ctx = leerContextoNegocio();
    var head = document.createElement('div');
    head.className = 'wa-zs-head';
    head.innerHTML = '<h2>' + (ctx?.nombre || 'Mi Asistente WhatsApp') + '</h2><p>Toca una opcion para abrir su panel</p>';

    var grid = document.createElement('div');
    grid.className = 'wa-zs-grid';

    var iconos = {
      rev: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>',
      act: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
      ent: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      log: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    };

    var items = [
      { id: 'rev', titulo: 'Revisar respuestas', sub: 'Aprobar como responde', card: cardRev },
      { id: 'act', titulo: 'Actividad del mes', sub: 'Mensajes y pedidos', card: cardAct },
      { id: 'ent', titulo: 'Entrenar y Probar', sub: 'Encuesta y chat demo', card: cardPerf },
      { id: 'log', titulo: 'Logros y Metricas', sub: 'Cierres sin PII', card: cardLogros },
    ];

    items.forEach(function (it) {
      if (!it.card) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wa-zs-tile';
      btn.innerHTML = '<span class="ico">' + iconos[it.id] + '</span><strong>' + it.titulo + '</strong><small>' + it.sub + '</small>';
      btn.addEventListener('click', function () {
        abrirTarjetaEnModal(it.titulo, it.card);
      });
      grid.appendChild(btn);
    });

    pad.appendChild(head);
    pad.appendChild(grid);
    view.prepend(pad);
    view.classList.add('sa-zs-active');
  }

  window.addEventListener('message', function (ev) {
    if (ev.origin !== window.location.origin || !ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'geokatu:superapp:context') {
      if (typeof ev.data.autenticado === 'boolean') parentAuthState.autenticado = ev.data.autenticado;
      if (ev.data.email) parentAuthState.email = ev.data.email;
      hidratarIdentidadHeader();
      ocultarDobleLoginSiAplica();
    }
  });

  function arrancar() {
    hidratarIdentidadHeader();
    ocultarDobleLoginSiAplica();
    montarLaunchpadZeroScroll();
    setTimeout(hidratarIdentidadHeader, 400);
    setTimeout(ocultarDobleLoginSiAplica, 500);
    setTimeout(hidratarIdentidadHeader, 1200);
    setTimeout(ocultarDobleLoginSiAplica, 1300);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', arrancar);
  } else {
    arrancar();
  }
})();
