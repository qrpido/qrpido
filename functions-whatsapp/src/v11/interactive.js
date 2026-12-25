'use strict';

function limpiarTexto(str, max) {
  return String(str || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function buildButtons(bodyText, buttons = [], footerText = '') {
  const body = String(bodyText || '').trim().slice(0, 1024);
  if (!body || !Array.isArray(buttons) || !buttons.length) return null;
  const seen = new Set();
  const clean = [];
  for (const b of buttons) {
    const id = limpiarTexto(b?.id, 256);
    const title = limpiarTexto(b?.title, 20);
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    clean.push({ type: 'reply', reply: { id, title } });
    if (clean.length >= 3) break;
  }
  if (!clean.length) return null;
  const out = { type: 'button', body: { text: body }, action: { buttons: clean } };
  const footer = limpiarTexto(footerText, 60);
  if (footer) out.footer = { text: footer };
  return out;
}

function buildList(bodyText, buttonLabel = 'Ver opciones', sectionTitle = 'Opciones', rows = [], footerText = '') {
  const body = String(bodyText || '').trim().slice(0, 1024);
  if (!body || !Array.isArray(rows) || !rows.length) return null;
  const seen = new Set();
  const clean = [];
  for (const r of rows) {
    const id = limpiarTexto(r?.id, 200);
    const title = limpiarTexto(r?.title, 24);
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    const row = { id, title };
    const desc = limpiarTexto(r?.description, 72);
    if (desc) row.description = desc;
    clean.push(row);
    if (clean.length >= 10) break;
  }
  if (!clean.length) return null;
  const out = {
    type: 'list',
    body: { text: body },
    action: {
      button: limpiarTexto(buttonLabel, 20) || 'Ver opciones',
      sections: [{ title: limpiarTexto(sectionTitle, 24) || 'Opciones', rows: clean }],
    },
  };
  const footer = limpiarTexto(footerText, 60);
  if (footer) out.footer = { text: footer };
  return out;
}

function buildOptions(bodyText, options = [], { listButton = 'Ver opciones', sectionTitle = 'Opciones', footer = '' } = {}) {
  if (!Array.isArray(options) || !options.length) return null;
  if (options.length <= 3) return buildButtons(bodyText, options, footer);
  return buildList(bodyText, listButton, sectionTitle, options, footer);
}

function buildMetaPayload(to, text, interactive = null) {
  if (interactive && typeof interactive === 'object' && ['button', 'list'].includes(interactive.type)) {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'interactive',
      interactive,
    };
  }
  return {
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { body: String(text || '').slice(0, 4096), preview_url: false },
  };
}

module.exports = {
  buildButtons,
  buildList,
  buildOptions,
  buildMetaPayload,
};
