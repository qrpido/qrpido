import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { proponerDireccionPiro, escenasDireccionPiro } from '../../public/piro-direccion-v1.js';

const idea = JSON.parse(readFileSync(new URL('./direccion-telefono-fixture.json', import.meta.url), 'utf8'));
const toma = (p, id) => p.tomas.find(t => t.beatId === id);
const compilar = () => proponerDireccionPiro(idea);

test('idea teléfono produce 9 tomas editables y JSON determinista', () => {
  const p = compilar();
  assert.deepEqual(p, compilar());
  assert.equal(p.tomas.length, 9);
  assert.equal(p.duracion, 12.05);
  assert.deepEqual(p.lineaTiempo.map(t => t.inicio), [0,2.5,4.1,5.2,6.1,7.95,8.85,10.05,10.85]);
  const escenas = escenasDireccionPiro(p);
  assert.deepEqual(JSON.parse(JSON.stringify(escenas)), escenas);
  const original = escenas[0].actores[0].id;
  escenas[0].actores[0].id = 'cambio'; assert.equal(p.tomas[0].escena.actores[0].id, original);
  assert.equal(idea.beats.length, 9);
});

test('camina/frena, ropa, descubre ausencia, sospecha y escucha con boca cerrada', () => {
  const p = compilar(), entrada = toma(p,'entrada').escena, busca=toma(p,'busca'), descubre=toma(p,'no_esta'), pregunta=toma(p,'pregunta');
  assert.deepEqual(entrada.eventos_actuacion.map(e=>e.actuacion), ['caminar','ninguna']);
  assert.ok(entrada.eventos_actuacion[0].t+entrada.eventos_actuacion[0].dur <= entrada.eventos_actuacion[1].t);
  assert.equal(busca.escena.actores[0].cuerpo,'cuerpo_con_bolsillos');
  assert.match(busca.notas[0],/^GESTO_MANUAL/);
  assert.equal(busca.escena.eventos_objetos.length,0);
  assert.equal(descubre.intencionCamara,'primer_plano');
  assert.equal(toma(p,'sospecha').escena.eventos_actuacion[0].mirada,'interlocutor');
  assert.equal(pregunta.escena.hablante,'per_busca');
  assert(pregunta.escena.eventos_actuacion.some(e=>e.actorId==='per_sostiene' && e.t>0 && e.t<pregunta.escena.duracion));
  assert.equal(pregunta.escena.actores.find(a=>a.id==='per_sostiene').boca,'boca_cerrada');
});

test('plano/contraplano cambian con el interlocutor, el objeto persiste y la toma detalle pide recorte', () => {
  const p=compilar(), pregunta=toma(p,'pregunta'), responde=toma(p,'responde'), detalle=toma(p,'detalle'), reaccion=toma(p,'reacciona');
  assert.equal(pregunta.escena.camara,'ots_der');
  assert.equal(responde.escena.camara,'ots_izq');
  assert.equal(responde.escena.hablante,'per_sostiene');
  assert.equal(reaccion.escena.hablante,'ninguno');
  assert.equal(toma(p,'silencio').escena.hablante,'ninguno');
  assert.equal(toma(p,'silencio').escena.texto,'');
  assert.equal(reaccion.escena.eventos_objetos[0].actorId,'per_sostiene');
  assert.equal(detalle.escena.eventos_objetos[0].id,'telefono_lab');
  assert.equal(detalle.escena.eventos_objetos[0].anclaje,'mano_del');
  assert.equal(detalle.escena.eventos_objetos[0].t,0);
  assert.equal(detalle.escena.camara,'rack_focus');
  assert.match(detalle.notas[0],/^ENCUADRE_MANUAL/);
  assert.equal(responde.escena.eventos_objetos[0].id,'telefono_lab');
});

test('regenerar conserva ajustes bloqueados byte por byte y usa su continuidad real', () => {
  const anterior=compilar(), manual=toma(anterior,'reacciona');
  manual.bloqueada=true;
  manual.escena.camara='centro';
  manual.escena.duracion=2.25;
  manual.escena.actores[1].rotCab=-6.5;
  manual.escena.eventos_objetos[0].anclaje='mano_tras';
  const otra=JSON.parse(JSON.stringify(idea));
  const edit=otra.beats.find(b=>b.id==='reacciona');
  edit.anclaje='bolsillo';edit.duracion=1.1;
  otra.beats.find(b=>b.id==='pregunta').texto='¿Lo tienes tú?';
  const p=proponerDireccionPiro(otra,anterior);
  assert.equal(JSON.stringify(toma(p,'reacciona')),JSON.stringify(manual));
  assert.equal(toma(p,'detalle').escena.eventos_objetos[0].anclaje,'mano_tras');
  assert.equal(toma(p,'pregunta').escena.texto,'¿Lo tienes tú?');
  assert.notEqual(p.lineaTiempo.find(t=>t.beatId==='detalle').inicio,anterior.lineaTiempo.find(t=>t.beatId==='detalle').inicio);
});

test('toma bloqueada huérfana no se borra; se marca para reubicar', () => {
  const anterior=compilar(), manual=toma(anterior,'no_esta');
  manual.bloqueada=true;manual.escena.eventos_actuacion[0].ojos='triste';
  const p=proponerDireccionPiro({...idea,beats:idea.beats.filter(b=>b.id!=='no_esta')}, anterior);
  assert.deepEqual(p.tomas.at(-1),manual);
  assert.equal(p.incidencias[0].codigo,'BLOQUEADA_SIN_BEAT');
});

test('rechaza IDs repetidos, referencias inventadas y escenas inválidas', () => {
  assert.throws(()=>proponerDireccionPiro({...idea,beats:[idea.beats[0],idea.beats[0]]}),/duplicado/);
  assert.throws(()=>proponerDireccionPiro({...idea,beats:[{id:'falso',tipo:'detalle',actor:'per_busca',prop:'inventado'}]}),/prop no declarado/);
  assert.throws(()=>proponerDireccionPiro({...idea,beats:[{id:'falso',tipo:'mirada',actor:'per_busca',objetivo:'per_busca'}]}),/objetivo inexistente/);
  assert.throws(()=>proponerDireccionPiro({...idea,beats:[{id:'falso',tipo:'pausa',duracion:.25}]}),/duración/);
  assert.throws(()=>proponerDireccionPiro({...idea,personajes:[{id:'per_busca',posicion:'izq'},{id:'per_sostiene',posicion:'izq'}]}),/cada lado/);
});
