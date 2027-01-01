import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {cuenta61} from '../../functions-edt/server/drive61-cuenta.mjs'

function sim(){
 const m=new Map()
 const origin='https://www.geokatu.com'

 const env={
  EDT_DRIVE61_ON:'true',
  EDT_DRIVE61_ORIGIN:origin,
  EDT_DRIVE61_MASTER:randomBytes(32).toString('hex'),
  EDT_DRIVE61_CLIENT_ID:'demo',
  EDT_DRIVE61_CLIENT_SECRET:'demo'
 }

 const db={
  collection:()=>({doc:id=>id}),
  runTransaction:fn=>fn({
   get:k=>({
    exists:m.has(k),
    data:()=>m.get(k)
   }),
   set:(k,v)=>m.set(k,v),
   delete:k=>m.delete(k)
  })
 }

 const f={n:0}

 async function http(url){
  f.n++

  if(url.endsWith('/revoke'))
   return new Response(null,{
    status:f.fail?503:200
   })

  if(url.includes('/about?'))
   return Response.json({
    user:{permissionId:'uno'}
   })

  return Response.json({
   access_token:'temporal',
   refresh_token:'privado',
   scope:'https://www.googleapis.com/auth/drive.file'
  })
 }

 const run=(op,uid='A',extra={})=>cuenta61({
  db,uid,env,origin,http,
  input:{
   action:'drive61',op,
   ...(op==='conectar'?{code:'demo'}:{})
  },
  ...extra
 })

 return {run,m,f}
}

test('GK61 C4 cerrado por defecto',async()=>{
 const {run,f}=sim()

 assert.equal(
  (await run('conectar','A',{env:{}})).ok,
  false
 )

 assert.equal(
  (await run('conectar','A',{origin:'otro'})).ok,
  false
 )

 assert.equal(f.n,0)
})

test('GK61 C4 rechaza identidad del cliente',async()=>{
 const {run}=sim()

 const input={
  action:'drive61',op:'estado',uid:'B'
 }

 assert.equal(
  (await run('estado','A',{input})).ok,
  false
 )
})

test('GK61 C4 separación y respuesta pública',async()=>{
 const {run,m}=sim()

 assert.deepEqual(await run('conectar'),{
  ok:true,state:'active',connected:true
 })

 assert.equal(
  (await run('estado','B')).connected,false
 )

 assert.equal(
  (await run('estado')).connected,true
 )

 assert.ok(!JSON.stringify([...m]).includes('privado'))
})

test('GK61 C4 evita reemplazo',async()=>{
 const {run,f}=sim()

 await run('conectar')
 const n=f.n

 assert.equal(
  (await run('conectar')).error,
  'VINCULO_EXISTENTE'
 )

 assert.equal(f.n,n)
})

test('GK61 C4 revocación pendiente y reintento',async()=>{
 const {run,f,m}=sim()

 await run('conectar')
 f.fail=true

 assert.equal(
  (await run('revocar')).error,
  'REVOCACION_PENDIENTE'
 )

 assert.equal(
  (await run('estado')).connected,false
 )

 f.fail=false

 assert.equal((await run('revocar')).state,'off')
 assert.equal(m.size,0)
})

import {panelDrive61} from '../../public/edt/v-edt-vivo-1/drive61.mjs'
const client8='123-test.apps.googleusercontent.com'
const off8={ok:true,state:'off',connected:false,clientId:client8}
const active8={ok:true,state:'active',connected:true}
function fixture8(result=off8,lang='es'){
 const doc={createElement:()=>({isConnected:true,setAttribute(){},append(...children){this.children=children}})}
 const x={uid:'a',allowed:true,calls:[],loads:0}
 const api=async p=>{x.calls.push(p);return p.op==='estado'?result:active8}
 const load=async()=>{x.loads++;return {initCodeClient:cfg=>({requestCode(){x.cfg=cfg}})}}
 const box=panelDrive61({lang,uid:'a',currentUid:()=>x.uid,permitido:()=>x.allowed,api,load,doc})
 return Object.assign(x,{box,msg:box.children[2],click:box.children[3].onclick})
}
test('GK61 8A estado solo expone el identificador público',async()=>{
 const origin='https://www.geokatu.com'
 const env={EDT_DRIVE61_ON:'true',EDT_DRIVE61_ORIGIN:origin,EDT_DRIVE61_CLIENT_ID:client8,
  EDT_DRIVE61_MASTER:'a'.repeat(64),EDT_DRIVE61_CLIENT_SECRET:'mock'}
 const db={collection:()=>({doc:()=>1}),runTransaction:fn=>fn({get:()=>({exists:false})})}
 const run=()=>cuenta61({db,uid:'a',input:{action:'drive61',op:'estado'},env,origin})
 assert.deepEqual(await run(),off8)
 delete env.EDT_DRIVE61_MASTER
 assert.equal((await run()).clientId,undefined)
})
test('GK61 8A sin red al montar o en local',async()=>{
 const x=fixture8()
 x.allowed=false
 await x.click()
 assert.deepEqual(x.calls,[])
 assert.equal(x.loads,0)
})
test('GK61 8A permiso limitado y una sola entrega',async()=>{
 const x=fixture8()
 await x.click()
 const p=x.click()
 await x.click()
 assert.equal(x.cfg.scope,'https://www.googleapis.com/auth/drive.file')
 assert.equal(x.cfg.include_granted_scopes,false)
 x.cfg.callback({code:'ejemplo'})
 x.cfg.callback({code:'repetido'})
 await p
 assert.deepEqual(x.calls,[{action:'drive61',op:'estado'},{action:'drive61',op:'conectar',code:'ejemplo'}])
 assert.match(x.msg.textContent,/Cuenta vinculada/)
})
test('GK61 8A cambio de usuario durante autorización',async()=>{
 const x=fixture8()
 await x.click()
 const p=x.click()
 x.uid='b'
 x.cfg.callback({code:'anterior'})
 await p
 assert.equal(x.calls.length,1)
})
test('GK61 8A cancelación y respuesta tardía',async()=>{
 const x=fixture8()
 await x.click()
 const p=x.click()
 x.old=x.cfg
 x.cfg.error_callback({})
 await p
 await x.click()
 const again=x.click()
 const newer=x.cfg
 x.old?.callback({code:'tarde'})
 newer.error_callback({})
 await again
 assert.match(x.msg.textContent,/cancelada/)
 assert.equal(x.calls.length,2)
})
test('GK61 8A cuenta activa en inglés sin cargar Google',async()=>{
 const x=fixture8(active8,'en')
 await x.click()
 assert.equal(x.loads,0)
 assert.match(x.msg.textContent,/Account linked/)
})
test('GK61 8A estado inconsistente o sin configuración',async()=>{
 for(const r of [{...off8,connected:true},{...off8,clientId:''},{ok:false}]){
  const x=fixture8(r)
  await x.click()
  assert.equal(x.loads,0)
  assert.doesNotMatch(x.msg.textContent,/Cuenta vinculada/)
 }
})
test('GK61 8A vista retirada no transmite códigos',async()=>{
 const x=fixture8()
 await x.click()
 const p=x.click()
 x.box.isConnected=false
 x.cfg.callback({code:'anterior'})
 await p
 assert.equal(x.calls.length,1)
})

