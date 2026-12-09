import {doc,collection,getDocFromServer,getDocsFromServer,setDoc,runTransaction} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
const id64=s=>typeof s==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(s);
export function referenciaEdt(db,spaceId,...sub){
 if(!id64(spaceId)||sub.length>2||sub.length===2&&!id64(sub[1])||sub.length&& !['tickets','eventos','operaciones'].includes(sub[0]))throw Error('ID o colección EDT inválidos');
 return sub.length===1?collection(db,'edt_espacios',spaceId,...sub):doc(db,'edt_espacios',spaceId,...sub);
}
export async function abrirEspacioEdt(db,id){
 const s=await getDocFromServer(referenciaEdt(db,id));if(!s.exists())throw Error('EDT_NO_EXISTE');
 return {id:s.id,...s.data()};
}
export async function crearEspacioEdt(db,uid,id,{name,goal}){
 const r=referenciaEdt(db,id);
 return setDoc(r,{ownerUid:uid,memberUids:[],name,goal,schema:1,revision:0});
}
export async function cambiarMiembrosEdt(db,id,ids,revision){
 if(!Array.isArray(ids)||ids.length>12||new Set(ids).size!==ids.length||!ids.every(id64))throw Error('MIEMBROS_INVALIDOS');
 const ref=referenciaEdt(db,id);
 return runTransaction(db,async tx=>{const s=await tx.get(ref);if(!s.exists()||s.data().revision!==revision)throw Error('REVISION_OBSOLETA');tx.update(ref,{memberUids:ids,revision:revision+1});});
}
export const leerTicketsEdt=(db,id)=>getDocsFromServer(referenciaEdt(db,id,'tickets')).then(s=>s.docs.map(x=>x.data()));
export const crearTicketEdt=(db,id,t)=>setDoc(referenciaEdt(db,id,'tickets',t.id),t);
