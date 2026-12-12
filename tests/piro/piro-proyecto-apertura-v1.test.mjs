import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const src = await readFile(new URL('../../public/piro-proyecto-apertura-v1.js', import.meta.url), 'utf8');
const {resolverAperturaPiro: abrir, revisarGuardadoPiro: guardar, revisionBibliotecaPiro: revision} = await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const r = (data, origen='nube') => ({success:true, origen, data});
const ctx = {proyectoId:'estudio_nuevo', docId:'bib_estudio_nuevo', online:true};
const bib = (mod={})=> ({id:ctx.docId,meta_proyecto:{id:ctx.proyectoId},personajes:[],escenarios:[],guiones:[{id:'ep003',escenas:[{id:'sc1'}]}],_doc_rev:5,...mod});
test('Proyecto inexistente y lectura fallida no pueden convertirse en proyectos nuevos', ()=>{
 for(const remoto of [r(null), {success:false,error:'Sesión no autorizada'}, r(bib(),'fallback_local'),r({personajes:[]} )]){
  const a=abrir({...ctx,remoto,episodioSolicitado:'ep016'});
  assert.equal(a.edicion,false);
  assert.equal(a.episodio,null);
  assert.equal(guardar(a,r(null),a.biblioteca).ok,false);
 }
});
test('Un proyecto nuevo exige intención del Shell y ausencia confirmada', ()=>{
 assert.equal(abrir({...ctx,remoto:r(null),provision:ctx.docId}).estado,'nuevo');
 assert.equal(abrir({...ctx,remoto:r(null),provision:'bib_otro'}).edicion,false);
 assert.equal(abrir({...ctx,remoto:r(null),provision:ctx.docId,online:false}).edicion,false);
 assert.equal(abrir({...ctx,remoto:r(null),cache:bib(),provision:ctx.docId}).edicion,false);
});
test('No abre silenciosamente ep003 cuando pidieron ep016', ()=>{
 const a=abrir({...ctx,remoto:r(bib()),episodioSolicitado:'ep016'});
 assert.equal(a.estado,'episodio_no_encontrado');assert.equal(a.episodio,null);assert.equal(a.biblioteca.guiones[0].id,'ep003');
 assert.equal(abrir({...ctx,remoto:r(bib())}).episodio,'ep003');
});
test('La biblioteca vacía que se confirmó en nube no inventa un primer episodio', ()=>{
 const a=abrir({...ctx,remoto:r(bib({guiones:[]}))});
 assert.equal(a.estado,'sin_episodios');assert.equal(a.edicion,true);assert.deepEqual(a.biblioteca.guiones,[]);
});
test('Biblioteca de otro proyecto, ajena o sin acceso no carga datos ni escribe', ()=>{
 for(const remoto of [r(bib({id:'bib_otro'})),r(bib({meta_proyecto:{id:'otro'}}))]){
  const a=abrir({...ctx,remoto});assert.equal(a.episodio,null);assert.equal(a.edicion,false);
 }
 const acceso=abrir({...ctx,remoto:{success:false,error:'permission-denied'},cache:bib()});
 assert.equal(acceso.estado,'sin_acceso');assert.deepEqual(acceso.biblioteca.guiones,[]);
});
test('Una copia offline se mantiene diferenciada y de solo lectura', ()=>{
 const a=abrir({...ctx,online:false,cache:bib(),episodioSolicitado:'ep003'});
 assert.equal(a.estado,'local');assert.equal(a.episodio,'ep003');assert.equal(a.edicion,false);
});
test('Un sharded pendiente no es un episodio vacío editable', ()=>{
 const a=abrir({...ctx,remoto:r(bib({guiones:[{id:'ep003',_ep_sharded:true,escenas:[],_ep_clips_count:4}]}))});
 assert.equal(a.estado,'episodio_pendiente');assert.equal(a.edicion,false);
});
test('Revisión adelantada, carga fallida o borrado concurrente bloquean escritura', ()=>{
 const a=abrir({...ctx,remoto:r(bib())});
 assert.equal(guardar(a,r(bib()),bib()).ok,true);
 assert.equal(guardar(a,r(bib({_doc_rev:6})),bib()).motivo,'conflicto_revision');
 assert.equal(guardar(a,r(bib(),'fallback_local'),bib()).motivo,'revalidacion_no_disponible');
 assert.equal(guardar(a,r(null),bib()).motivo,'conflicto_revision');
 assert.equal(guardar(a,r(bib()),bib({guiones:[]})).motivo,'biblioteca_vacia');
});
test('Alta no repite escritura si otra sesión creó la biblioteca', ()=>{
 const a=abrir({...ctx,provision:ctx.docId,remoto:r(null)});
 assert.equal(guardar(a,r(null),bib()).ok,true);
 assert.equal(guardar(a,r(bib()),bib()).motivo,'conflicto_creacion');
});
test('Revisión histórica compara contenido, estable frente al orden de claves', ()=>{
 assert.equal(revision({a:1,b:{c:true,d:2}}),revision({b:{d:2,c:true},a:1}));
 assert.notEqual(revision({a:1,b:{c:true,d:2}}),revision({b:{d:3,c:true},a:1}));
});
