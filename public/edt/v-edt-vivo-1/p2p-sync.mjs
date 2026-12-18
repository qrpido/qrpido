// Sincronización P2P 100% offline (EDT-P2P/1 + EDT-DELTA/1) con verificación SHA-256.
// Soporta puente nativo Android Nearby Connections (Bluetooth/Wi-Fi Direct), Web Share API y archivo local.
import {
  canonJson,
  sha256Hex,
  normalizeAssignees,
  verifyDeltaPacket,
  reconcileDeltaPacket
} from './offline-deltas.mjs?v=gk60b';

const MERGE_FIELDS = ['title', 'goal', 'mission', 'state', 'notes', 'proof', 'ticketType', 'meta'];

const isEmptyVal = v =>
  v === undefined || v === null || v === '' ||
  (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);

export async function buildP2pPacket({ project, sender = 'Usuario Local', device = 'KATU-EDT' } = {}) {
  const pid = String(project?.project?.id || '').trim();
  if (!pid) throw new Error('PROYECTO_INVALIDO');
  const body = {
    protocol: 'EDT-P2P/1',
    projectId: pid,
    name: String(project.project.name || pid),
    goal: String(project.project.goal || ''),
    sender: String(sender || 'Local').trim().slice(0, 60),
    device: String(device || 'KATU-EDT').trim().slice(0, 40),
    createdAt: new Date().toISOString(),
    tickets: Array.isArray(project.tickets) ? structuredClone(project.tickets) : [],
    events: Array.isArray(project.events) ? structuredClone(project.events.slice(0, 120)) : []
  };
  const sha256 = await sha256Hex(canonJson(body));
  return { ...body, sha256 };
}

export async function verifyP2pPacket(rawOrObj) {
  let pkt = rawOrObj;
  if (typeof rawOrObj === 'string') {
    try { pkt = JSON.parse(rawOrObj); } catch { return { ok: false, error: 'JSON_INVALIDO' }; }
  }
  if (!pkt || typeof pkt !== 'object' || Array.isArray(pkt)) {
    return { ok: false, error: 'PAQUETE_INVALIDO' };
  }
  if (pkt.protocol === 'EDT-DELTA/1') {
    const res = await verifyDeltaPacket(pkt);
    return res.ok ? { ok: true, kind: 'delta', packet: pkt } : { ok: false, error: res.error || 'DELTA_INVALIDO' };
  }
  if (pkt.protocol !== 'EDT-P2P/1' || typeof pkt.projectId !== 'string' || !pkt.projectId.trim() || !Array.isArray(pkt.tickets)) {
    return { ok: false, error: 'PROTOCOLO_INVALIDO' };
  }
  if (typeof pkt.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(pkt.sha256)) {
    return { ok: false, error: 'HASH_INVALIDO' };
  }
  const { sha256, ...body } = pkt;
  const calc = await sha256Hex(canonJson(body));
  if (calc !== sha256.toLowerCase()) return { ok: false, error: 'HASH_NO_COINCIDE' };
  return { ok: true, kind: 'p2p', packet: pkt };
}

