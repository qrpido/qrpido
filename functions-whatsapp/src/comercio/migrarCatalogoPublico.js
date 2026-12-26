'use strict';
const { sincronizarComercio } = require('./catalogoPublico');
const { idValido } = require('./pedidos');

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const confirmar = args.includes('--confirmar');
    const uid = args.find((a) => !a.startsWith('--')) || '';
    const admin = require('firebase-admin');
    if (!admin.apps.length) admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'geo-katu' });
    const db = admin.firestore();

    const uids = [];
    if (uid) {
      if (!idValido(uid)) throw new Error('UID_INVALIDO');
      uids.push(uid);
    } else {
      const snap = await db.collection('Directorio').select().get();
      for (const d of snap.docs) uids.push(d.id);
    }

    const resumen = [];
    for (const id of uids) {
      const r = await sincronizarComercio(db, id, { confirmar });
      if (r.actualizados || r.eliminados || uid) resumen.push(r);
    }
    console.log(JSON.stringify({ confirmar, comerciosRevisados: uids.length, cambios: resumen }, null, 2));
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
