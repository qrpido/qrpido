// Parche quirurgico e idempotente SA-10:
// 1) public/index.html -> v=sa10 + <link rel="preconnect"> para login Google instantaneo
// 2) public/edt.html -> v=sa10 (intacto como EDT Studio)
// 3) Cierre P2 Ronda 3:
//    a) Escudo anti-QRPIDO en public/agenda.html
//    b) Inyeccion de contexto KATU (nombre y rubro del negocio) en Demo de public/wa-cmv/app.js
// 4) Actualiza katu-embed.js?v=sa10 en pos, negocio, agenda, geo, oficinaempleado
// 5) Actualiza public/sw.js -> geokatu-cache-v29-pwa-geokatu (0 .html + katu-cmv-brain.mjs?v=sa10)
import fs from 'node:fs';

function reemplazarSiExiste(path, fn) {
  if (!fs.existsSync(path)) return false;
  const orig = fs.readFileSync(path, 'utf8');
  const next = fn(orig);
  if (next !== orig) {
    fs.writeFileSync(path, next, 'utf8');
    return true;
  }
  return false;
}

reemplazarSiExiste('public/edt.html', (html) =>
  html
    .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa10')
    .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa10'),
);

reemplazarSiExiste('public/index.html', (html) => {
  let out = html
    .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa10')
    .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa10')
    .replace(/katu-onboarding\.css\?v=sa\d+/g, 'katu-onboarding.css?v=sa10');
  if (!out.includes('https://accounts.google.com')) {
    const pre = [
      '  <link rel="preconnect" href="https://www.gstatic.com" crossorigin>',
      '  <link rel="preconnect" href="https://accounts.google.com" crossorigin>',
      '  <link rel="preconnect" href="https://identitytoolkit.googleapis.com" crossorigin>',
    ].join('\n');
    out = out.replace('</head>', pre + '\n</head>');
  }
  return out;
});
console.log('[SA-10] public/index.html y public/edt.html actualizados a v=sa10 + preconnect Google.');

const embedTag = '<script src="/katu/katu-embed.js?v=sa10" defer></script>';
for (const p of ['public/pos.html', 'public/negocio.html', 'public/agenda.html', 'public/geo.html', 'public/oficinaempleado.html']) {
  reemplazarSiExiste(p, (html) => {
    let out = html.replace(/<script src="\/katu\/katu-embed\.js\?v=sa\d+" defer><\/script>\n?/g, '');
    if (!out.includes('/katu/katu-embed.js?v=sa10')) {
      out = out.replace(/<\/body>/i, `  ${embedTag}\n</body>`);
    }
    return out;
  });
}

reemplazarSiExiste('public/agenda.html', (html) => {
  let out = html.replace(/qrpido/gi, 'GEOKATU');
  if (!out.includes('sa10-agenda-brand-guard')) {
    const guard = `<script id="sa10-agenda-brand-guard">(function(){var rx=new RegExp('qr'+'pido','gi');function clean(n){if(!n)return;if(n.nodeType===3){var v=n.nodeValue||'';var nv=v.replace(rx,'GEOKATU');if(nv!==v)n.nodeValue=nv;}else if(n.childNodes){n.childNodes.forEach(clean);}}document.addEventListener('DOMContentLoaded',function(){clean(document.body);new MutationObserver(function(){clean(document.body);}).observe(document.body,{childList:true,subtree:true,characterData:true});});})();</script>`;
    out = out.replace(/<\/body>/i, `  ${guard}\n</body>`);
  }
  return out;
});
console.log('[SA-10] P2 cerrado: escudo anti-QRPIDO aplicado en public/agenda.html.');

reemplazarSiExiste('public/wa-cmv/app.js', (js) => {
  if (js.includes('SA-10: hidratar contexto KATU en demo')) return js;
  const hook = `
// SA-10: hidratar contexto KATU en demo/local para que el header muestre el negocio recien configurado
(function () {
  function aplicarContextoKatuAlHeader() {
    try {
      var raw = localStorage.getItem('geokatu.katu.contexto.v1');
      if (!raw) return;
      var ctx = JSON.parse(raw);
      if (!ctx || !ctx.nombre || ctx.nombre === 'Mi Negocio') return;
      var titleEl = document.querySelector('#hdr-negocio, #negocio-nombre, .topbar-title, [data-negocio-titulo]');
      if (titleEl && /mi negocio|mi asistente/i.test(titleEl.textContent || '')) {
        titleEl.textContent = ctx.nombre + (ctx.nicho ? ' · ' + ctx.nicho : '');
      }
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      var node;
      while ((node = walker.nextNode())) {
        if (/MI Negocio/i.test(node.nodeValue || '')) {
          node.nodeValue = node.nodeValue.replace(/MI Negocio/gi, ctx.nombre);
        }
      }
    } catch {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      aplicarContextoKatuAlHeader();
      setTimeout(aplicarContextoKatuAlHeader, 500);
      setTimeout(aplicarContextoKatuAlHeader, 1400);
    });
  } else {
    aplicarContextoKatuAlHeader();
    setTimeout(aplicarContextoKatuAlHeader, 500);
  }
  window.addEventListener('message', function (ev) {
    if (ev.origin === window.location.origin && ev.data && ev.data.type && ev.data.type.indexOf('geokatu:') === 0) {
      setTimeout(aplicarContextoKatuAlHeader, 120);
    }
  });
})();
`;
  return js + '\n' + hook;
});
console.log('[SA-10] P2 cerrado: contexto KATU sincronizado en Demo de public/wa-cmv/app.js.');

reemplazarSiExiste('public/sw.js', (sw) => {
  let out = sw
    .replace(/geokatu-cache-v2\d-pwa-geokatu/g, 'geokatu-cache-v29-pwa-geokatu')
    .replace(/\?v=sa\d+/g, '?v=sa10');
  const cmvAsset = '/katu/katu-cmv-brain.mjs?v=sa10';
  if (!out.includes(cmvAsset)) {
    out = out.replace(
      "  '/katu/katu-blueprints.mjs?v=sa10',",
      `  '/katu/katu-blueprints.mjs?v=sa10',\n  '${cmvAsset}',`,
    );
  }
  return out;
});
console.log('[SA-10] public/sw.js actualizado a v29 con katu-cmv-brain.mjs.');
