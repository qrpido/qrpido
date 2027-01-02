(function () {
  if (window.__GK14_CONC_INIT) return;
  window.__GK14_CONC_INIT = true;

  const LS_PAIS = 'gk14_conc_pais_v1';
  const PAISES = {
    CO: { code: 'CO', lbl: 'CO · COP', moneda: 'COP', monedas: ['COP'], lang: 'spa', locale: 'es-CO', dec: 0, sym: '$', hint: 'Nequi, Bancolombia, Daviplata, Bre-B, PSE' },
    US: { code: 'US', lbl: 'US · USD', moneda: 'USD', monedas: ['USD'], lang: 'eng', locale: 'en-US', dec: 2, sym: 'US$', hint: 'Zelle, Cash App, Venmo, Chase, BofA, ACH' },
    VE: { code: 'VE', lbl: 'VE · Bs/USD', moneda: 'VES', monedas: ['VES', 'USD'], lang: 'spa', locale: 'es-VE', dec: 2, sym: 'Bs.', hint: 'Pago Móvil, BDV, Banesco, Mercantil, Zelle, Binance' },
    BR: { code: 'BR', lbl: 'BR · BRL', moneda: 'BRL', monedas: ['BRL'], lang: 'por', locale: 'pt-BR', dec: 2, sym: 'R$', hint: 'PIX (E2E), Nubank, Itaú, Bradesco, BB, Caixa' },
    MX: { code: 'MX', lbl: 'MX · MXN', moneda: 'MXN', monedas: ['MXN'], lang: 'spa', locale: 'es-MX', dec: 2, sym: '$', hint: 'SPEI (Clave rastreo), BBVA, Banorte, Santander, OXXO' },
    AR: { code: 'AR', lbl: 'AR · ARS', moneda: 'ARS', monedas: ['ARS'], lang: 'spa', locale: 'es-AR', dec: 2, sym: '$', hint: 'Mercado Pago, MODO, Ualá, Brubank, Galicia, COELSA' },
    CL: { code: 'CL', lbl: 'CL · CLP', moneda: 'CLP', monedas: ['CLP'], lang: 'spa', locale: 'es-CL', dec: 0, sym: '$', hint: 'BancoEstado, CuentaRUT, B. Chile, Santander, BCI, Mach' },
  };
  const PAIS_ORDEN = ['CO', 'US', 'VE', 'BR', 'MX', 'AR', 'CL'];

  const PROVS_BY_PAIS = {
    CO: [['manual', 'Manual'], ['bancolombia_empresas', 'Bancolombia'], ['nequi_negocios', 'Nequi Negocios'], ['wompi_api', 'Wompi API'], ['webhook_erp', 'Webhook ERP']],
    US: [['manual', 'Manual'], ['stripe_us', 'Stripe US'], ['plaid_ach', 'Plaid / ACH'], ['mercury_us', 'Mercury'], ['webhook_erp', 'Webhook ERP']],
    VE: [['manual', 'Manual'], ['bdv_api', 'BDV API'], ['banesco_ve', 'Banesco'], ['bancamiga_ve', 'Bancamiga'], ['binance_pay', 'Binance Pay'], ['webhook_erp', 'Webhook ERP']],
    BR: [['manual', 'Manual'], ['pix_efi_openfinance', 'PIX OpenFinance'], ['mercadopago_br', 'Mercado Pago BR'], ['webhook_erp', 'Webhook ERP']],
    MX: [['manual', 'Manual'], ['spei_stp', 'STP SPEI'], ['mercadopago_mx', 'Mercado Pago MX'], ['conekta_mx', 'Conekta'], ['webhook_erp', 'Webhook ERP']],
    AR: [['manual', 'Manual'], ['mercadopago_ar', 'Mercado Pago AR'], ['modo_ar', 'MODO'], ['bind_coelsa_ar', 'BIND / COELSA'], ['webhook_erp', 'Webhook ERP']],
    CL: [['manual', 'Manual'], ['khipu_cl', 'Khipu'], ['fintoc_cl', 'Fintoc'], ['flow_cl', 'Flow'], ['mercadopago_cl', 'Mercado Pago CL'], ['webhook_erp', 'Webhook ERP']],
  };

  function leerPaisGuardado() {
    try {
      const p = String(localStorage.getItem(LS_PAIS) || 'CO').toUpperCase();
      return PAISES[p] ? p : 'CO';
    } catch (_) { return 'CO'; }
  }

  const st = {
    pais: leerPaisGuardado(),
    tickets: [],
    counts: { total: 0, pendientes: 0, aprobados: 0, alertas: 0, montoHoyCop: 0 },
    bancoConfig: { pais: 'CO', provider: 'manual', enabled: false, accountHint: '', hasSecret: false },
    filter: 'PENDIENTE_REVISION',
    q: '',
    page: 1,
    pageSize: 20,
    busy: false,
    ocrBusy: false,
    ocr: null,
    ocrRaw: '',
    showBankCfg: false,
    showTextBox: false,
    selProv: 'manual',
    user: null,
  };

  const SVG = {
    shield: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    scan: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>',
    bank: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3"/></svg>',
    ref: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',
    txt: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
  };

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function fmtMoneda(val, moneda) {
    const mon = String(moneda || 'COP').toUpperCase();
    const n = Number(val || 0);
    const meta = {
      COP: { sym: '$', loc: 'es-CO', dec: 0, suf: ' COP' },
      CLP: { sym: '$', loc: 'es-CL', dec: 0, suf: ' CLP' },
      USD: { sym: 'US$', loc: 'en-US', dec: 2, suf: '' },
      VES: { sym: 'Bs. ', loc: 'es-VE', dec: 2, suf: '' },
      BRL: { sym: 'R$ ', loc: 'pt-BR', dec: 2, suf: '' },
      MXN: { sym: '$', loc: 'es-MX', dec: 2, suf: ' MXN' },
      ARS: { sym: '$', loc: 'es-AR', dec: 2, suf: ' ARS' },
    }[mon] || { sym: '$', loc: 'es-CO', dec: 0, suf: '' };
    const num = n.toLocaleString(meta.loc, { minimumFractionDigits: meta.dec, maximumFractionDigits: meta.dec });
    return meta.sym + num + meta.suf;
  }

  function fmtFecha(ms) {
    if (!ms) return '';
    const d = new Date(Number(ms));
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit' })
      + ' ' + d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  }

  async function postApi(action, body) {
    const u = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (!u) throw new Error('Inicia sesión para gestionar conciliaciones.');
    const token = await u.getIdToken();
    const res = await fetch('/api/wa/v11/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || 'Error HTTP ' + res.status);
    return data;
  }

  function loadScriptOnce(src, globalName) {
    if (globalName && window[globalName]) return Promise.resolve(window[globalName]);
    return new Promise((resolve, reject) => {
      const ex = document.querySelector('script[data-gk-src="' + src + '"]');
      if (ex) {
        ex.addEventListener('load', () => resolve(window[globalName]));
        ex.addEventListener('error', () => reject(new Error('No se cargó ' + src)));
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.setAttribute('data-gk-src', src);
      s.onload = () => resolve(window[globalName]);
      s.onerror = () => reject(new Error('No se cargó ' + src));
      document.head.appendChild(s);
    });
  }

  async function sha256File(file) {
    try {
      if (!window.crypto || !crypto.subtle) return '';
      const buf = await file.arrayBuffer();
      const dig = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(dig)).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (_) { return ''; }
  }

  async function preprocesarImagenCanvas(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => rej(new Error('Imagen inválida'));
        i.src = url;
      });
      const maxW = 1350;
      const scale = img.width > maxW ? maxW / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const id = ctx.getImageData(0, 0, w, h);
      const d = id.data;
      let lumSum = 0;
      for (let i = 0; i < d.length; i += 4) {
        lumSum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      }
      const darkBg = (lumSum / Math.max(1, w * h)) < 118;
      const contrast = 1.45;
      for (let i = 0; i < d.length; i += 4) {
        let g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        if (darkBg) g = 255 - g;
        g = (g - 128) * contrast + 128;
        g = g < 0 ? 0 : (g > 255 ? 255 : g);
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      ctx.putImageData(id, 0, 0);
      return cv;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function intentarLeerQr(file) {
    try {
      const Cls = await loadScriptOnce('/html5-qrcode.min.js', 'Html5Qrcode');
      if (!Cls) return '';
      let host = document.getElementById('gkc-qr-tmp');
      if (!host) {
        host = document.createElement('div');
        host.id = 'gkc-qr-tmp';
        host.hidden = true;
        document.body.appendChild(host);
      }
      const scanner = new Cls('gkc-qr-tmp');
      try {
        const res = await scanner.scanFile(file, false);
        return String(res || '').trim();
      } finally {
        try { scanner.clear(); } catch (_) {}
      }
    } catch (_) { return ''; }
  }

  async function ejecutarOcrLocal(canvas, lang, onProg) {
    const Tess = await loadScriptOnce('/lib/ocr/tesseract.min.js', 'Tesseract');
    if (!Tess || typeof Tess.createWorker !== 'function') {
      throw new Error('Motor OCR local no disponible.');
    }
    const useLang = ['spa', 'eng', 'por'].includes(lang) ? lang : 'spa';
    const worker = await Tess.createWorker(useLang, 1, {
      workerPath: '/lib/ocr/worker.min.js',
      corePath: '/lib/ocr',
      langPath: '/lib/ocr',
      workerBlobURL: false,
      cacheMethod: 'none',
      logger: (m) => {
        if (onProg && m && typeof m.progress === 'number') onProg(Math.round(m.progress * 100));
      },
    });
    try {
      const ret = await worker.recognize(canvas);
      return String(ret?.data?.text || '').trim();
    } finally {
      await worker.terminate().catch(() => {});
    }
  }

  function parsearMontoPorPais(raw, pais, moneda) {
    const s0 = String(raw || '').trim().replace(/\s+/g, '');
    if (!s0) return 0;
    const isInt = moneda === 'COP' || moneda === 'CLP';
    if (isInt) {
      const s = s0.replace(/(?:[.,]\d{2})$/, '').replace(/[^\d]/g, '');
      const n = Number(s);
      return Number.isFinite(n) && n >= 100 && n <= 900000000 ? Math.round(n) : 0;
    }
    let norm = s0.replace(/[^\d.,]/g, '');
    const commaDec = (pais === 'BR' || pais === 'AR' || (pais === 'VE' && moneda === 'VES'));
    const hasDot = norm.includes('.');
    const hasCom = norm.includes(',');
    if (hasDot && hasCom) {
      if (norm.lastIndexOf(',') > norm.lastIndexOf('.')) {
        norm = norm.replace(/\./g, '').replace(',', '.');
      } else {
        norm = norm.replace(/,/g, '');
      }
    } else if (hasCom) {
      if (/,\d{1,2}$/.test(norm)) norm = norm.replace(',', '.');
      else norm = norm.replace(/,/g, '');
    } else if (hasDot) {
      if (/\.\d{3}(?:\.\d{3})*$/.test(norm) && commaDec) norm = norm.replace(/\./g, '');
    }
    const n = Number(norm);
    return Number.isFinite(n) && n > 0 && n <= 900000000 ? Math.round(n * 100) / 100 : 0;
  }

  function parsearVoucherMultiPais(textoRaw, paisHint) {
    const flat = String(textoRaw || '').replace(/\s+/g, ' ').trim();
    let pais = PAISES[paisHint] ? paisHint : 'CO';

    const rules = [
      // Brasil (BRL)
      ['BR', 'PIX', /\bpix\b|e2eid|chave\s+pix|comprovante\s+de\s+transfer[eê]ncia/i],
      ['BR', 'Nubank', /\bnubank\b|\bnu\s+pagamentos\b/i],
      ['BR', 'Itaú', /\bita[uú]\b/i],
      ['BR', 'Bradesco', /\bbradesco\b/i],
      ['BR', 'Banco do Brasil', /\bbanco\s+do\s+brasil\b/i],
      ['BR', 'Caixa', /\bcaixa\s+econ[oô]mica\b|\bcaixa\s+tem\b/i],
      ['BR', 'Inter', /\bbanco\s+inter\b/i],
      // Estados Unidos (USD)
      ['US', 'Zelle', /\bzelle\b/i],
      ['US', 'Cash App', /\bcash\s*app\b/i],
      ['US', 'Venmo', /\bvenmo\b/i],
      ['US', 'Chase', /\bchase\b|jpmorgan/i],
      ['US', 'Bank of America', /\bbank\s+of\s+america\b|\bbofa\b/i],
      ['US', 'Wells Fargo', /\bwells\s+fargo\b/i],
      ['US', 'ACH / Wire', /\bach\b|\bwire\s+transfer\b|\bimad\b/i],
      // Venezuela (VES / USD)
      ['VE', 'Pago Móvil', /\bpago\s+m[oó]vil\b|\bc2p\b/i],
      ['VE', 'BDV', /\bbanco\s+de\s+venezuela\b|\bbdv\b/i],
      ['VE', 'Banesco', /\bbanesco\b/i],
      ['VE', 'Mercantil', /\bmercantil\b/i],
      ['VE', 'Bancamiga', /\bbancamiga\b/i],
      ['VE', 'BBVA Provincial', /\bprovincial\b/i],
      ['VE', 'BNC', /\bbnc\b|banco\s+nacional\s+de\s+cr[eé]dito/i],
      ['VE', 'Binance Pay', /\bbinance\s*pay\b|\busdt\b/i],
      // México (MXN)
      ['MX', 'SPEI', /\bspei\b|clave\s+de\s+rastreo|\bcodi\b|\bdimo\b/i],
      ['MX', 'Banorte', /\bbanorte\b/i],
      ['MX', 'Citibanamex', /\bcitibanamex\b|\bbanamex\b/i],
      ['MX', 'OXXO / Spin', /\boxxo\b|\bspin\s+by\s+oxxo\b/i],
      ['MX', 'BBVA MX', /\bbbva\s+m[eé]xico\b|\bbbva\b(?=.*\b(?:mxn|spei|rastreo|clabe)\b)/i],
      // Argentina (ARS)
      ['AR', 'MODO', /\bmodo\b(?=.*\b(?:cbu|cvu|alias|coelsa|ars|transferencia|comprobante)\b)/i],
      ['AR', 'Mercado Pago', /\bmercado\s*pago\b(?=.*\b(?:cvu|cbu|coelsa|cuit|cuil|ars|alias)\b)/i],
      ['AR', 'Ualá', /\bual[aá]\b/i],
      ['AR', 'Brubank', /\bbrubank\b/i],
      ['AR', 'Banco Galicia', /\bgalicia\b/i],
      ['AR', 'Banco Nación', /\bbanco\s+naci[oó]n\b|\bbna\b/i],
      ['AR', 'Cuenta DNI', /\bcuenta\s+dni\b/i],
      ['AR', 'Personal Pay', /\bpersonal\s+pay\b/i],
      ['AR', 'Naranja X', /\bnaranja\s*x\b/i],
      ['AR', 'Transferencia CBU/CVU', /\bcoelsa\b|\bcvu\b|\bcbu\b|\bcuit\b|\bcuil\b/i],
      // Chile (CLP)
      ['CL', 'BancoEstado', /\bbanco\s*estado\b|\bcuenta\s*rut\b/i],
      ['CL', 'Banco de Chile', /\bbanco\s+de\s+chile\b|\bfan\b(?=.*\b(?:rut|clp|chile)\b)/i],
      ['CL', 'BCI', /\bbci\b|\bmach\b/i],
      ['CL', 'Tenpo', /\btenpo\b/i],
      ['CL', 'Banco Falabella', /\bfalabella\b/i],
      ['CL', 'Khipu / Webpay', /\bkhipu\b|\bwebpay\b|\btransbank\b|\bflow\.cl\b/i],
      ['CL', 'Transferencia Chile', /\brut\b(?=.*\b(?:clp|operaci[oó]n|comprobante|banco|transferencia)\b)/i],
      // Colombia (COP)
      ['CO', 'Nequi', /\bnequi\b/i],
      ['CO', 'Bancolombia', /\bbancolombia\b/i],
      ['CO', 'Daviplata', /\bdaviplata\b|\bdavivienda\b/i],
      ['CO', 'Bre-B', /\bbre[\-\s]?b\b/i],
      ['CO', 'Transfiya', /\btransfiya\b/i],
      ['CO', 'Wompi', /\bwompi\b/i],
      ['CO', 'PSE', /\bpse\b|\bcus\b/i],
    ];

    let banco = '';
    for (const [pCode, bName, re] of rules) {
      if (re.test(flat)) {
        banco = bName;
        if (!(pais === 'VE' && (bName === 'Zelle' || bName === 'Binance Pay'))) {
          pais = pCode;
        }
        break;
      }
    }
    if (!banco) {
      if (/\bsantander\b/i.test(flat)) banco = 'Santander';
      else if (/\bbbva\b/i.test(flat)) banco = 'BBVA';
      else if (/\bscotiabank\b/i.test(flat)) banco = 'Scotiabank';
      else if (/\bmercado\s*pago\b/i.test(flat)) banco = 'Mercado Pago';
    }

    let moneda = PAISES[pais].moneda;
    if (/\b(?:r\$|brl)\b/i.test(flat)) { moneda = 'BRL'; pais = 'BR'; }
    else if (/\b(?:bs\.?d?|ves|bol[ií]vares)\b/i.test(flat)) { moneda = 'VES'; pais = 'VE'; }
    else if (/\b(?:mxn|pesos\s+mexicanos)\b/i.test(flat)) { moneda = 'MXN'; pais = 'MX'; }
    else if (/\b(?:ars|pesos\s+argentinos)\b/i.test(flat)) { moneda = 'ARS'; pais = 'AR'; }
    else if (/\b(?:clp|pesos\s+chilenos)\b/i.test(flat)) { moneda = 'CLP'; pais = 'CL'; }
    else if (/\b(?:cop|pesos\s+colombianos)\b/i.test(flat)) { moneda = 'COP'; pais = 'CO'; }
    else if (/\b(?:usd|us\$|usdt|dollars?)\b/i.test(flat)) {
      moneda = 'USD';
      if (pais !== 'VE') pais = 'US';
    } else if (pais === 'VE' && (banco === 'Zelle' || banco === 'Binance Pay')) {
      moneda = 'USD';
    }

    const numPat = '([\\d]{1,3}(?:[.,\\s]\\d{3})+(?:[.,]\\d{1,2})?|\\d{1,9}(?:[.,]\\d{2})?)';
    let monto = 0;
    const mCtx = flat.match(new RegExp(
      '(?:valor|monto|importe|cu[aá]nto|enviaste|pagaste|total|transferencia|pagado|recibiste|amount|sent|paid|you\\s+sent|transferiste|enviaste|valor\\s+do\\s+pix|valor\\s+transferido)[^\\d$RBs]{0,24}(?:r\\$|us\\$|bs\\.?d?|\\$|cop|usd|mxn|ars|clp|brl|ves)?\\s*' + numPat, 'i'
    ));
    if (mCtx) monto = parsearMontoPorPais(mCtx[1], pais, moneda);
    if (!monto) {
      const mSym = flat.match(new RegExp('(?:r\\$|us\\$|bs\\.?d?|\\$|cop|usd|mxn|ars|clp|brl|ves)\\s*' + numPat, 'i'));
      if (mSym) monto = parsearMontoPorPais(mSym[1], pais, moneda);
    }
    if (!monto) {
      const all = flat.match(/\b\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?\b/g) || [];
      for (const c of all) {
        const v = parsearMontoPorPais(c, pais, moneda);
        if (v > monto) monto = v;
      }
    }

    let referencia = '';
    if (pais === 'BR') {
      const mE2e = flat.match(/\b(E[0-9A-Z]{24,35})\b/);
      if (mE2e) referencia = mE2e[1];
    }
    if (!referencia && pais === 'MX') {
      const mSpei = flat.match(/clave\s+de\s+rastreo\s*(?::|#|-)?\s*([A-Z0-9\-]{10,34})/i);
      if (mSpei) referencia = mSpei[1].toUpperCase();
    }
    if (!referencia && pais === 'AR') {
      const mCoe = flat.match(/(?:coelsa(?:\s+id)?|c[oó]digo\s+de\s+identificaci[oó]n)\s*(?::|#|-)?\s*([A-Z0-9]{14,26})/i);
      if (mCoe) referencia = mCoe[1].toUpperCase();
    }
    if (!referencia) {
      const refRe = /(?:clave\s+de\s+rastreo|id\s+da\s+transa[cç][aã]o|confirmation(?:\s+number|\s*#)?|transaction\s*(?:id|number|#)|trace\s*(?:id|number|#)|imad|n[úu]mero\s+de\s+operaci[oó]n|nro\.?\s*(?:de\s+)?(?:operaci[oó]n|comprobante)|n[°º]\s*(?:de\s+)?(?:operaci[oó]n|comprobante)|referencia|ref\.?|comprobante|folio|secuencia|cus|aprobaci[oó]n|autorizaci[oó]n|operaci[oó]n|order\s*id)\s*(?:no\.?|n[°º\.]|#|:|-)?\s*([A-Z0-9\-]{5,34})/i;
      const mRef = flat.match(refRe);
      if (mRef) referencia = String(mRef[1] || '').toUpperCase().replace(/[^A-Z0-9\-]/g, '');
    }
    if (!referencia && pais === 'CO') {
      const mNeq = flat.match(/\b(M\d{6,12})\b/i);
      if (mNeq) referencia = mNeq[1].toUpperCase();
    }
    if (!referencia) {
      const mNum = flat.match(/\b(\d{8,14})\b/);
      if (mNum && parsearMontoPorPais(mNum[1], pais, moneda) !== monto) referencia = mNum[1];
    }

    let fecha = '';
    const mF1 = flat.match(/\b(\d{1,2}\s*(?:de\s+)?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec|fev|mai|out)[a-z]*\.?\s*(?:de\s+)?20\d{2})\b/i);
    const mF2 = flat.match(/\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+20\d{2})\b/i);
    const mF3 = flat.match(/\b(\d{1,2}[\/\-]\d{1,2}[\/\-]20\d{2}|20\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2})\b/);
    fecha = (mF1 && mF1[1]) || (mF2 && mF2[1]) || (mF3 && mF3[1]) || '';

    return { pais, moneda, banco, referencia, monto, fecha };
  }

  window.__GK14_PARSE_VOUCHER = parsearVoucherMultiPais;

  function setMsg(txt, tone) {
    const n = document.getElementById('gkc-status');
    if (!n) return;
    n.textContent = txt || '';
    n.className = 'gkc-status' + (tone ? ' is-' + tone : '');
  }

  async function cargarCola(silent) {
    if (!st.user) return;
    if (!silent) setMsg('Actualizando cola de conciliación…');
    try {
      const d = await postApi('tickets-conciliacion', {});
      st.tickets = Array.isArray(d.tickets) ? d.tickets : [];
      st.counts = d.counts || { total: st.tickets.length, pendientes: 0, aprobados: 0, alertas: 0, montoHoyCop: 0 };
      if (d.bancoConfig) {
        st.bancoConfig = d.bancoConfig;
        if (d.bancoConfig.pais && PAISES[d.bancoConfig.pais] && !localStorage.getItem(LS_PAIS)) {
          st.pais = d.bancoConfig.pais;
        }
        st.selProv = d.bancoConfig.provider || 'manual';
      }
      renderTodo();
      if (!silent) {
        setMsg(st.counts.pendientes
          ? st.counts.pendientes + ' comprobante(s) esperando verificación bancaria.'
          : 'Cola al día. Sin pagos pendientes por revisar.');
      }
    } catch (e) {
      if (!silent) setMsg('Error al cargar cola: ' + e.message, 'err');
    }
  }

  function renderProvChips() {
    const box = document.getElementById('gkc-prov-chips');
    if (!box) return;
    const list = PROVS_BY_PAIS[st.pais] || PROVS_BY_PAIS.CO;
    if (!list.some((x) => x[0] === st.selProv)) st.selProv = 'manual';
    box.replaceChildren();
    for (const [id, lbl] of list) {
      const b = el('button', 'v-chip' + (st.selProv === id ? ' is-active' : ''), lbl);
      b.type = 'button';
      b.onclick = () => { st.selProv = id; renderProvChips(); };
      box.append(b);
    }
  }

  function renderTodo() {
    const root = document.getElementById('gkc-root');
    if (!root) return;
    const pCfg = PAISES[st.pais] || PAISES.CO;

    const kPend = document.getElementById('gkc-k-pend');
    const kHoy = document.getElementById('gkc-k-hoy');
    const kAl = document.getElementById('gkc-k-al');
    if (kPend) kPend.textContent = String(st.counts.pendientes || 0);
    if (kHoy) kHoy.textContent = fmtMoneda(st.counts.montoHoyCop || 0, 'COP');
    if (kAl) kAl.textContent = String(st.counts.alertas || 0);

    const bBadge = document.getElementById('gkc-bank-badge');
    if (bBadge) {
      const allP = Object.values(PROVS_BY_PAIS).flat();
      const pLbl = (allP.find((x) => x[0] === st.bancoConfig.provider) || ['', 'Manual'])[1];
      bBadge.textContent = st.bancoConfig.enabled
        ? ((st.bancoConfig.pais || st.pais) + ' · ' + pLbl)
        : (st.pais + ' · ' + pLbl);
      bBadge.className = 'gkc-bank-pill' + (st.bancoConfig.enabled ? ' is-on' : '');
    }

    const hintEl = document.getElementById('gkc-pais-hint');
    if (hintEl) hintEl.textContent = pCfg.hint + ' · OCR: ' + pCfg.lang.toUpperCase();

    root.querySelectorAll('[data-gkcpais]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-gkcpais') === st.pais);
    });
    root.querySelectorAll('[data-gkcf]').forEach((b) => {
      b.classList.toggle('is-active', (b.getAttribute('data-gkcf') || '') === st.filter);
    });
    root.querySelectorAll('[data-gkck]').forEach((b) => {
      b.classList.toggle('is-selected', (b.getAttribute('data-gkck') || '') === st.filter);
    });

    const bPanel = document.getElementById('gkc-bank-panel');
    if (bPanel) {
      bPanel.hidden = !st.showBankCfg;
      if (st.showBankCfg) renderProvChips();
      const hintInp = document.getElementById('gkc-bank-hint');
      if (hintInp && !hintInp.value && st.bancoConfig.accountHint) hintInp.value = st.bancoConfig.accountHint;
    }

    const txtBox = document.getElementById('gkc-txt-box');
    if (txtBox) txtBox.hidden = !st.showTextBox;

    renderOcrCard();
    renderLista();
  }

  function renderOcrCard() {
    const box = document.getElementById('gkc-ocr-res');
    if (!box) return;
    box.replaceChildren();
    if (!st.ocr) { box.hidden = true; return; }
    box.hidden = false;
    const o = st.ocr;

    const head = el('div', 'gkc-ocr-hd');
    head.append(
      el('strong', '', 'Comprobante leído (' + (o.pais || st.pais) + ' · ' + (o.moneda || 'COP') + ')'),
      el('span', 'gkc-mini-tag', o.origen === 'qr_local' ? 'QR local' : (o.origen === 'texto_pegado' ? 'Texto' : 'OCR local $0'))
    );
    box.append(head);

    if (o.duplicate) {
      box.append(el('div', 'gkc-dup-alert',
        'ALERTA ANTIFRAUDE: este comprobante ya fue registrado en el ticket '
        + (o.duplicateTicketId || 'anterior') + '. Verifica tu extracto bancario antes de aprobar.'));
    }

    const monBar = el('div', 'gkc-mon-chips');
    for (const m of ['COP', 'USD', 'VES', 'BRL', 'MXN', 'ARS', 'CLP']) {
      const mb = el('button', 'v-chip' + (o.moneda === m ? ' is-active' : ''), m);
      mb.type = 'button';
      mb.onclick = () => { st.ocr.moneda = m; renderOcrCard(); };
      monBar.append(mb);
    }
    box.append(monBar);

    const fields = el('div', 'gkc-ocr-grid');
    const mkInp = (lbl, id, val, type, step) => {
      const w = el('label', 'gkc-fld');
      w.append(el('span', '', lbl));
      const inp = document.createElement('input');
      inp.type = type || 'text';
      if (step) inp.step = step;
      inp.id = id;
      inp.value = val || '';
      inp.className = 'gkc-inp';
      w.append(inp);
      return w;
    };
    const decStep = (o.moneda === 'COP' || o.moneda === 'CLP') ? '1' : '0.01';
    fields.append(
      mkInp('Banco / Riel', 'gkc-o-banco', o.banco, 'text'),
      mkInp('Ref / Rastreo / E2E / COELSA', 'gkc-o-ref', o.referencia, 'text'),
      mkInp('Monto (' + (o.moneda || 'COP') + ')', 'gkc-o-monto', o.monto ? String(o.monto) : '', 'number', decStep),
      mkInp('Fecha detectada', 'gkc-o-fecha', o.fecha, 'text')
    );
    box.append(fields);

    const matchTxt = o.matchedTicketId
      ? ('Coincide con ticket pendiente: ' + o.matchedTicketId)
      : 'Sin cruce automático por referencia/monto todavía. Puedes guardar o buscar abajo.';
    box.append(el('p', 'gkc-ocr-note', (o.bankCheck && o.bankCheck.message) ? o.bankCheck.message : matchTxt));

    const acts = el('div', 'gkc-ocr-acts');
    const bCross = el('button', 'btn-primary btn-xs', 'Cruzar y verificar duplicado');
    bCross.type = 'button';
    bCross.disabled = st.busy;
    bCross.onclick = async () => {
      const payload = {
        pais: o.pais || st.pais,
        moneda: o.moneda || PAISES[st.pais].moneda,
        banco: (document.getElementById('gkc-o-banco')?.value || '').trim(),
        referencia: (document.getElementById('gkc-o-ref')?.value || '').trim().toUpperCase(),
        monto: Number(document.getElementById('gkc-o-monto')?.value || 0),
        fecha: (document.getElementById('gkc-o-fecha')?.value || '').trim(),
        origen: o.origen || 'ocr_local',
        receiptHash: o.receiptHash || '',
      };
      st.busy = true;
      setMsg('Verificando hash antiduplicados y cruzando con cola…');
      try {
        const r = await postApi('registrar-voucher-ocr', payload);
        st.ocr = {
          ...payload,
          receiptHash: r.receiptHash || payload.receiptHash,
          duplicate: r.duplicate === true,
          duplicateTicketId: r.duplicateTicketId || '',
          matchedTicketId: r.matchedTicketId || '',
          bankCheck: r.bankCheck || null,
        };
        if (r.duplicate) {
          setMsg('Comprobante duplicado detectado (' + r.duplicateTicketId + ').', 'err');
        } else if (r.matchedTicketId) {
          setMsg('Datos vinculados al ticket ' + r.matchedTicketId + '. Confirma el ingreso real para cerrar.', 'ok');
          st.q = r.matchedTicketId;
          const sq = document.getElementById('gkc-search');
          if (sq) sq.value = r.matchedTicketId;
          await cargarCola(true);
        } else {
          setMsg('Extracto validado sin duplicados (' + payload.pais + ' / ' + payload.moneda + ').', 'ok');
        }
        renderTodo();
      } catch (e) {
        setMsg('Error al cruzar comprobante: ' + e.message, 'err');
      } finally {
        st.busy = false;
      }
    };

    const bClr = el('button', 'btn-ghost btn-xs', 'Limpiar');
    bClr.type = 'button';
    bClr.onclick = () => { st.ocr = null; st.ocrRaw = ''; renderOcrCard(); };
    acts.append(bCross, bClr);
    box.append(acts);
  }

  function renderLista() {
    const list = document.getElementById('gkc-list');
    if (!list) return;
    list.replaceChildren();

    const q = st.q.trim().toLowerCase();
    const rows = st.tickets.filter((tk) => {
      if (st.filter === 'PENDIENTE_REVISION' && tk.status !== 'PENDIENTE_REVISION') return false;
      if (st.filter === 'APROBADO_CONCILIADO' && tk.status !== 'APROBADO_CONCILIADO') return false;
      if (st.filter === 'ALERTAS' && (tk.status === 'PENDIENTE_REVISION' || tk.status === 'APROBADO_CONCILIADO')) return false;
      if (q) {
        const hay = [
          tk.ticket_id, tk.id, tk.order_id, tk.reference_code, tk.country, tk.currency,
          tk.bank_entity, String(tk.amount_value ?? tk.amount_cop ?? ''), tk.status,
          tk.ocr_data && tk.ocr_data.referencia,
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / st.pageSize));
    if (st.page > pages) st.page = pages;
    const ini = (st.page - 1) * st.pageSize;
    const slice = rows.slice(ini, ini + st.pageSize);

    const pInfo = document.getElementById('gkc-pag-info');
    const pNum = document.getElementById('gkc-pag-num');
    const pPrev = document.getElementById('gkc-pag-prev');
    const pNext = document.getElementById('gkc-pag-next');
    if (pInfo) pInfo.textContent = total ? (ini + 1) + '–' + Math.min(ini + slice.length, total) + ' de ' + total : '0 tickets';
    if (pNum) pNum.textContent = st.page + ' / ' + pages;
    if (pPrev) pPrev.disabled = st.page <= 1;
    if (pNext) pNext.disabled = st.page >= pages;

    if (!slice.length) {
      list.append(el('div', 'gki-empty',
        st.tickets.length ? 'Sin comprobantes para este filtro.' : 'Aún no hay tickets de conciliación. Cuando un cliente envíe un comprobante por WhatsApp aparecerá aquí.'));
      return;
    }

    for (const tk of slice) {
      const id = tk.ticket_id || tk.id;
      const mon = String(tk.currency || (tk.ocr_data && tk.ocr_data.moneda) || 'COP').toUpperCase();
      const val = tk.monto_recibido_valor ?? tk.monto_recibido_cop ?? tk.amount_value ?? tk.amount_cop ?? 0;

      const card = el('div', 'gkc-row' + (st.ocr && st.ocr.matchedTicketId === id ? ' is-match' : ''));
      const top = el('div', 'gkc-row-top');
      const left = el('div', 'gkc-row-id');
      left.append(
        el('strong', '', id),
        el('span', 'gkc-row-ord', (tk.order_id ? 'Orden ' + tk.order_id + ' · ' : '') + fmtFecha(tk.creado_en_ms))
      );
      const pillCls = tk.status === 'APROBADO_CONCILIADO'
        ? 'gkc-pill is-ok'
        : (tk.status === 'PENDIENTE_REVISION' ? 'gkc-pill is-pend' : 'gkc-pill is-warn');
      const pillTxt = tk.status === 'APROBADO_CONCILIADO'
        ? 'Conciliado'
        : (tk.status === 'PENDIENTE_REVISION' ? 'Por verificar' : (tk.status === 'DIFERENCIA_MONTO' ? 'Diferencia' : 'Rechazado'));
      top.append(left, el('span', pillCls, pillTxt));
      card.append(top);

      const meta = el('div', 'gkc-row-meta');
      meta.append(
        el('span', 'gkc-amt', fmtMoneda(val, mon)),
        el('span', 'gkc-tag', (tk.country ? tk.country + ' · ' : '') + (tk.bank_entity || 'Banco por definir')),
        el('span', 'gkc-tag', 'Ref: ' + (tk.reference_code || 'Sin ref'))
      );
      if (tk.ocr_data && tk.ocr_data.extraido_en_ms) {
        meta.append(el('span', 'gkc-tag is-ocr', 'OCR listo · validar banco'));
      }
      card.append(meta);

      if (tk.receipt_hash) {
        card.append(el('p', 'gkc-hash', 'Huella SHA-256: ' + String(tk.receipt_hash).slice(0, 16) + '…'));
      }

      if (tk.status === 'PENDIENTE_REVISION') {
        const form = el('div', 'gkc-res-form');
        const inpM = el('input', 'gkc-inp');
        inpM.type = 'number';
        inpM.step = (mon === 'COP' || mon === 'CLP') ? '1' : '0.01';
        inpM.placeholder = 'Monto real (' + mon + ')';
        inpM.value = val ? String(val) : '';
        const inpTx = el('input', 'gkc-inp');
        inpTx.type = 'text';
        inpTx.placeholder = 'Ref bancaria / nota';
        inpTx.value = tk.reference_code || '';

        const resolver = async (nuevoEstado) => {
          if (st.busy) return;
          st.busy = true;
          setMsg('Aplicando ' + nuevoEstado + ' en ' + id + '…');
          try {
            await postApi('resolver-ticket', {
              ticketId: id,
              estado: nuevoEstado,
              moneda: mon,
              montoRecibido: inpM.value ? Number(inpM.value) : undefined,
              txExterno: inpTx.value.trim(),
              nota: inpTx.value.trim(),
            });
            setMsg('Ticket ' + id + ' actualizado. WhatsApp notificará al cliente.', 'ok');
            await cargarCola(true);
          } catch (e) {
            setMsg('No se pudo actualizar: ' + e.message, 'err');
          } finally {
            st.busy = false;
          }
        };

        const acts = el('div', 'gkc-res-acts');
        const bOk = el('button', 'gkc-b is-ok', 'Confirmar ingreso');
        bOk.type = 'button';
        bOk.onclick = () => resolver('APROBADO_CONCILIADO');

        const bDif = el('button', 'gkc-b is-warn', 'Diferencia');
        bDif.type = 'button';
        bDif.onclick = () => resolver('DIFERENCIA_MONTO');

        const bRej = el('button', 'gkc-b is-rej', 'Rechazar');
        bRej.type = 'button';
        bRej.onclick = () => resolver('RECHAZADO_SIN_FONDO');

        acts.append(bOk, bDif, bRej);
        form.append(inpM, inpTx, acts);
        card.append(form);
      } else if (tk.resolution_note || tk.tx_externo) {
        card.append(el('p', 'gkc-hash', 'Soporte: ' + (tk.tx_externo || tk.resolution_note)));
      }

      list.append(card);
    }
  }

  async function procesarArchivoVoucher(file) {
    if (!file || st.ocrBusy) return;
    st.ocrBusy = true;
    const pCfg = PAISES[st.pais] || PAISES.CO;
    setMsg('Preprocesando comprobante (' + pCfg.code + ' · ' + pCfg.lang.toUpperCase() + ')…');
    try {
      const receiptHash = await sha256File(file);
      const qrText = await intentarLeerQr(file);
      let texto = '';
      let origen = 'ocr_local';
      if (qrText) {
        texto = qrText;
        origen = 'qr_local';
        setMsg('Código QR detectado en local. Ordenando datos…');
      } else {
        const cv = await preprocesarImagenCanvas(file);
        texto = await ejecutarOcrLocal(cv, pCfg.lang, (pct) => {
          setMsg('Leyendo comprobante offline (' + pCfg.lang.toUpperCase() + '): ' + pct + '%');
        });
        cv.width = 1;
        cv.height = 1;
      }
      st.ocrRaw = texto;
      const parsed = parsearVoucherMultiPais(texto, st.pais);
      st.ocr = { ...parsed, origen, receiptHash, duplicate: false, matchedTicketId: '' };
      renderOcrCard();
      setMsg(parsed.monto || parsed.referencia
        ? 'Lectura local lista (' + parsed.pais + ' / ' + parsed.moneda + ' · worker liberado). Pulsa "Cruzar y verificar duplicado".'
        : 'Imagen procesada, pero el texto salió borroso. Completa los campos o pega el texto del comprobante.', 'ok');
    } catch (e) {
      setMsg('Error en lectura local: ' + e.message, 'err');
    } finally {
      st.ocrBusy = false;
    }
  }

  function montar() {
    const root = document.getElementById('gkc-root');
    if (!root || root.dataset.mounted === '1') return;
    root.dataset.mounted = '1';

    root.innerHTML =
      '<div class="gkc-top">'
        + '<div class="gkc-title-wrap">'
          + '<span class="gkc-brand"><b class="gki-geo">GEO</b><b class="gki-katu">KATU</b> · Conciliación Multi-País</span>'
          + '<span class="gkc-bank-pill" id="gkc-bank-badge">CO · Manual</span>'
        + '</div>'
        + '<div class="gkc-top-btns">'
          + '<button type="button" class="gki-btn-ico" id="gkc-btn-bank">' + SVG.bank + '<span>API Banco</span></button>'
          + '<button type="button" class="gki-btn-ico gki-btn-sq" id="gkc-btn-ref" title="Actualizar cola" aria-label="Actualizar cola">' + SVG.ref + '</button>'
        + '</div>'
      + '</div>'
      + '<div class="gkc-pais-bar" role="group" aria-label="País del comprobante">'
        + PAIS_ORDEN.map((c) => '<button type="button" class="v-chip" data-gkcpais="' + c + '">' + PAISES[c].lbl + '</button>').join('')
      + '</div>'
      + '<p class="gkc-pais-hint" id="gkc-pais-hint"></p>'
      + '<div class="gkc-kpis">'
        + '<button type="button" class="gkc-kpi is-pend is-selected" data-gkck="PENDIENTE_REVISION"><strong id="gkc-k-pend">0</strong><span>Por verificar</span></button>'
        + '<button type="button" class="gkc-kpi is-ok" data-gkck="APROBADO_CONCILIADO"><strong id="gkc-k-hoy">$0</strong><span>Conciliados 24 h</span></button>'
        + '<button type="button" class="gkc-kpi is-al" data-gkck="ALERTAS"><strong id="gkc-k-al">0</strong><span>Alertas</span></button>'
      + '</div>'
      + '<div class="gkc-bank-panel" id="gkc-bank-panel" hidden>'
        + '<div class="gkc-sub-hd">' + SVG.shield + ' <b>Conector Cuenta Empresa (verificación real de fondos)</b></div>'
        + '<p class="gkc-help">El OCR local lee y ordena el comprobante a $0; la confirmación automática de dinero se cruza contra el proveedor bancario de tu país.</p>'
        + '<div class="gkc-prov-chips" id="gkc-prov-chips"></div>'
        + '<div class="gkc-bank-flds">'
          + '<input type="text" id="gkc-bank-hint" class="gkc-inp" placeholder="Cuenta, Alias, CLABE, CBU/CVU o RUT (referencia)" maxlength="64" />'
          + '<input type="password" id="gkc-bank-sec" class="gkc-inp" placeholder="Token / Client Secret API empresa (cifrado en bóveda)" maxlength="256" autocomplete="off" />'
          + '<button type="button" class="btn-primary btn-xs" id="gkc-bank-save">Guardar conector</button>'
        + '</div>'
      + '</div>'
      + '<div class="gkc-scanner">'
        + '<div class="gkc-scan-head">'
          + '<span><b>Lector Local Multi-País</b> · QR + OCR offline ($0 IA)</span>'
          + '<div class="gkc-scan-btns">'
            + '<button type="button" class="gkc-scan-btn is-main" id="gkc-btn-file">' + SVG.scan + '<span>Leer pantallazo</span></button>'
            + '<button type="button" class="gkc-scan-btn" id="gkc-btn-txt">' + SVG.txt + '<span>Pegar texto</span></button>'
            + '<input type="file" id="gkc-file-inp" accept="image/*" hidden />'
          + '</div>'
        + '</div>'
        + '<div class="gkc-txt-box" id="gkc-txt-box" hidden>'
          + '<textarea id="gkc-paste-ta" class="gkc-ta" rows="3" placeholder="Pega aquí el comprobante (Nequi, Zelle, Pago Móvil, PIX, SPEI, Mercado Pago, BancoEstado…)"></textarea>'
          + '<button type="button" class="btn-secondary btn-xs" id="gkc-parse-txt">Ordenar datos ahora</button>'
        + '</div>'
        + '<div class="gkc-ocr-res" id="gkc-ocr-res" hidden></div>'
      + '</div>'
      + '<p class="gkc-status" id="gkc-status" role="status">Inicia sesión para cargar tu cola de pagos.</p>'
      + '<div class="gkc-bar">'
        + '<div class="gki-search">'
          + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>'
          + '<input type="search" id="gkc-search" placeholder="Buscar referencia, monto, banco, país o ticket…" autocomplete="off" />'
        + '</div>'
      + '</div>'
      + '<div class="v-filter-chips gki-seg" role="group" aria-label="Filtrar comprobantes">'
        + '<button type="button" class="v-chip is-active" data-gkcf="PENDIENTE_REVISION">Por verificar</button>'
        + '<button type="button" class="v-chip" data-gkcf="APROBADO_CONCILIADO">Conciliados</button>'
        + '<button type="button" class="v-chip" data-gkcf="ALERTAS">Alertas</button>'
        + '<button type="button" class="v-chip" data-gkcf="">Todos</button>'
      + '</div>'
      + '<div class="gkc-list" id="gkc-list"></div>'
      + '<div class="gki-pag">'
        + '<span id="gkc-pag-info">0 tickets</span>'
        + '<div class="gki-pag-ctrls">'
          + '<button type="button" class="gki-pg-b" id="gkc-pag-prev" aria-label="Anterior">&#8249;</button>'
          + '<span id="gkc-pag-num">1 / 1</span>'
          + '<button type="button" class="gki-pg-b" id="gkc-pag-next" aria-label="Siguiente">&#8250;</button>'
        + '</div>'
      + '</div>';

    root.querySelectorAll('[data-gkcpais]').forEach((b) => {
      b.onclick = () => {
        const p = b.getAttribute('data-gkcpais') || 'CO';
        if (!PAISES[p]) return;
        st.pais = p;
        try { localStorage.setItem(LS_PAIS, p); } catch (_) {}
        renderTodo();
      };
    });
    document.getElementById('gkc-btn-ref').onclick = () => cargarCola(false);
    document.getElementById('gkc-btn-bank').onclick = () => { st.showBankCfg = !st.showBankCfg; renderTodo(); };
    document.getElementById('gkc-btn-file').onclick = () => document.getElementById('gkc-file-inp').click();
    document.getElementById('gkc-file-inp').onchange = (ev) => {
      const f = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (f) procesarArchivoVoucher(f);
    };
    document.getElementById('gkc-btn-txt').onclick = () => { st.showTextBox = !st.showTextBox; renderTodo(); };
    document.getElementById('gkc-parse-txt').onclick = () => {
      const raw = (document.getElementById('gkc-paste-ta')?.value || '').trim();
      if (!raw) return;
      st.ocrRaw = raw;
      st.ocr = { ...parsearVoucherMultiPais(raw, st.pais), origen: 'texto_pegado', receiptHash: '', duplicate: false, matchedTicketId: '' };
      renderOcrCard();
      setMsg('Texto ordenado en local (' + st.ocr.pais + ' / ' + st.ocr.moneda + '). Pulsa "Cruzar y verificar duplicado".', 'ok');
    };
    document.getElementById('gkc-search').oninput = (ev) => { st.q = ev.target.value; st.page = 1; renderLista(); };
    document.getElementById('gkc-pag-prev').onclick = () => { if (st.page > 1) { st.page--; renderLista(); } };
    document.getElementById('gkc-pag-next').onclick = () => { st.page++; renderLista(); };

    root.querySelectorAll('[data-gkcf]').forEach((b) => {
      b.onclick = () => { st.filter = b.getAttribute('data-gkcf') || ''; st.page = 1; renderTodo(); };
    });
    root.querySelectorAll('[data-gkck]').forEach((b) => {
      b.onclick = () => {
        const v = b.getAttribute('data-gkck') || '';
        st.filter = st.filter === v ? '' : v;
        st.page = 1;
        renderTodo();
      };
    });
    document.getElementById('gkc-bank-save').onclick = async () => {
      if (st.busy) return;
      st.busy = true;
      setMsg('Guardando configuración bancaria en bóveda…');
      try {
        const r = await postApi('banco-config', {
          pais: st.pais,
          provider: st.selProv,
          accountHint: (document.getElementById('gkc-bank-hint')?.value || '').trim(),
          secretKey: (document.getElementById('gkc-bank-sec')?.value || '').trim(),
          enabled: st.selProv !== 'manual',
        });
        st.bancoConfig = r.bancoConfig || st.bancoConfig;
        const secInp = document.getElementById('gkc-bank-sec');
        if (secInp) secInp.value = '';
        st.showBankCfg = false;
        renderTodo();
        setMsg('Conector bancario (' + st.pais + ') guardado y cifrado.', 'ok');
      } catch (e) {
        setMsg('Error guardando conector: ' + e.message, 'err');
      } finally {
        st.busy = false;
      }
    };

    document.querySelectorAll('[data-tab="gestiones"]').forEach((t) => {
      t.addEventListener('click', () => { if (st.user) cargarCola(true); });
    });

    renderTodo();
  }

  function initAuth() {
    montar();
    if (window.firebase && firebase.auth) {
      firebase.auth().onAuthStateChanged((u) => {
        st.user = u || null;
        if (u) cargarCola(true);
        else {
          st.tickets = [];
          renderTodo();
          setMsg('Inicia sesión para ver tus comprobantes y pagos.');
        }
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAuth);
  else initAuth();
})();
