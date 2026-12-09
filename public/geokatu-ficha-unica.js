const SLOT_NAMES=Object.freeze(['nombre_png','logo_pin','portada'])
const SHA=/^[a-f0-9]{64}$/
const MAX=2*1024*1024
const requireOk=(ok,msg)=>{if(!ok)throw Error(msg)}
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const text=(v,n)=>typeof v==='string'&&v.trim()!==''&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v)
const secureLink=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
export function validarFichaUnicaPiro(raw){
 requireOk(plain(raw)&&raw.version==='geokatu-ficha/1','Manifiesto de ficha no válido.')
 const row=raw.fila
 requireOk(Number.isSafeInteger(row)&&row>=2&&row<=1000000&&raw.id==='GEO-ROW-'+row,'ID no coincide con la fila.')
 const c=raw.comercio
 requireOk(plain(c)&&text(c.nombre,150)&&text(c.direccion,260)&&!c.direccion.includes('||')&&text(c.categoria,80),'Se requiere un comercio con una sola sede.')
 requireOk(raw.sedeUnica===true&&/^57[3]\d{9}$/.test(c.whatsapp||'')&&typeof c.whatsapp==='string','Verifica una única sede y su WhatsApp comercial.')
 requireOk(typeof c.lat==='number'&&Number.isFinite(c.lat)&&c.lat>=-5&&c.lat<=14&&typeof c.lng==='number'&&Number.isFinite(c.lng)&&c.lng>=-82&&c.lng<=-66,'Pin de Colombia no válido.')
 requireOk(secureLink(c.web)&&plain(raw.fuentes)&&secureLink(raw.fuentes.identidad)&&secureLink(raw.fuentes.pin)&&secureLink(raw.fuentes.whatsapp),'Faltan fuentes de identidad, pin y WhatsApp.')
 requireOk(raw.branding==='ilustracion_no_oficial'&&plain(raw.activos)&&Object.keys(raw.activos).length===3,'Se requieren tres piezas originales no oficiales.')
 const activos={}
 for(const k of SLOT_NAMES){
   const v=raw.activos[k];requireOk(plain(v)&&v.archivo===k+'.png'&&SHA.test(v.sha256||'')&&Number.isSafeInteger(v.bytes)&&v.bytes>150&&v.bytes<MAX,'Activo inválido: '+k)
   activos[k]={archivo:v.archivo,sha256:v.sha256,bytes:v.bytes}
 }
 return {id:raw.id,fila:row,nombre:c.nombre.trim(),direccion:c.direccion.trim(),nicho:c.categoria.trim(),categoria:c.categoria.trim(),whatsapp:c.whatsapp,lat:c.lat,lng:c.lng,coordenada_validada:c.lat+', '+c.lng,sitio_web:c.web,activos}
}
export async function comprobarArchivosFichaUnica(ficha,files){
 const by=new Map()
 for(const file of files){requireOk(!by.has(file.name),'Archivo duplicado: '+file.name);by.set(file.name,file)}
 requireOk(by.size===3,'Selecciona únicamente los tres PNG del manifiesto.')
 const out={}
 for(const k of SLOT_NAMES){
   const a=ficha.activos[k],file=by.get(a.archivo)
   requireOk(file&&file.size===a.bytes,'Falta el archivo o no coincide el tamaño: '+k)
   const ab=await file.arrayBuffer(),bin=new Uint8Array(ab),v=new DataView(ab)
   requireOk(bin.length>=33&&[137,80,78,71,13,10,26,10].every((x,i)=>bin[i]===x)&&v.getUint32(8)===13&&v.getUint32(12)===0x49484452,'PNG inválido: '+k)
   const w=v.getUint32(16),h=v.getUint32(20);requireOk(w>0&&h>0&&w*h<=5000000,'Dimensiones de PNG no válidas: '+k)
   const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',ab))].map(x=>x.toString(16).padStart(2,'0')).join('')
   requireOk(sha===a.sha256,'La huella no coincide: '+k)
   const blob=new Blob([ab],{type:'image/png'}),im=await createImageBitmap(blob)
   try{
     if(k!=='portada'){
       const c=document.createElement('canvas');c.width=w;c.height=h
       const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0)
       const data=x.getImageData(0,0,w,h).data
       let transparente=false,visible=false
       for(let i=3;i<data.length;i+=4){transparente||=data[i]===0;visible||=data[i]>128;if(transparente&&visible)break}
       requireOk(transparente&&visible,'El PNG debe conservar su transparencia: '+k)
     }
   }finally{im.close()}
   out[k]=blob
 }
 return out
}
export function coincideFichaUnica(f,r){
 const norm=x=>String(x||'').trim().normalize('NFKC').replace(/\s+/g,' ').toLocaleLowerCase('es')
 const phone=x=>String(x||'').replace(/\D/g,'').replace(/^(?=3\d{9}$)/,'57')
 return !!r&&String(r.id)===f.id&&norm(r.nombre)===norm(f.nombre)&&norm(r.direccion)===norm(f.direccion)&&
   (!r.whatsapp||phone(r.whatsapp)===f.whatsapp)&&!r.subido&&!r.reclamado&&!r.es_multisede&&
   !(Array.isArray(r.sedes)&&r.sedes.length>1)
}

/* URL oficial fijada al implementar el buzón; nunca se lee de la ficha. */
export const BUZON_FICHAS_EXEC = 'https://script.google.com/macros/s/AKfycbytMffF4hB6BUOFIMBqr-4OMnHo1gBMVvjWZpD7j5zhLrXqVQI6U9xLyyfGcN5lUltiaw/exec';
export async function leerFichaUnicaDesdeBuzon(id,idToken,endpoint=BUZON_FICHAS_EXEC,fetcher=fetch) {
 requireOk(typeof id==='string'&&/^GEO-ROW-(?:[2-9]|[1-9][0-9]{1,5})$/.test(id),'Escribe un ID de comercio válido.')
 requireOk(typeof idToken==='string'&&idToken.length<=5500&&/^[\w-]+\.[\w-]+\.[\w-]+$/.test(idToken),'Falta una sesión válida de GEOKATU.')
 requireOk(typeof endpoint==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint),'El buzón privado todavía no está configurado.')
 const resp=await fetcher(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},credentials:'omit',
   referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000),body:JSON.stringify({accion:'leer_ficha_admin',idComercio:id,idToken})})
 requireOk(resp.ok,'El buzón no respondió.')
 const env=await resp.json()
 if(env?.ok!==true)throw Error('Buzón: '+String(env?.error||'respuesta inválida').slice(0,80))
 const d=env.data
 requireOk(d?.idComercio===id,'La respuesta es de otro comercio.')
 const ficha=validarFichaUnicaPiro(d.ficha)
 requireOk(ficha.id===id&&d.fila==='A'+ficha.fila,'La ficha no corresponde al ID solicitado.')
 requireOk(plain(d.activos)&&Object.keys(d.activos).length===3,'El buzón no devolvió exactamente tres PNG.')
 const files=SLOT_NAMES.map(k=>{
   const a=d.activos[k],m=ficha.activos[k]
   requireOk(plain(a)&&a.nombre===m.archivo&&a.sha256===m.sha256&&a.bytes===m.bytes&&typeof a.b64==='string'&&a.b64.length===4*Math.ceil(m.bytes/3),'La pieza del buzón no coincide: '+k)
   const bytes=Uint8Array.from(atob(a.b64),c=>c.charCodeAt(0))
   return new File([bytes],m.archivo,{type:'image/png'})
 })
 return {ficha,piezas:await comprobarArchivosFichaUnica(ficha,files)}
}
