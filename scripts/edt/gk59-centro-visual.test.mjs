import test from 'node:test';
import assert from 'node:assert/strict';

import {
 renderCentroVisual
} from '../../public/edt/v-edt-vivo-1/centro-visual.mjs';

const el=(tag,attrs,...kids)=>({tag,attrs,kids});

const view=(mb={},lang='es')=>renderCentroVisual({
 el,
 lang,
 online:false,
 bridgeKeys:[
  {active:true,secret:'NO_FILTRAR'}
 ],
 proj:{
  project:{
   id:'demo',
   mailbox:{provider:'drive',...mb}
  },
  tickets:[]
 }
});

const text=(...args)=>JSON.stringify(view(...args));

test('GK59-C2 desplegable',()=>{
 assert.equal(view().kids[0].tag,'summary');
});

test('GK59-C2 idioma',()=>{
 assert.match(text({},'en'),/Information center/);
});

test('GK59-C2 destinos',()=>{
 assert.match(text(),/Ver destinos · 15/);
});

test('GK59-C2 privacidad',()=>{
 assert.doesNotMatch(
  text(),
  /NO_FILTRAR|Último envío confirmado/
 );
});

test('GK59-C2 conflicto',()=>{
 assert.match(
  text({lastSyncError:'CONFLICTO_EDICION_DRIVE'}),
  /Conflicto/
 );
});
