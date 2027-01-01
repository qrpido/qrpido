import { readOfflineQueue, writeOfflineQueue } from './offline-deltas.mjs?v=gk60b';
import { readOriginLedger, summarizeTruthState, originLabel, recordOriginEntry } from './fuente-verdad.mjs?v=m1';

export function openCentroOfflineModal({
  el, openModal, toast, lang = 'es',
  project, fullProj, uid, storage, localMode = false, online = true,
  hasRemoteDiff = false, revisionLabel = '',
  onSyncNow, onRestoreServer, onOpenDelta, onExportFull
}) {
  const pid = project?.id || '';
  const body = el('div', { cls: 'stack' });
  let close = () => {};

  const renderPanel = () => {
    const queue = readOfflineQueue(storage, uid, pid);
    const ledger = readOriginLedger(storage, uid, pid);
    const snap = summarizeTruthState({ localMode, online, pendingOps: queue, hasRemoteDiff, ledger });
    const authTxt = localMode
      ? (lang === 'en' ? 'Local Sovereign Vault (100% offline session)' : 'Bóveda Local Soberana (sesión 100% sin internet)')
      : (lang === 'en' ? 'Server is the Single Source of Truth' : 'El Servidor es la única fuente de verdad');

    const statusMap = {
      server_synced: lang === 'en' ? 'Aligned with server' : 'Alineado con el servidor',
      offline_pending: lang === 'en' ? `${snap.pendingCount} local change(s) pending upload` : `${snap.pendingCount} cambio(s) locales pendientes de subir`,
      server_newer: lang === 'en' ? 'Server has newer changes' : 'El servidor tiene cambios más recientes',
      divergent: lang === 'en' ? 'Local pending + newer server' : 'Pendientes locales + servidor más reciente',
      offline_readonly: lang === 'en' ? 'Offline (changes will queue locally)' : 'Sin conexión (cambios quedan en tu cola local)',
      local_sovereign: lang === 'en' ? '100% local administration' : 'Administración 100% local'
    };

    const qNodes = queue.length
      ? queue.map(op => el('div', { cls: 'ev-item' },
          el('div', { cls: 'row-between' },
            el('strong', {}, `${op.ticketId || '—'} · ${op.kind || 'update'}`),
            el('small', { cls: 'muted' }, String(op.createdAt || '').slice(0, 16).replace('T', ' '))
          ),
          el('small', { cls: 'muted' }, `${op.author || 'Usuario'} · ${Object.keys(op.patch || {}).join(', ') || 'cambio'}`)
        ))
      : [el('small', { cls: 'muted' }, lang === 'en' ? 'No pending offline operations on this device.' : 'Sin operaciones offline pendientes en este dispositivo.')];

    const ledgerNodes = ledger.length
      ? ledger.slice(0, 15).map(r => el('div', { cls: 'ev-item' },
          el('div', { cls: 'row-between' },
            el('span', { cls: 'pill', 'data-s': r.syncedToServer ? 'aprobado' : 'pendiente' }, originLabel(r.source, lang)),
            el('small', { cls: 'muted' }, String(r.at || '').slice(0, 16).replace('T', ' '))
          ),
          el('small', {}, `${r.ticketId ? r.ticketId + ' · ' : ''}${r.summary || r.action}`),
          el('small', { cls: 'muted' }, `${r.actor}${r.revision ? ' · ' + r.revision : ''}${r.syncedToServer ? '' : (lang === 'en' ? ' · Local only' : ' · Solo local')}`)
        ))
      : [el('small', { cls: 'muted' }, lang === 'en' ? 'No update origin entries yet.' : 'Aún no hay registros de origen en este proyecto.')];

    const discardBtn = queue.length ? el('button', {
      cls: 'btn ghost sm', type: 'button',
      on: { click: async () => {
        if (!btnDiscard._armed) { btnDiscard._armed = true; toast?.(lang === 'en' ? 'Tap again to confirm discard' : 'Toca de nuevo para confirmar el descarte'); setTimeout(() => { btnDiscard._armed = false; }, 5000); return; } btnDiscard._armed = false;
        writeOfflineQueue(storage, uid, pid, []);
        recordOriginEntry(storage, uid, pid, { source: 'servidor', action: 'discard_offline', summary: 'Cola offline descartada; restaurado desde servidor', syncedToServer: true });
        toast(lang === 'en' ? 'Offline queue cleared' : 'Cola offline descartada');
        if (onRestoreServer) await onRestoreServer();
        renderPanel();
      } }
    }, lang === 'en' ? 'Discard local queue' : 'Descartar cola local') : false;

    body.replaceChildren(
      el('div', { cls: 'ev-item stack' },
        el('strong', {}, authTxt),
        el('small', { cls: 'muted' }, `${statusMap[snap.state] || snap.state}${revisionLabel ? ' · ' + revisionLabel : ''}`),
        el('div', { cls: 'row-gap' },
          !localMode ? el('button', {
            cls: 'btn primary sm', type: 'button',
            on: { click: async () => { if (onSyncNow) await onSyncNow(); renderPanel(); } }
          }, lang === 'en' ? 'Sync to server now' : 'Consolidar en servidor') : false,
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { if (onExportFull) onExportFull(); } } }, lang === 'en' ? 'Export backup JSON' : 'Respaldo JSON'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { close(); if (onOpenDelta) onOpenDelta(); } } }, 'Delta P2P / JSON'),
          discardBtn
        )
      ),
      el('h3', {}, (lang === 'en' ? 'Your local offline queue' : 'Tu cola offline pendiente') + ` (${queue.length})`),
      el('div', { cls: 'stack' }, ...qNodes),
      el('h3', {}, lang === 'en' ? 'Update origin log (where each change came from)' : 'Bitácora de origen (dónde se actualizó cada cosa)'),
      el('div', { cls: 'stack' }, ...ledgerNodes)
    );
  };

  renderPanel();
  close = openModal(lang === 'en' ? 'Source of Truth & Offline Center' : 'Fuente de Verdad y Centro Offline', body);
  return close;
}
