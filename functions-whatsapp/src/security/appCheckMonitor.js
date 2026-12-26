'use strict';

async function evaluarAppCheck({
  req,
  res,
  verifyAppCheck,
  endpoint = 'wa_api',
  uid = '',
  enforce = process.env.GK_APP_CHECK_ENFORCE === '1',
  log = console.warn,
}) {
  if (typeof verifyAppCheck !== 'function') {
    return { ok: true, status: 'unconfigured', enforced: false };
  }
  const token = String(req.get?.('x-firebase-appcheck') || req.headers?.['x-firebase-appcheck'] || '').trim();
  if (!token) {
    res?.set?.('X-GK-AppCheck', 'missing');
    log(JSON.stringify({ ev: 'app_check_audit', endpoint, uid, status: 'missing', enforced: Boolean(enforce) }));
    return { ok: !enforce, status: 'missing', enforced: Boolean(enforce) };
  }
  try {
    const decoded = await verifyAppCheck(token);
    res?.set?.('X-GK-AppCheck', 'ok');
    return { ok: true, status: 'ok', appId: decoded?.appId || '', enforced: Boolean(enforce) };
  } catch (err) {
    res?.set?.('X-GK-AppCheck', 'invalid');
    log(JSON.stringify({
      ev: 'app_check_audit',
      endpoint,
      uid,
      status: 'invalid',
      code: err?.code || 'invalid_token',
      enforced: Boolean(enforce),
    }));
    return { ok: !enforce, status: 'invalid', enforced: Boolean(enforce) };
  }
}

module.exports = { evaluarAppCheck };
