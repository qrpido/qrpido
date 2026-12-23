// Parche quirurgico e idempotente SA-02 para public/edt.html y firestore.rules
// Garantiza 0 cambios fuera de CSP/versionado SA-02 y bloque aislado superapp_proyectos.
import fs from 'node:fs';

// 1. Parche public/edt.html
const htmlPath = 'public/edt.html';
let html = fs.readFileSync(htmlPath, 'utf8');
const htmlOriginal = html;

html = html.replace(/superapp-shell\.css\?v=sa1/g, 'superapp-shell.css?v=sa2');
html = html.replace(/superapp-shell\.mjs\?v=sa1/g, 'superapp-shell.mjs?v=sa2');

if (!html.includes('https://firestore.googleapis.com')) {
  html = html.replace(
    /connect-src 'self' /,
    "connect-src 'self' https://firestore.googleapis.com ",
  );
}

if (html !== htmlOriginal) {
  fs.writeFileSync(htmlPath, html, 'utf8');
  console.log('[SA-02] public/edt.html actualizado (v=sa2 + connect-src firestore).');
} else {
  console.log('[SA-02] public/edt.html ya estaba al dia.');
}

// 2. Parche firestore.rules (aditivo, sin tocar pyrorig_proyectos ni wa_*)
const rulesPath = 'firestore.rules';
let rules = fs.readFileSync(rulesPath, 'utf8');

if (!rules.includes('match /superapp_proyectos/{docId}')) {
  const bloqueSuperApp = `
    // ==========================================================
    // GEOKATU SUPER APP · TABLAS Y PERFILES DE PROYECTO (SA-02)
    // ==========================================================
    match /superapp_proyectos/{docId} {
      allow get: if isAuthenticated() && (
        isSuperAdmin() ||
        docId.matches('^' + request.auth.uid + '__[a-z0-9_-]{1,64}$')
      );
      allow list: if false;
      allow create, update: if isAuthenticated() &&
        docId.matches('^' + request.auth.uid + '__[a-z0-9_-]{1,64}$') &&
        request.resource.data.ownerUid == request.auth.uid &&
        request.resource.data.projectKey is string &&
        request.resource.data.projectKey.size() >= 1 &&
        request.resource.data.projectKey.size() <= 64 &&
        request.resource.data.perfil in ['comercio', 'finca', 'servicios', 'personal'] &&
        request.resource.data.modulosActivos is list &&
        request.resource.data.modulosActivos.size() <= 20 &&
        request.resource.data.tablasJson is string &&
        request.resource.data.tablasJson.size() <= 200000 &&
        request.resource.data.actualizadoEnMs is int;
      allow delete: if isAuthenticated() &&
        docId.matches('^' + request.auth.uid + '__[a-z0-9_-]{1,64}$');
    }
`;

  const idxLast = rules.lastIndexOf('}');
  const idxSecondLast = rules.lastIndexOf('}', idxLast - 1);
  if (idxSecondLast === -1) {
    throw new Error('No se encontro cierre de match /databases/{database}/documents en firestore.rules');
  }
  rules = rules.slice(0, idxSecondLast) + bloqueSuperApp + '\n' + rules.slice(idxSecondLast);
  fs.writeFileSync(rulesPath, rules, 'utf8');
  console.log('[SA-02] firestore.rules actualizado con bloque aislado superapp_proyectos.');
} else {
  console.log('[SA-02] firestore.rules ya contiene superapp_proyectos.');
}
