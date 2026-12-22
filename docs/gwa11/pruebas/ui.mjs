import {chromium} from 'playwright-core'
import bin from '@sparticuz/chromium'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser=await chromium.launch({args:bin.args,executablePath:await bin.executablePath(),headless:true})
const page=await browser.newPage({viewport:{width:375,height:740}})
page.setDefaultTimeout(4000)
let errors=[],human=false,epoch=0,sent=false,connected=false
page.on('pageerror',e=>{errors.push(String(e));console.log('ERROR',e.message)})
await page.route('**/*',r=>{
 const u=new URL(r.request().url()),p=u.pathname
 const js=body=>r.fulfill({body,contentType:'text/javascript'})
 if(u.hostname==='connect.facebook.net')return js('window.FB={init(){},login(cb,opts){window.options=opts;cb({authResponse:{code:"simulado"}})}}')
 if(p.includes('/sdk/'))return js('')
 if(p==='/__/firebase/init.js')return js(`
 const u={uid:'prueba123',email:'prueba@example.org',getIdToken:async()=>'fake'}
 const noop=()=>{}
 const fake={onSnapshot(cb){cb({docs:[{id:'a'.repeat(64),data:()=>({masked:'•••• 1234',last:Date.now(),until:Date.now()+7200000,human:false,revision:1})}]});return noop},doc(){return fake},collection(){return fake},where(){return fake},orderBy(){return fake},limit(){return fake},get:async()=>({data:()=>({rol:'superadmin'}),exists:true,forEach(){},docs:[],empty:true}),set:async()=>{},update:async()=>{}}
 window.firebase={apps:[1],auth:()=>({currentUser:u,getRedirectResult:async()=>null,onAuthStateChanged:cb=>setTimeout(()=>cb(u),0)}),firestore:()=>fake}
 `)
 if(p.startsWith('/api/')){
 const action=p.split('/').pop(),b=r.request().postDataJSON?.()||{}
 if(action==='control'){human=b.human;epoch++}
 if(action==='enviar')sent=true
 if(action==='finalizar')connected=true
 return r.fulfill({json:{ok:true,providers:{openai:{model:'gpt-6-luna'}},provider:'openai',meta:{},items:[{id:'a',text:'¿A qué hora cierran?',dir:'in',at:Date.now()},...(sent?[{id:'b',text:'A las seis',dir:'owner',at:Date.now(),status:'accepted'}]:[])],human,epoch,until:Date.now()+7200000,status:'accepted',appId:'123456',configId:'222222',nonce:'test',version:'v25.0'}})
 }
 const f='public'+p
 if(fs.existsSync(f))return r.fulfill({path:f})
 return r.abort()
})
try{
await page.goto('https://katu.test/geokatu-whatsapp-cmv.html')
await page.click('[data-tab="handoff"]')
await page.click('#v-list button')
await page.waitForSelector('#v-log p')
await page.click('#v-control')
await page.fill('#v-text','A las seis')
await page.click('#v-send')
await page.waitForSelector('#v-log .out')
assert(sent)
assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('A las seis')),false)
console.log('Chat móvil',await page.locator('#v-log').innerText(),await page.locator('#wa11').evaluate(n=>[n.scrollWidth,n.clientWidth]))
await page.screenshot({path:'docs/gwa11/pruebas/bandeja-local.png'})
await page.click('[data-tab="conexiones"]')
await page.click('#v-meta')
for(const origin of ['https://fake.test','https://www.facebook.com']){
 await page.evaluate(origin=>window.dispatchEvent(new MessageEvent('message',{origin,data:{type:'WA_EMBEDDED_SIGNUP',event:'FINISH',data:{phone_number_id:'123456',waba_id:'123456'}}})),origin)
 if(origin.endsWith('.test'))assert(!connected)
}
await page.getByText('Línea conectada',{exact:false}).first().waitFor({state:'visible'})
assert(connected)
assert.equal(await page.evaluate(()=>window.options.extras.version),'v4')
assert.deepEqual(errors,[])
console.log('OK · Login Meta simulado, origen no permitido ignorado')
await page.setViewportSize({width:1280,height:800})
await page.click('[data-tab="handoff"]')
assert(await page.locator('#v-thread').isVisible())
await page.goto('https://katu.test/geokatu-whatsapp-admin.html')
await page.click('[data-tab="global"]')
await page.waitForSelector('#v-provider')
assert.equal(await page.locator('#v-provider').inputValue(),'openai')
await page.fill('#v-key','ejemplo-no-es-una-clave')
await page.click('#v-save')
assert.equal(await page.locator('#v-key').inputValue(),'')
assert.deepEqual(errors,[])
console.log('OK · Vista escritorio y selector administrativo simulado')
}finally{await browser.close()}
