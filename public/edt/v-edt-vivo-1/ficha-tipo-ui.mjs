import {
  TICKET_TYPE_CATALOG, listTicketTypes, normalizeTicketType,
  getTicketTypeSchema, sanitizeTicketMeta
} from './tipos-ticket.mjs?v=tt1';

const ARRAY_FIELDS = new Set([
  'etiquetas','archivos_permitidos','archivos_excluidos','pruebas','personajes',
  'personajes_presentes','personajes_mencionados','reglas_continuidad','elenco_rigs',
  'props_continuidad','plataformas','palabras_clave_seo','activos_requeridos',
  'objeciones_frecuentes','dispositivos_objetivo','estados_ui','hallazgos_prueba_usuario',
  'objetivos_aprendizaje','prerrequisitos','variables','fuentes_citas','rubrica_evaluacion',
  'partes','documentos_requeridos','documentos_listos','clausulas_criticas','soportes_radicado',
  'insumos_dosis','maquinaria_herramientas','alertas_sanitarias_calidad',
  'responsables_proveedores','checklist_previo','checklist_en_sitio','checklist_cierre',
  'permisos_accesos','restricciones_alertas'
]);
const NESTED_FIELDS = {
  canon_refs: ['tec', 'pistas_siembra', 'pistas_detona', 'logs', 'recursos'],
  capa_narrativa: ['percepcion_lector', 'realidad_oculta'],
  audio: ['voces', 'musica', 'sfx']
};
const CANON_OPTS = ['', 'canon_cerrado', 'paralaje_l1', 'avance_l2', 'borrador'];
const prettyKey = k => String(k || '').replace(/_/g, ' ');
const splitCsv = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);