import {createRequire as createRequire8c} from 'node:module'
const runtime8c=createRequire8c(import.meta.url)('../../functions-edt/runtime.cjs')
const names8c=['EDT_DRIVE61_MASTER','EDT_DRIVE61_CLIENT_SECRET']
function mount8c(flag){
 const env=flag===undefined?{}:{EDT_DRIVE61_ON:flag}
 return runtime8c.mount({env,driveSecret:'prueba-inspeccion',onRequest:opts=>opts})
}
test('GK61 8C apagado por defecto',()=>{
 for(const flag of [undefined,'false','1','TRUE',true])
  assert.deepEqual(mount8c(flag).edtCuentaSync.secrets||[],[])
})
test('GK61 8C solo dos referencias y sin valores',()=>{
 assert.deepEqual(mount8c('true').edtCuentaSync.secrets,names8c)
})
test('GK61 8C sin cambios en otras funciones',()=>{
 const off=mount8c(),on=mount8c('true')
 assert.ok(on.edtPuenteOrden)
 for(const [name,opts] of Object.entries(on)){
  if(name==='edtCuentaSync')continue
  assert.deepEqual(opts,off[name])
  assert(!(opts.secrets||[]).some(k=>names8c.includes(k)))
 }
})
test('GK61 8C mantiene opciones y evita propagar secretos',()=>{
 const {secrets,...rest}=mount8c('true').edtCuentaSync
 assert.deepEqual(rest,mount8c().edtCuentaSync)
 assert.equal(rest.cors,false)
 assert.equal(rest.region,'us-central1')
})

import {readFileSync as read8m} from 'node:fs'
const get8m=name=>read8m(new URL('../../'+name,import.meta.url),'utf8')
const html8m=get8m('public/edt.html')
const host8m=[].concat(JSON.parse(get8m('firebase.json')).hosting)[0]
test('GK61 8M GIS limitado y CSP conservada',()=>{
 const c=html8m.match(/<meta[^>]*Content-Security-Policy[^>]*>/i)[0]
 for(const [key,path] of [['script-src','client'],['connect-src',''],['style-src','style']]){
  const list=c.split(';').find(d=>d.trim().startsWith(key+' ')).trim().split(/\s+/)
  assert(list.includes('https://accounts.google.com/gsi/'+path))
  assert(!list.includes('*'))
  if(key==='script-src')assert(!list.includes("'unsafe-inline'")&&!list.includes("'unsafe-eval'"))
 }
 for(const key of ['default-src','object-src','base-uri','form-action'])assert(c.includes(key+" 'none'"))
})
test('GK61 8M versiones de recursos públicos',()=>{
 for(const n of ['app.mjs','edt-vivo.css'])assert(new RegExp(n.replace(/\./g,'\\.')+'\\?v=[a-z0-9._-]+','i').test(html8m))
 assert(get8m('public/edt/v-edt-vivo-1/app.mjs').includes('EDT-Studio.es-en.json?v=gk618m'))
})
test('GK61 8M ventanas OAuth limitadas a EDT',()=>{
 const rules=host8m.headers.filter(r=>r.headers.some(h=>h.key==='Cross-Origin-Opener-Policy'&&h.value==='same-origin-allow-popups'))
 assert.deepEqual(rules.map(r=>r.source).sort(),['/','/edt','/edt.html','/index.html'])
})
test('GK61 8M ruta local de sincronización',()=>{
 const route=host8m.rewrites.find(r=>r.source==='/edt-api/cuenta/sync')
 assert.equal(route.function.functionId,'edtCuentaSync')
 assert.equal(route.function.region,'us-central1')
})
