const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
async function firma(datos){
  const bytes=new TextEncoder().encode(JSON.stringify(datos));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}
const exigir=(v,msg='Copia dañada o incompleta')=>{if(!v)throw Error(msg)};
async function huella(blob){
  const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(h),n=>n.toString(16).padStart(2,'0')).join('');
}

export { uid, firma, exigir, huella };
