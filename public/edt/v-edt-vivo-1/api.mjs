const ORIGINS = new Set(['https://www.geokatu.com', 'https://geokatu.com']);
const SITE_KEY = '6LdAZJItAAAAAARScdcSbAMVHuxp8JXuF6WRu-18';
let auth, authSdk, appCheckInst, checkSdk, currentUser = null;

export async function bootFirebase(onUser) {
  if (!ORIGINS.has(location.origin)) throw Error('ORIGEN_NO_AUTORIZADO');
  const [{ app }, aSdk, cSdk] = await Promise.all([
    import('/firebase-config.js'),
    import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-check.js')
  ]);
  authSdk = aSdk; checkSdk = cSdk;
  appCheckInst = cSdk.initializeAppCheck(app, {
    provider: new cSdk.ReCaptchaV3Provider(SITE_KEY),
    isTokenAutoRefreshEnabled: true
  });
  auth = aSdk.getAuth(app);
  if (typeof aSdk.getRedirectResult === 'function') {
    void aSdk.getRedirectResult(auth).catch(() => {});
  }
  return aSdk.onAuthStateChanged(auth, u => { currentUser = u || null; onUser(currentUser); });
}

export async function loginGoogle() {
  const g = new authSdk.GoogleAuthProvider();
  g.setCustomParameters({ prompt: 'select_account' });
  try { return (await authSdk.signInWithPopup(auth, g)).user; }
  catch (e) {
    if (e?.code === 'auth/popup-blocked' || e?.code === 'auth/operation-not-supported-in-this-environment') {
      await authSdk.signInWithRedirect(auth, g); return null;
    }
    throw e;
  }
}

export const loginEmail = (e, p) => authSdk.signInWithEmailAndPassword(auth, e.trim(), p);
export const registerEmail = async (e, p) => {
  const r = await authSdk.createUserWithEmailAndPassword(auth, e.trim(), p);
  await authSdk.sendEmailVerification(r.user).catch(() => {});
  return r.user;
};
export const resetPassword = e => authSdk.sendPasswordResetEmail(auth, e.trim());
export const resendVerification = () => currentUser ? authSdk.sendEmailVerification(currentUser) : Promise.resolve();
export const logout = () => authSdk.signOut(auth);

async function post(path, body) {
  if (!currentUser) throw Object.assign(Error('NO_AUTENTICADO'), { status: 401 });
  const [idTok, ac] = await Promise.all([
    currentUser.getIdToken(),
    checkSdk.getToken(appCheckInst, false).catch(e => { throw Error('APP_CHECK:' + (e?.code || e?.message || 'err')); })
  ]);
  const r = await fetch(new URL(path, location.origin), {
    method: 'POST', cache: 'no-store', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + idTok, 'X-Firebase-AppCheck': ac.token },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(data.message || data.error || ('HTTP_' + r.status)), { status: r.status, code: data.error });
  return data;
}

export const syncApi = p => post('/edt-api/cuenta/sync', p);
export const agentLink = p => post('/edt-api/agente/vinculos', p);
export const agentRun = p => post('/edt-api/agente/ejecucion', p);
export const bridgeKeys = p => post('/edt-api/puente/llaves', p);
