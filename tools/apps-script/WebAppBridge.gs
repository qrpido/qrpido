/**
 * GEOKATU · WebAppBridge.gs (GK-08)
 * Puente HTTP en Google Apps Script para publicar ramas aisladas en GitHub
 * desde paquetes JSON verificados por SHA-256 en Google Drive.
 *
 * Propiedades del Script requeridas (PropertiesService):
 * - BRIDGE_SECRET: secreto compartido con EDT_APPSCRIPT_BRIDGE_SECRET
 * - GITHUB_TOKEN (o headersGitHub_() ya existente en Editor Geokatu)
 */

const BRIDGE_PROTECTED_BRANCHES_ = ['rescate-mapas', 'main', 'master', 'prod', 'production'];
const BRIDGE_PROTECTED_PATHS_ = [
  'rescate-mapas',
  'public/pos.html',
  'public/pos.js',
  'public/posven',
  'public/core-db.js',
  'public/estilos-pos.css',
  'public/estilos-onboarding.css',
  'functions-whatsapp',
  'public/piro'
];

function bridgeJsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function bridgeIsProtectedPath_(p) {
  const clean = String(p || '').trim().replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.startsWith('/')) return true;
  return BRIDGE_PROTECTED_PATHS_.some(prefix =>
    clean === prefix || clean.indexOf(prefix + '/') === 0 || clean.indexOf(prefix) === 0
  );
}

function bridgeIsProtectedBranch_(branch) {
  const b = String(branch || '').trim().toLowerCase();
  return !b || b.includes('..') || BRIDGE_PROTECTED_BRANCHES_.indexOf(b) !== -1;
}

function bridgeGithubApi_(path, method, body) {
  const opts = {
    method: method || 'get',
    headers: typeof headersGitHub_ === 'function'
      ? headersGitHub_()
      : {
          Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN'),
          Accept: 'application/vnd.github+json',
          'User-Agent': 'GEOKATU-WebAppBridge/1.0'
        },
    muteHttpExceptions: true
  };
  if (body !== undefined) {
    opts.contentType = 'application/json';
    opts.payload = JSON.stringify(body);
  }
  const r = UrlFetchApp.fetch('https://api.github.com/repos/qrpido/qrpido/' + path, opts);
  const status = r.getResponseCode();
  const txt = r.getContentText();
  return { status: status, data: txt ? JSON.parse(txt) : {} };
}

function bridgeGithubOk_(path, method, body) {
  const res = bridgeGithubApi_(path, method, body);
  if (res.status < 200 || res.status >= 300) {
    throw Error('GitHub HTTP ' + res.status + ' ' + path + ': ' + JSON.stringify(res.data));
  }
  return res.data;
}

function bridgeSha256_(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
    .map(x => (x & 255).toString(16).padStart(2, '0')).join('');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const expectedSecret = props.getProperty('BRIDGE_SECRET');
    if (!expectedSecret) {
      return bridgeJsonResponse_({ ok: false, code: 'BRIDGE_NOT_CONFIGURED', error: 'BRIDGE_SECRET no configurado' });
    }

    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '';
    let input;
    try {
      input = JSON.parse(rawBody);
    } catch (_) {
      return bridgeJsonResponse_({ ok: false, code: 'INVALID_JSON', error: 'Cuerpo JSON inválido' });
    }

    if (!input || typeof input.secret !== 'string' || input.secret !== expectedSecret) {
      return bridgeJsonResponse_({ ok: false, code: 'UNAUTHORIZED', error: 'Secreto de puente inválido' });
    }

    const fileId = String(input.fileId || '').trim();
    const expectedSha256 = String(input.expectedSha256 || '').trim().toLowerCase();
    const baseBranch = String(input.baseBranch || 'edt-vivo').trim();
    const targetBranch = String(input.targetBranch || '').trim();
    const commitMessage = String(input.commitMessage || '').trim();
    const allowedPaths = Array.isArray(input.allowedPaths)
      ? input.allowedPaths.map(x => String(x || '').trim()).filter(Boolean)
      : [];

    const branchRe = /^[A-Za-z0-9._\/-]{2,80}$/;
    if (!fileId || !/^[a-f0-9]{64}$/.test(expectedSha256) || !branchRe.test(baseBranch) || baseBranch.includes('..') || !branchRe.test(targetBranch) || !commitMessage) {
      return bridgeJsonResponse_({ ok: false, code: 'INVALID_PAYLOAD', error: 'Parámetros obligatorios incompletos o inválidos' });
    }
    if (bridgeIsProtectedBranch_(targetBranch)) {
      return bridgeJsonResponse_({ ok: false, code: 'PROTECTED_BRANCH_BLOCKED', error: 'Rama destino protegida' });
    }
    if (!allowedPaths.length || allowedPaths.some(bridgeIsProtectedPath_)) {
      return bridgeJsonResponse_({ ok: false, code: 'PROTECTED_PATH_BLOCKED', error: 'Ruta protegida o fuera de alcance' });
    }

    const file = DriveApp.getFileById(fileId);
    const blob = file.getBlob();
    if (bridgeSha256_(blob.getBytes()) !== expectedSha256) {
      return bridgeJsonResponse_({ ok: false, code: 'SHA256_MISMATCH', error: 'Huella SHA-256 del paquete no coincide' });
    }

    const bundle = JSON.parse(blob.getDataAsString());
    const paths = Object.keys(bundle).sort();
    const allowedSet = {};
    allowedPaths.forEach(p => { allowedSet[p] = true; });
    if (!paths.length || paths.some(p => !allowedSet[p] || bridgeIsProtectedPath_(p))) {
      return bridgeJsonResponse_({ ok: false, code: 'SCOPE_VIOLATION', error: 'El paquete contiene rutas no autorizadas o protegidas' });
    }

    const baseHead = bridgeGithubOk_('git/ref/heads/' + baseBranch).object.sha;
    const parent = bridgeGithubOk_('git/commits/' + baseHead);
    const tree = paths.map(p => {
      const entry = bundle[p];
      if (!entry || typeof entry.base64 !== 'string' || bridgeSha256_(Utilities.base64Decode(entry.base64)) !== entry.sha256) {
        throw Error('Huella de archivo inválida: ' + p);
      }
      const createdBlob = bridgeGithubOk_('git/blobs', 'post', { encoding: 'base64', content: entry.base64 });
      return { path: p, mode: '100644', type: 'blob', sha: createdBlob.sha };
    });

    const newTree = bridgeGithubOk_('git/trees', 'post', { base_tree: parent.tree.sha, tree: tree }).sha;
    const commit = bridgeGithubOk_('git/commits', 'post', {
      message: commitMessage,
      tree: newTree,
      parents: [baseHead]
    });

    const targetRef = 'git/ref/heads/' + targetBranch;
    const existing = bridgeGithubApi_(targetRef);
    if (existing.status === 404) {
      bridgeGithubOk_('git/refs', 'post', { ref: 'refs/heads/' + targetBranch, sha: commit.sha });
    } else if (existing.status === 200) {
      bridgeGithubOk_(targetRef, 'patch', { sha: commit.sha, force: false });
    } else {
      throw Error('No se pudo verificar la rama destino ' + targetBranch);
    }

    return bridgeJsonResponse_({
      ok: true,
      branch: targetBranch,
      sha: commit.sha,
      filesCount: paths.length
    });
  } catch (err) {
    return bridgeJsonResponse_({
      ok: false,
      code: 'BRIDGE_ERROR',
      error: err && err.message ? err.message : 'Error interno del puente'
    });
  } finally {
    lock.releaseLock();
  }
}