export async function mergeP2pPacket(baseProject, rawOrObj) {
  const check = await verifyP2pPacket(rawOrObj);
  if (!check.ok) return { ok: false, error: check.error };

  if (check.kind === 'delta') {
    const r = await reconcileDeltaPacket(baseProject, check.packet);
    if (!r.ok) return r;
    const ops = Array.isArray(r.appliedOps) ? r.appliedOps : [];
    const created = ops.filter(o => o.kind === 'create_ticket').length;
    const updated = ops.filter(o => o.kind !== 'create_ticket').length;
    return { ...r, kind: 'delta', created, updated, sha256: check.packet.sha256 };
  }

  const pkt = check.packet;
  const baseId = String(baseProject?.project?.id || '').trim();
  if (baseId && pkt.projectId !== baseId) {
    return { ok: false, error: 'PROYECTO_DISTINTO' };
  }

  const out = structuredClone(baseProject);
  out.tickets = Array.isArray(out.tickets) ? out.tickets : [];
  out.events = Array.isArray(out.events) ? out.events : [];

  const byId = new Map(out.tickets.map(t => [t.id, t]));
  const conflicts = [];
  const appliedOps = [];
  let created = 0;
  let updated = 0;
  const now = new Date().toISOString();
  const shortHash = pkt.sha256.slice(0, 8);

  for (const inc of pkt.tickets) {
    if (!inc || typeof inc.id !== 'string' || !inc.id.trim()) continue;
    const tid = inc.id.trim();
    const cur = byId.get(tid);

    if (!cur) {
      const assignees = normalizeAssignees(inc.assignees);
      const fresh = {
        ...structuredClone(inc),
        id: tid,
        revision: Number(inc.revision || inc.rev || 1),
        ...(assignees.length ? { assignees, asignado: true, responsable: assignees.map(a => a.label).join(', ') } : {})
      };
      out.tickets.push(fresh);
      byId.set(tid, fresh);
      created++;
      appliedOps.push({
        opId: `p2p_add_${shortHash}_${tid}`,
        kind: 'create_ticket',
        author: pkt.sender || 'P2P',
        at: now,
        ticket: fresh
      });
      continue;
    }

    const curRev = Number(cur.revision || cur.rev || 1);
    const incRev = Number(inc.revision || inc.rev || 1);
    const patch = {};
    let changed = false;

    for (const field of MERGE_FIELDS) {
      const a = cur[field];
      const b = inc[field];
      if (canonJson(a) === canonJson(b) || b === undefined) continue;
      if (isEmptyVal(a) && !isEmptyVal(b)) {
        cur[field] = structuredClone(b);
        patch[field] = structuredClone(b);
        changed = true;
      } else if (incRev > curRev) {
        cur[field] = structuredClone(b);
        patch[field] = structuredClone(b);
        changed = true;
      } else {
        conflicts.push({ ticketId: tid, field, local: a, incoming: b });
      }
    }

    const mergedAsg = normalizeAssignees([...(cur.assignees || []), ...(inc.assignees || [])]);
    const prevAsg = normalizeAssignees(cur.assignees || []);
    if (mergedAsg.length > prevAsg.length) {
      cur.assignees = mergedAsg;
      cur.asignado = true;
      cur.responsable = mergedAsg.map(a => a.label).join(', ');
      patch.assignees = mergedAsg;
      changed = true;
    }

    if (Array.isArray(cur.checks) && Array.isArray(inc.checks) && cur.checks.length === inc.checks.length) {
      const nextChecks = cur.checks.map((v, i) => Boolean(v || inc.checks[i]));
      if (canonJson(nextChecks) !== canonJson(cur.checks)) {
        cur.checks = nextChecks;
        patch.checks = nextChecks;
        changed = true;
      }
    }

    if (changed) {
      cur.revision = Math.max(curRev, incRev) + 1;
      cur.rev = cur.revision;
      updated++;
      appliedOps.push({
        opId: `p2p_upd_${shortHash}_${tid}`,
        kind: 'update_ticket',
        ticketId: tid,
        baseRev: curRev,
        author: pkt.sender || 'P2P',
        at: now,
        patch
      });
    }
  }

  const seenEv = new Set();
  const mergedEvents = [];
  const summaryEv = {
    at: now,
    actorLabel: pkt.sender || 'P2P',
    event: `Sync P2P (${shortHash}): +${created} nuevas · ${updated} actualizadas · ${conflicts.length} conflictos`
  };
  for (const ev of [summaryEv, ...(pkt.events || []), ...out.events]) {
    if (!ev || !ev.event) continue;
    const key = `${ev.at || ''}|${ev.ticketId || ev.ticket || ''}|${ev.event}`;
    if (seenEv.has(key)) continue;
    seenEv.add(key);
    mergedEvents.push(ev);
  }
  out.events = mergedEvents.slice(0, 250);

  return {
    ok: true,
    kind: 'p2p',
    project: out,
    created,
    updated,
    conflicts,
    appliedOps,
    sha256: pkt.sha256
  };
}

export function detectP2pTransport(win = globalThis) {
  const nav = win?.navigator;
  return {
    nativeNearby: Boolean(win?.KatuNearby && typeof win.KatuNearby.sendPacket === 'function'),
    webShareFiles: Boolean(nav && typeof nav.share === 'function' && typeof File === 'function'),
    clipboard: Boolean(nav?.clipboard && typeof nav.clipboard.writeText === 'function')
  };
}

