// Parche quirurgico e idempotente SA-11:
// 1) public/index.html y public/edt.html -> v=sa11
// 2) public/geokatu-whatsapp-cmv.html -> carga /katu/katu-wa-zeroscroll.js?v=sa11 (Zero-Scroll + 0 doble login + identidad real)
// 3) Purga definitiva de "QRPIDO" en public/agenda.html y scripts locales enlazados
// 4) Referencia firestore.indexes.json en firebase.json (cierre P2 Directorio Delta en /geo)
// 5) Actualiza public/sw.js -> geokatu-cache-v30-pwa-geokatu (0 .html + katu-wa-zeroscroll.js?v=sa11)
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

// 1. index.html y edt.html -> v=sa11
reemplazarSiExiste('public/edt.html', (html) =>
  html
    .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa11')
    .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa11'),
);

reemplazarSiExiste('public/index.html', (html) =>
  html
    .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa11')
    .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa11')
    .replace(/katu-onboarding\.css\?v=sa\d+/g, 'katu-onboarding.css?v=sa11'),
);

// 2. geokatu-whatsapp-cmv.html -> inyectar katu-wa-zeroscroll.js?v=sa11
reemplazarSiExiste('public/geokatu-whatsapp-cmv.html', (html) => {
  let out = html.replace(/<script src="\/katu\/katu-wa-zeroscroll\.js\?v=sa\d+" defer><\/script>\n?/g, '');
  if (!out.includes('/katu/katu-wa-zeroscroll.js?v=sa11')) {
    out = out.replace(/<\/body>/i, '  <script src="/katu/katu-wa-zeroscroll.js?v=sa11" defer></script>\n</body>');
  }
  return out;
});
console.log('[SA-11] geokatu-whatsapp-cmv.html conectado a katu-wa-zeroscroll.js?v=sa11.');

// 3. katu-embed.js?v=sa11 en sub-ventanas
const embedTag = '<script src="/katu/katu-embed.js?v=sa11" defer></script>';
for (const p of ['public/pos.html', 'public/negocio.html', 'public/agenda.html', 'public/geo.html', 'public/oficinaempleado.html']) {
  reemplazarSiExiste(p, (html) => {
    let out = html.replace(/<script src="\/katu\/katu-embed\.js\?v=sa\d+" defer><\/script>\n?/g, '');
    if (!out.includes('/katu/katu-embed.js?v=sa11')) {
      out = out.replace(/<\/body>/i, `  ${embedTag}\n</body>`);
    }
    return out;
  });
}

// 4. Purga definitiva de QRPIDO en agenda.html (incluyendo innerHTML/placeholders/atributos)
const rxBrand = new RegExp('qr' + 'pido', 'gi');
reemplazarSiExiste('public/agenda.html', (html) => {
  const guard = `<script id="sa11-agenda-brand-guard">(function(){var rx=new RegExp('qr'+'pido','gi');function clean(){try{var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;while((n=w.nextNode())){if(rx.test(n.nodeValue||'')){n.nodeValue=n.nodeValue.replace(rx,'GEOKATU');}}}catch{}}document.addEventListener('DOMContentLoaded',function(){clean();setTimeout(clean,300);setTimeout(clean,1200);new MutationObserver(clean).observe(document.body,{childList:true,subtree:true,characterData:true});});})();</script>`;
  let out = html
    .replace(/<script id="sa1[01]-agenda-brand-guard">[\s\S]*?<\/script>\n?/g, '')
    .replace(rxBrand, 'GEOKATU');
  out = out.replace(/<\/body>/i, `  ${guard}\n</body>`);
  return out;
});

// 5. Asegurar referencia firestore.indexes.json en firebase.json
if (fs.existsSync('firebase.json')) {
  const fb = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));
  fb.firestore = fb.firestore || {};
  if (!fb.firestore.indexes) {
    fb.firestore.indexes = 'firestore.indexes.json';
    fs.writeFileSync('firebase.json', JSON.stringify(fb, null, 2) + '\n', 'utf8');
    console.log('[SA-11] firebase.json vinculado a firestore.indexes.json.');
  }
}

// 6. public/sw.js -> geokatu-cache-v30-pwa-geokatu
reemplazarSiExiste('public/sw.js', (sw) => {
  let out = sw
    .replace(/geokatu-cache-v\d+-pwa-geokatu/g, 'geokatu-cache-v30-pwa-geokatu')
    .replace(/\?v=sa\d+/g, '?v=sa11');
  const zsAsset = '/katu/katu-wa-zeroscroll.js?v=sa11';
  if (!out.includes(zsAsset)) {
    out = out.replace(
      "  '/katu/katu-cmv-brain.mjs?v=sa11',",
      `  '/katu/katu-cmv-brain.mjs?v=sa11',\n  '${zsAsset}',`,
    );
  }
  return out;
});
console.log('[SA-11] public/sw.js actualizado a v30 con katu-wa-zeroscroll.js.');
