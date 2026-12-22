'use strict';
const version = 'v25.0';
const base = 'https://graph.facebook.com/' + version + '/';
function check(ok, code = 'DATOS_INVALIDOS') {
  if (!ok) throw Object.assign(new Error(code), { publicCode: code });
}
async function graph(path, token, body, transport = fetch) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  let response, result;
  try {
    const oauth = path === 'oauth/access_token';
    // Nunca registrar la URL completa, ni propagar errores del cliente HTTP.
    const endpoint = base + path + (oauth ? '?' + new URLSearchParams(body) : '');
    response = await transport(endpoint, {
      method: body && !oauth ? 'POST' : 'GET',
      headers,
      body: body && !oauth ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(9000),
      redirect: 'error',
    });
    result = await response.json();
  } catch {
    check(false, 'META_INCIERTO');
  }
  check(response.status < 500, 'META_INCIERTO');
  check(response.ok && !result.error, 'META_RECHAZO_' + Number(result.error?.code || response.status));
  return result;
}
module.exports = { version, check, graph };