export function collectProjectTypes(tickets = []) {
  const counts = new Map();
  for (const t of Array.isArray(tickets) ? tickets : []) {
    const id = normalizeTicketType(t?.ticketType);
    if (id !== 'general') counts.set(id, (counts.get(id) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

export function createTicketTypeForm({ el, lang = 'es', initialType = 'general', initialMeta = {}, recentTypes = [] } = {}) {
  const isEn = lang === 'en';
  let activeType = normalizeTicketType(initialType);
  const values = structuredClone(initialMeta && typeof initialMeta === 'object' ? initialMeta : {});
  const all = listTicketTypes(lang);
  const prio = new Set(['general', activeType, ...recentTypes]);
  const ordered = [
    ...all.filter(t => prio.has(t.id)),
    ...all.filter(t => !prio.has(t.id))
  ];
  const strip = el('div', { cls: 'h-scroll zt-type-strip' });
  const body = el('div', { cls: 'zt-meta-form' });
  const inputs = new Map();

  function syncDraft() {
    for (const [k, read] of inputs.entries()) {
      const v = read();
      if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete values[k];
      else values[k] = v;
    }
  }

  function renderFields() {
    inputs.clear();
    body.replaceChildren();
    const schema = getTicketTypeSchema(activeType);
    if (schema.privacyDefault === 'local_preferido') {
      body.append(el('small', { cls: 'zt-priv-hint' }, isEn
        ? 'Sensitive domain: local-only storage recommended.'
        : 'Dominio sensible: recomendado mantener en almacenamiento local.'));
    }
    if (activeType === 'general' && !Object.keys(values).length) {
      body.append(el('small', { cls: 'muted' }, isEn
        ? 'No specialized card. Pick a type above to classify this task.'
        : 'Sin ficha especializada. Elige un tipo arriba para clasificar esta tarea.'));
      return;
    }
    const grid = el('div', { cls: 'zt-meta-grid' });
    for (const field of schema.fields) {
      if (NESTED_FIELDS[field]) {
        const subKeys = NESTED_FIELDS[field];
        const curObj = (values[field] && typeof values[field] === 'object') ? values[field] : {};
        const subCtrls = [];
        const box = el('div', { cls: 'zt-meta-group' }, el('strong', {}, prettyKey(field)));
        for (const sk of subKeys) {
          const isArr = field === 'canon_refs' || sk === 'voces' || sk === 'sfx';
          const rawVal = Array.isArray(curObj[sk]) ? curObj[sk].join(', ') : (curObj[sk] ?? '');
          const inp = el('input', { type: 'text', value: String(rawVal), placeholder: prettyKey(sk) + (isArr ? ' (a, b)' : '') });
          subCtrls.push([sk, inp, isArr]);
          box.append(el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, prettyKey(sk)), inp));
        }
        inputs.set(field, () => {
          const out = {};
          for (const [sk, inp, isArr] of subCtrls) {
            const v = isArr ? splitCsv(inp.value) : inp.value.trim();
            if ((Array.isArray(v) && v.length) || (!Array.isArray(v) && v)) out[sk] = v;
          }
          return Object.keys(out).length ? out : undefined;
        });
        grid.append(box);
        continue;
      }
      if (field === 'estado_canon') {
        let curC = values[field] || '';
        const cStrip = el('div', { cls: 'h-scroll zt-type-strip' });
        const drawC = () => cStrip.replaceChildren(...CANON_OPTS.map(o => el('button', { type: 'button', cls: 'chip' + (curC === o ? ' on' : ''), 'aria-pressed': curC === o, on: { click: () => { curC = o; drawC(); } } }, o ? prettyKey(o) : (isEn ? 'None' : 'Sin estado'))));
        drawC();
        inputs.set(field, () => curC || undefined);
        grid.append(el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, prettyKey(field)), cStrip));
        continue;
      }
      const isNum = field === 'tension';
      const isArr = ARRAY_FIELDS.has(field);
      const raw = Array.isArray(values[field]) ? values[field].join(', ') : (values[field] ?? '');
      const inp = el('input', {
        type: isNum ? 'number' : 'text',
        ...(isNum ? { min: '1', max: '10', step: '0.5' } : {}),
        value: String(raw),
        placeholder: isArr ? (isEn ? 'Comma separated' : 'Separado por comas') : prettyKey(field)
      });
      inputs.set(field, () => {
        const s = inp.value.trim();
        if (!s) return undefined;
        if (isNum) return Number(s);
        return isArr ? splitCsv(s) : s;
      });
      grid.append(el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, prettyKey(field)), inp));
    }
    body.append(grid);
  }

  function renderStrip() {
    strip.replaceChildren(...ordered.map(t => el('button', {
      type: 'button',
      cls: 'chip' + (activeType === t.id ? ' on' : ''),
      on: { click: () => { syncDraft(); activeType = t.id; renderStrip(); renderFields(); } }
    }, t.label)));
  }

  renderStrip();
  renderFields();
  return {
    node: el('div', { cls: 'field-wrap' },
      el('label', { cls: 'field-lbl' }, isEn ? 'Ticket type & domain card' : 'Tipo de ticket y ficha de dominio'),
      strip, body
    ),
    getValue() {
      syncDraft();
      const allowed = new Set(getTicketTypeSchema(activeType).fields);
      const picked = {};
      for (const [k, v] of Object.entries(values)) if (allowed.has(k)) picked[k] = v;
      return { ticketType: activeType, meta: sanitizeTicketMeta(picked, activeType) };
    }
  };
}

export function renderMetaCards({ el, lang = 'es', ticket, onEdit } = {}) {
  const isEn = lang === 'en';
  const type = normalizeTicketType(ticket?.ticketType);
  const schema = getTicketTypeSchema(type);
  const meta = ticket?.meta && typeof ticket.meta === 'object' ? ticket.meta : {};
  const entries = [];
  for (const [k, v] of Object.entries(meta)) {
    if (Array.isArray(v)) entries.push([k, v.join(', ')]);
    else if (v && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        entries.push([k + ' · ' + sk, Array.isArray(sv) ? sv.join(', ') : String(sv)]);
      }
    } else entries.push([k, String(v)]);
  }
  const cards = entries.length
    ? entries.map(([k, v]) => el('div', { cls: 'ev-item zt-h-card zt-meta-card' }, el('small', {}, prettyKey(k)), el('div', { cls: 'prose zt-clamp-sm' }, v)))
    : [el('p', { cls: 'muted' }, isEn ? 'No domain metadata yet.' : 'Sin campos de ficha aún.')];
  return el('section', { cls: 'zt-pane' },
    el('div', { cls: 'zt-pane-head' },
      el('h3', {}, (isEn ? 'Card: ' : 'Ficha: ') + schema.label[isEn ? 'en' : 'es'] + ' · 4/4'),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => onEdit?.(ticket) } }, isEn ? 'Edit card' : 'Editar ficha')
    ),
    el('div', { cls: 'h-scroll zt-h-cards' }, ...cards)
  );
}