export async function shareP2pPacket({ packet, win = globalThis, doc = globalThis.document } = {}) {
  const raw = JSON.stringify(packet, null, 2);
  const shortHash = String(packet?.sha256 || '').slice(0, 8);
  const slug = String(packet?.projectId || 'tablero').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 16);
  const filename = `katu-p2p-${slug}-${shortHash}.json`;

  if (win?.KatuNearby && typeof win.KatuNearby.sendPacket === 'function') {
    await win.KatuNearby.sendPacket(raw);
    return { ok: true, via: 'nearby_native', filename, sha256: packet.sha256 };
  }

  const nav = win?.navigator;
  if (nav && typeof nav.share === 'function' && typeof File === 'function') {
    try {
      const file = new File([raw], filename, { type: 'application/json' });
      const can = typeof nav.canShare === 'function' ? nav.canShare({ files: [file] }) : true;
      if (can) {
        await nav.share({
          title: `KATU P2P · ${packet.name || packet.projectId}`,
          text: `Paquete firmado EDT-P2P/1 · SHA-256 ${shortHash}`,
          files: [file]
        });
        return { ok: true, via: 'web_share', filename, sha256: packet.sha256 };
      }
    } catch (e) {
      if (e?.name === 'AbortError') return { ok: false, error: 'CANCELADO' };
    }
  }

  try { await nav?.clipboard?.writeText(raw); } catch {}
  if (doc && typeof URL?.createObjectURL === 'function') {
    try {
      const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
      const a = doc.createElement('a');
      a.href = url;
      a.download = filename;
      doc.body?.append?.(a);
      a.click();
      a.remove?.();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {}
  }
  return { ok: true, via: 'file_download', filename, sha256: packet.sha256 };
}

export function bindNativeNearbyListener({ win = globalThis, onPacket } = {}) {
  if (!win || typeof win.addEventListener !== 'function' || typeof onPacket !== 'function') return () => {};
  const handler = ev => {
    const detail = ev?.detail;
    const raw = typeof detail === 'string' ? detail : detail?.raw;
    if (raw) void onPacket(raw, detail?.peer || 'Nearby');
  };
  win.addEventListener('katu:p2p-packet', handler);
  return () => win.removeEventListener('katu:p2p-packet', handler);
}

