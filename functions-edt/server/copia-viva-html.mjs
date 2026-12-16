import { createHash, randomBytes } from 'node:crypto';

export const HTML_BACKUP_TTL_MS = 12 * 60 * 60 * 1000;

export function hashHtml(html = '') {
  return createHash('sha256').update(String(html).replace(/\r\n/g, '\n'), 'utf8').digest('hex');
}

function splitLines(text = '') {
  const norm = String(text).replace(/\r\n/g, '\n');
  return norm === '' ? [] : norm.split('\n');
}

/**
 * Calcula bloques reemplazados vs. adiciones puras por líneas.
 * Si todas las líneas previas permanecen en el mismo orden (solo inserciones),
 * `replacedHunks` queda vacío y no se crea respaldo efímero.
 */
export function diffHtmlLines(prevHtml = '', nextHtml = '') {
  const a = splitLines(prevHtml);
  const b = splitLines(nextHtml);
  const m = a.length;
  const n = b.length;

  // LCS por líneas para distinguir inserciones puras de reemplazos/borrados
  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  let i = 0;
  let j = 0;
  const ops = [];
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ type: 'eq', line: a[i], prevLine: i + 1, nextLine: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'del', line: a[i], prevLine: i + 1, nextLine: j + 1 });
      i++;
    } else {
      ops.push({ type: 'add', line: b[j], prevLine: i + 1, nextLine: j + 1 });
      j++;
    }
  }
  while (i < m) { ops.push({ type: 'del', line: a[i], prevLine: i + 1, nextLine: j + 1 }); i++; }
  while (j < n) { ops.push({ type: 'add', line: b[j], prevLine: i + 1, nextLine: j + 1 }); j++; }

  const replacedHunks = [];
  let addedLines = 0;
  let removedLines = 0;
  let k = 0;
  while (k < ops.length) {
    if (ops[k].type === 'eq') { k++; continue; }
    const startPrev = ops[k].prevLine;
    const prevLines = [];
    const nextLines = [];
    while (k < ops.length && ops[k].type !== 'eq') {
      if (ops[k].type === 'del') { prevLines.push(ops[k].line); removedLines++; }
      if (ops[k].type === 'add') { nextLines.push(ops[k].line); addedLines++; }
      k++;
    }
    if (prevLines.length > 0) {
      replacedHunks.push({
        startLine: startPrev,
        endLine: startPrev + prevLines.length - 1,
        prevLines,
        nextLines
      });
    }
  }

  return {
    changed: addedLines > 0 || removedLines > 0,
    addedLines,
    removedLines,
    pureAddition: addedLines > 0 && removedLines === 0,
    replacedHunks
  };
}

export function purgarRespaldosHtml12h(backups = [], now = Date.now()) {
  const list = Array.isArray(backups) ? backups : [];
  const active = [];
  const purgedIds = [];
  for (const b of list) {
    if (!b || Number(b.expiresAtMs || 0) <= now) {
      if (b?.id) purgedIds.push(b.id);
    } else {
      active.push(b);
    }
  }
  return { active, purgedIds };
}

export function aplicarCopiaVivaHtml({
  currentHtml = '',
  nextHtml = '',
  baseHash = '',
  author = 'DriveSync',
  filePath = 'index.html',
  now = Date.now(),
  prevBackups = []
}) {
  const curStr = String(currentHtml ?? '').replace(/\r\n/g, '\n');
  const nextStr = String(nextHtml ?? '').replace(/\r\n/g, '\n');
  const currentHash = hashHtml(curStr);

  if (curStr.length > 0 && baseHash && baseHash !== currentHash) {
    const err = new Error('CONFLICTO_HASH_HTML');
    err.code = 'CONFLICTO_HASH_HTML';
    err.status = 409;
    err.currentHash = currentHash;
    throw err;
  }

  const { active, purgedIds } = purgarRespaldosHtml12h(prevBackups, now);
  if (curStr === nextStr) {
    return {
      ok: true,
      changed: false,
      skipped: true,
      filePath,
      html: curStr,
      hash: currentHash,
      backup: null,
      activeBackups: active,
      purgedIds
    };
  }

  const diff = diffHtmlLines(curStr, nextStr);
  const nextHash = hashHtml(nextStr);
  let backup = null;
  const nextBackups = [...active];

  if (diff.replacedHunks.length > 0) {
    const id = 'html12h_' + now.toString(36) + '_' + randomBytes(3).toString('hex');
    const expiresAtMs = now + HTML_BACKUP_TTL_MS;
    backup = {
      id,
      filePath,
      author: String(author || 'DriveSync').trim().slice(0, 64),
      at: now,
      editedAt: new Date(now).toISOString(),
      expiresAtMs,
      expiresAt: new Date(expiresAtMs).toISOString(),
      prevHash: currentHash,
      nextHash,
      hunks: diff.replacedHunks,
      prevSnapshot: curStr
    };
    nextBackups.push(backup);
  }

  return {
    ok: true,
    changed: true,
    skipped: false,
    filePath,
    html: nextStr,
    hash: nextHash,
    pureAddition: diff.pureAddition,
    addedLines: diff.addedLines,
    removedLines: diff.removedLines,
    backup,
    activeBackups: nextBackups,
    purgedIds
  };
}

export function restaurarCopiaVivaHtml({
  backupId,
  activeBackups = [],
  now = Date.now()
}) {
  const { active } = purgarRespaldosHtml12h(activeBackups, now);
  const found = active.find(b => b.id === backupId);
  if (!found) {
    const err = new Error('RESPALDO_EXPIRADO_O_NO_ENCONTRADO');
    err.code = 'RESPALDO_EXPIRADO_O_NO_ENCONTRADO';
    err.status = 404;
    throw err;
  }
  return {
    ok: true,
    restoredId: found.id,
    filePath: found.filePath,
    html: found.prevSnapshot,
    hash: hashHtml(found.prevSnapshot),
    remainingBackups: active.filter(b => b.id !== backupId)
  };
}
