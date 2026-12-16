import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  validarOrdenBuzon
} from '../../functions-edt/server/contrato-buzon.mjs';

const pid = 'proyecto-prueba-01';

function orden(mode = 'update') {
  return {
    protocol: 'EDT-BRIDGE/1',
    projectId: pid,
    orderId: randomUUID(),
    op: 'importar_lote',
    payload: {
      onDuplicate: mode,
      tickets: [{ id:'GK-33', proof:'Evidencia' }]
    }
  };
}

for (const mode of [
  'skip','update','fill_missing_proof'
]) {
  test('GK-57 acepta '+mode, () => {
    const r = validarOrdenBuzon(orden(mode),pid);
    assert.equal(r.ok,true);
    assert.equal(r.mode,mode);
  });
}

test('GK-57 admite cualquier proyecto autorizado',()=>{
  const o=orden();
  o.projectId='nuevo-proyecto-2027';
  assert.equal(
    validarOrdenBuzon(o,o.projectId).ok,true
  );
});

test('GK-57 rechaza proyecto diferente',()=>{
  assert.equal(
    validarOrdenBuzon(orden(),'proyecto-ajeno').error,
    'PROYECTO_NO_AUTORIZADO'
  );
});

test('GK-57 rechaza modo desconocido',()=>{
  assert.equal(
    validarOrdenBuzon(orden('desconocido'),pid).ok,
    false
  );
});

test('GK-57 conserva skip predeterminado',()=>{
  const o=orden();
  delete o.payload.onDuplicate;
  assert.equal(validarOrdenBuzon(o,pid).mode,'skip');
});

test('GK-57 protege evidencia humana',()=>{
  const o=orden('fill_missing_proof');
  o.payload.tickets[0].state='aprobado';
  assert.equal(
    validarOrdenBuzon(o,pid).error,
    'RECUPERACION_CAMPOS_INVALIDOS'
  );
});

test('GK-57 rechaza evidencia vacía',()=>{
  const o=orden('fill_missing_proof');
  o.payload.tickets[0].proof='  ';
  assert.equal(
    validarOrdenBuzon(o,pid).error,
    'EVIDENCIA_INVALIDA'
  );
});

test('GK-57 rechaza duplicados',()=>{
  const o=orden();
  o.payload.tickets.push({id:'GK-33'});
  assert.equal(
    validarOrdenBuzon(o,pid).error,
    'TICKET_DUPLICADO'
  );
});

test('GK-57 rechaza lotes mayores a 100',()=>{
  const o=orden();
  o.payload.tickets=Array.from(
    {length:101},(_,i)=>({id:'TK-'+i})
  );
  assert.equal(
    validarOrdenBuzon(o,pid).error,
    'LOTE_INVALIDO'
  );
});

test('GK-57 admite formato plan anidado',()=>{
  const o=orden();
  o.payload.plan={
    projectId:pid,tickets:o.payload.tickets
  };
  delete o.payload.tickets;
  assert.equal(validarOrdenBuzon(o,pid).ok,true);
});

test('GK-57 rechaza plan de otro proyecto',()=>{
  const o=orden();
  o.payload.plan={projectId:'otro-proyecto'};
  assert.equal(validarOrdenBuzon(o,pid).ok,false);
});

test('GK-57 rechaza operación diferente',()=>{
  const o=orden();
  o.op='crear_proyecto';
  assert.equal(validarOrdenBuzon(o,pid).ok,false);
});

test('GK-57 rechaza identificador inválido',()=>{
  const o=orden();
  o.orderId='orden-repetida';
  assert.equal(validarOrdenBuzon(o,pid).ok,false);
});