export function openP2pSyncModal({ el, openModal, toast, lang = 'es', project, sender = 'Usuario Local', onMerged }) {
  const isEn = lang === 'en';
  const tr = (es, en) => (isEn ? en : es);
  const transport = detectP2pTransport();
  const statusEl = el('p', { cls: 'muted', style: 'margin:0' },
    transport.nativeNearby
      ? tr('Canal activo: Bluetooth / Wi-Fi Direct nativo (Nearby Connections).', 'Active channel: Native Bluetooth / Wi-Fi Direct (Nearby Connections).')
      : transport.webShareFiles
        ? tr('Canal activo: Compartir del sistema (Bluetooth / Quick Share / Archivo) · 100 % sin internet.', 'Active channel: System share (Bluetooth / Quick Share / File) · 100% offline.')
        : tr('Canal activo: Archivo local .json y portapapeles · 100 % sin internet.', 'Active channel: Local .json file & clipboard · 100% offline.')
  );

  const nearbyBar = transport.nativeNearby
    ? el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { window.KatuNearby.startAdvertising?.(project?.project?.name || 'KATU'); toast(tr('Anunciando dispositivo por BT/Wi-Fi…', 'Advertising via BT/Wi-Fi…')); } } }, tr('Anunciar (Host)', 'Advertise (Host)')),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { window.KatuNearby.startDiscovery?.(); toast(tr('Buscando dispositivos KATU cercanos…', 'Searching nearby KATU devices…')); } } }, tr('Buscar pares', 'Find peers')),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { window.KatuNearby.stopAll?.(); toast(tr('Conexión cercana detenida.', 'Nearby session stopped.')); } } }, tr('Detener', 'Stop')),
        (typeof window.KatuNearby?.shareApk === 'function' ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => window.KatuNearby.shareApk() } }, tr('Compartir APK', 'Share APK')) : false)
      )
    : false;

  const outStatus = el('small', { cls: 'muted' }, '');
  const sendBtn = el('button', {
    cls: 'btn primary full',
    type: 'button',
    on: {
      click: async () => {
        sendBtn.disabled = true;
        try {
          const pkt = await buildP2pPacket({ project, sender });
          const res = await shareP2pPacket({ packet: pkt });
          if (!res.ok) {
            if (res.error !== 'CANCELADO') toast(tr('No se pudo compartir el paquete.', 'Could not share packet.'));
            return;
          }
          const viaLbl = res.via === 'nearby_native' ? 'Nearby BT/Wi-Fi' : res.via === 'web_share' ? 'Bluetooth / Quick Share' : tr('Archivo .json', '.json file');
          outStatus.textContent = tr(`Listo vía ${viaLbl} · SHA-256: ${pkt.sha256.slice(0, 12)}`, `Ready via ${viaLbl} · SHA-256: ${pkt.sha256.slice(0, 12)}`);
          toast(outStatus.textContent);
        } catch {
          toast(tr('Error generando paquete P2P.', 'Error building P2P packet.'));
        } finally {
          sendBtn.disabled = false;
        }
      }
    }
  }, transport.nativeNearby ? tr('Enviar por Bluetooth / Wi-Fi Direct', 'Send via Bluetooth / Wi-Fi Direct') : tr('Compartir por Bluetooth / Archivo (SHA-256)', 'Share via Bluetooth / File (SHA-256)'));

  const inArea = el('textarea', { rows: '3', placeholder: tr('Pega un paquete EDT-P2P/1 o EDT-DELTA/1, o elige un archivo .json recibido…', 'Paste an EDT-P2P/1 or EDT-DELTA/1 packet, or choose a received .json file…') });
  const fileInfo = el('small', { cls: 'muted' }, tr('Ningún archivo elegido', 'No file chosen'));
  const fileIn = el('input', {
    hidden: true,
    type: 'file',
    accept: '.json,application/json',
    on: {
      change: async () => {
        if (!fileIn.files?.[0]) return;
        fileInfo.textContent = fileIn.files[0].name;
        try { inArea.value = await fileIn.files[0].text(); } catch { toast(tr('No se pudo leer el archivo.', 'Could not read file.')); }
      }
    }
  });

  const mergeResEl = el('p', { cls: 'status-msg', style: 'margin:0' }, '');
  const mergeBtn = el('button', {
    cls: 'btn primary full',
    type: 'button',
    on: {
      click: async () => {
        const raw = inArea.value.trim();
        if (!raw) return toast(tr('Elige un archivo o pega el JSON primero.', 'Choose a file or paste JSON first.'));
        mergeBtn.disabled = true;
        try {
          const res = await mergeP2pPacket(project, raw);
          if (!res.ok) {
            mergeResEl.textContent = res.error === 'HASH_NO_COINCIDE'
              ? tr('Firma SHA-256 alterada. Paquete rechazado.', 'SHA-256 mismatch. Packet rejected.')
              : res.error === 'PROYECTO_DISTINTO'
                ? tr('Este paquete pertenece a otro proyecto.', 'This packet belongs to a different project.')
                : tr('Paquete inválido (' + res.error + ').', 'Invalid packet (' + res.error + ').');
            return;
          }
          const conf = (res.conflicts || []).length;
          mergeResEl.textContent = tr(
            `Conciliado: +${res.created} nuevas · ${res.updated} actualizadas · ${conf} conflictos protegidos.`,
            `Merged: +${res.created} created · ${res.updated} updated · ${conf} conflicts preserved.`
          );
          if (typeof onMerged === 'function') await onMerged(res);
          toast(mergeResEl.textContent);
        } finally {
          mergeBtn.disabled = false;
        }
      }
    }
  }, tr('Verificar SHA-256 y conciliar', 'Verify SHA-256 & merge'));

  return openModal(
    tr('Sincronización P2P · Bluetooth / Wi-Fi / Archivo', 'P2P Sync · Bluetooth / Wi-Fi / File'),
    el('div', { cls: 'stack' },
      statusEl,
      nearbyBar,
      el('div', { cls: 'ev-item stack' },
        el('strong', {}, tr('1. Enviar este tablero sin internet', '1. Send this board offline')),
        sendBtn,
        outStatus
      ),
      el('div', { cls: 'ev-item stack' },
        el('strong', {}, tr('2. Recibir y conciliar de otro dispositivo', '2. Receive & merge from another device')),
        fileIn,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => fileIn.click() } }, tr('Elegir archivo .json', 'Choose .json file')),
          fileInfo
        ),
        inArea,
        mergeBtn,
        mergeResEl
      )
    )
  );
}
