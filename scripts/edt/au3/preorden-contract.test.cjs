const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {test}=require('node:test');
const code=fs.readFileSync(process.env.EDT_AU3_WA_APP||path.resolve('public/wa-cmv/app.js'),'utf8');
const start=code.indexOf('  function vistaConfirmacionPreorden');
const end=code.indexOf('  function renderizar(estado)',start);
const {vista,solicita,aplica}=vm.runInNewContext(code.slice(start,end)+'\n({vista:vistaConfirmacionPreorden,solicita:solicitarConfirmacionPreorden,aplica:aplicarAcuseConfirmacionPreorden})');
const fixture=()=>[{comercioId:'lola-sintetica',colaOffline:[]},{comercioId:'lola-sintetica',preordenId:'demo-1',estado:'pendiente_confirmacion'}];
const ack=(estado,o={})=>({estado,comercioId:'lola-sintetica',preordenId:'demo-1',tsSolicitud:10,...o});
test('offline y recarga no muestran éxito ni duplican operación',()=>{
  const [e,p]=fixture(); assert(solicita(e,p,10));assert.equal(p.estado,'pendiente_confirmacion');
  assert.equal(vista(e,p),'Pendiente de confirmación del servidor');
  const [ee,pp]=JSON.parse(JSON.stringify([e,p]));assert(!solicita(ee,pp,20));assert.equal(ee.colaOffline.length,1);
});
test('acuse exige correlación y recibo, se procesa una vez',()=>{
  const [e,p]=fixture();solicita(e,p,10);
  for(const a of [ack('confirmada'),ack('confirmada',{reciboId:'r',tsSolicitud:20}),ack('confirmada',{reciboId:'r',comercioId:'otro'}),ack('confirmada',{reciboId:'r',preordenId:'otra'})])assert(!aplica(e,p,a));
  assert.equal(e.colaOffline.length,1);
  const rc=ack('confirmada',{reciboId:'r-1'});assert(aplica(e,p,rc));assert.equal(vista(e,p),'Confirmada');assert(!aplica(e,p,rc));
});
test('rechazo visible y confirmado histórico sin recibo no acreditado',()=>{
  const [e,p]=fixture();solicita(e,p,10);assert(aplica(e,p,ack('rechazada')));
  assert.equal(vista(e,p),'Rechazada');assert.equal(e.colaOffline.length,0);
  const [e2,p2]=fixture();p2.estado='confirmada';assert.equal(vista(e2,p2),'Sin acuse verificable');assert(!solicita(e2,p2,10));
});
