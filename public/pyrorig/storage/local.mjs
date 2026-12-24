import {validarVocesObra} from '../factory/dialogo.mjs';
import {sellarOjoPiro} from '../factory/ojos.mjs';
import {validarEscenas} from "../core/escenas.mjs";
import {enlazar} from '../factory/personajes.mjs';
import { exigir } from '../core/base.mjs';
import { revisar, editar } from '../core/obras.mjs';

function conectar(nombre){
  return new Promise((ok,fallo)=>{
    const r=indexedDB.open(nombre,3);
    r.onupgradeneeded=()=>{
      for(const key of ['obras','anterior','piezas'])if(!r.result.objectStoreNames.contains(key))r.result.createObjectStore(key);
    };
    r.onerror=()=>fallo(r.error);
    r.onblocked=()=>fallo(Error('Cierra otras pestañas y vuelve a abrir el estudio.'));
    r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();ok(db)};
  });
}
function transaccion(db,modo,operar){
  return new Promise((ok,fallo)=>{
    const tx=db.transaction(['obras','anterior','piezas'],modo,{durability:'strict'});
    let error,resultado;
    tx.onabort=()=>fallo(error||tx.error||Error('ABORTADA'));
    tx.oncomplete=()=>ok(resultado);
    function proteger(fn){return ()=>{try{fn()}catch(e){error=e;tx.abort()}}}
    proteger(()=>operar(tx.objectStore('obras'),tx.objectStore('anterior'),
      (req,fn)=>{req.onsuccess=proteger(()=>fn(req.result))},x=>resultado=x,tx))();
  });
}
function abrir(db,id,nueva,items=[]){
  return transaccion(db,id?'readwrite':'readonly',(s,b,leer,fin,tx)=>{
    if(nueva)s.add(revisar(nueva),id);
    for(const p of items)tx.objectStore('piezas').add(p,id+':'+(p.clave||p.sha));
    if(id)s.put(id,'activa');
    leer(s.get('activa'),key=>leer(s.getAll(),rows=>{
      const lista=rows.filter(x=>x?.id),actual=lista.find(x=>x.id===key);
      if(!actual)return fin({lista});
      leer(b.get(key),prev=>fin({lista,actual,prev}));
    }));
  });
}
function guardar(db,actual,texto,corte=false){
  return transaccion(db,'readwrite',(s,b,leer,fin,tx)=>{
    leer(s.get(actual.id),old=>{
      const nueva=editar(old,actual.rev??0,texto);
      b.put(old,actual.id);
      leer(s.put(nueva,actual.id),()=>{if(corte)tx.abort();else fin({actual:nueva,prev:old})});
    });
  });
}
function listar(db,id){
  return transaccion(db,'readonly',(s,b,leer,fin,tx)=>{
    leer(tx.objectStore('piezas').getAll(IDBKeyRange.bound(id+':',id+':~')),fin);
  });
}
function agregar(db,id,p,corte=false){
  return transaccion(db,'readwrite',(s,b,leer,fin,tx)=>{
    const piezas=tx.objectStore('piezas'),key=id+':'+(p.clave||p.sha);
    leer(s.get(id),o=>{
      exigir(o,'Obra inexistente');
      leer(piezas.get(key),existe=>{
        if(existe)return fin(false);
        leer(piezas.add(p,key),()=>corte?tx.abort():fin(true));
      });
    });
  });
}

export { conectar, abrir, guardar, listar, agregar };

// Ambas operaciones comparten la transacción. Un aborto restaura la fuente.
export function reemplazar(db,id,antes,despues,{consolidar=false,corte=false}={}){
  return transaccion(db,'readwrite',(s,b,leer,fin,tx)=>{
    const tabla=tx.objectStore('piezas');
    const clave=p=>id+':'+(p.clave||p.sha);
    const origen=clave(antes),destino=clave(despues);
    leer(s.get(id),obra=>{
      exigir(obra,'Obra inexistente');
      exigir(!obra.escenas?.some(e=>e.capas.some(c=>c.pieza===(antes.clave||antes.sha))),"La pieza está en un escenario. Retírala primero.");
      exigir(!obra.elenco?.some(f=>f.vistas.some(v=>[v.pieza,...(v.montaje?.huesos??[]).map(b=>b.pieza),...Object.values(v.cuerpo?.capas||{}).map(x=>x.pieza),...Object.values(v.rostro?.capas||{}).map(x=>x.pieza)].includes(antes.clave||antes.sha))),'Imagen vinculada a un personaje. Conserva el original o desvincula la vista.');
      leer(tabla.get(origen),actual=>{
        exigir(actual&&actual.sha===antes.sha,'La pieza cambió. Abre la obra de nuevo.');
        leer(tabla.get(destino),otra=>{
          const retirar=()=>leer(tabla.delete(origen),()=>corte?tx.abort():fin(true));
          if(consolidar){
            exigir(otra&&destino!==origen&&otra.rig?.fuente===actual.sha&&!actual.rig,'Revisa el original y el recorte.');
            leer(tabla.getAll(IDBKeyRange.bound(id+':',id+':~')),items=>{
              exigir(items.filter(x=>x.rig?.fuente===actual.sha).length===1,'Otros recortes usan este original.');
              retirar();
            });
            return;
          }
          exigir(!otra||origen===destino,'Ya existe esa edición. Cambia el nombre.');
          leer(tabla.put(despues,destino),()=>origen===destino?fin(true):retirar());
        });
      });
    });
  });
}

export function guardarElenco(db,actual,lista){
  return transaccion(db,'readwrite',(s,b,leer,fin,tx)=>{
    leer(s.get(actual.id),old=>{
      const o=editar(old,actual.rev??0,old.idea);
      const id=actual.id;
      leer(tx.objectStore('piezas').getAll(IDBKeyRange.bound(id+':',id+':~')),items=>{
        enlazar(lista,items);
        validarEscenas(o.escenas??[],lista,items);
        o.elenco=lista;
        leer(s.put(o,id),()=>fin(o));
      });
    });
  });
}

export function guardarEscenas(db,actual,escenas,elencoReparado,vocesObra){
  return transaccion(db,'readwrite',(s,b,leer,fin,tx)=>{
    leer(s.get(actual.id),old=>{
      const o=editar(old,actual.rev??0,old.idea);
      leer(tx.objectStore('piezas').getAll(IDBKeyRange.bound(o.id+':',o.id+':~')),items=>{
        if(elencoReparado){enlazar(elencoReparado,items);o.elenco=elencoReparado}
        if(vocesObra!==undefined)o.voces=validarVocesObra(vocesObra);
        o.escenas=validarEscenas(escenas,o.elenco,items);
        leer(s.put(o,o.id),()=>fin(o));
      });
    });
  });
}

export function listarObras(db){
  return transaccion(db,'readonly',(s,b,leer,fin)=>{
    leer(s.getAll(),rows=>fin(rows.filter(x=>x?.id)));
  });
}

export async function guardarObraNube(db,o,items=[]){
  return await new Promise((fin,err)=>{
    const tx=db.transaction(['obras','piezas'],'readwrite');
    const st=tx.objectStore('obras');
    const stP=tx.objectStore('piezas');
    let guardada=o;
    tx.onerror=()=>err(tx.error||Error('No se pudo guardar obra de la nube.'));
    tx.onabort=()=>err(tx.error||Error('Guardado de obra de la nube abortado.'));
    tx.oncomplete=()=>fin(guardada);
    const req=st.get(o.id);
    req.onsuccess=()=>{
      const prev=req.result;
      const revSig=prev?Math.max((Number(prev.rev)||0)+1,Number(o.rev)||0):(Number(o.rev)||0);
      guardada={...o,rev:revSig};
      st.put(guardada,guardada.id);
      for(const p of (Array.isArray(items)?items:[])){
        if(p)stP.put(p,guardada.id+':'+(p.clave||p.sha));
      }
    };
  });
}

export function eliminarObraLocal(db,id){
  exigir(typeof id==='string'&&id.trim(),'ID de obra inválido.');
  return transaccion(db,'readwrite',(s,b,leer,fin,tx)=>{
    const piezas=tx.objectStore('piezas');
    leer(s.get('activa'),act=>{
      s.delete(id);
      b.delete(id);
      if(act===id)s.delete('activa');
      const reqKeys=piezas.getAllKeys?piezas.getAllKeys(IDBKeyRange.bound(id+':',id+':~')):null;
      const finalizar=()=>leer(s.getAll(),rows=>fin({lista:rows.filter(x=>x?.id),borradaActiva:act===id}));
      if(reqKeys){
        leer(reqKeys,ks=>{for(const k of (ks||[]))piezas.delete(k);finalizar();});
      }else{
        leer(piezas.getAll(IDBKeyRange.bound(id+':',id+':~')),items=>{
          for(const p of (items||[]))piezas.delete(id+':'+(p.clave||p.sha));
          finalizar();
        });
      }
    });
  });
}


function normNombrePieza(s){
  return String(s||'').trim().toLowerCase();
}

function reescribirReferenciasPieza(obra,oldKey,newKey,piezaNueva){
  let tocado=false;
  for(const f of (obra.elenco||[])){
    for(const v of (f.vistas||[])){
      if(v.pieza===oldKey){
        v.pieza=newKey;
        if(piezaNueva?.w&&piezaNueva?.h){v.w=piezaNueva.w;v.h=piezaNueva.h;}
        tocado=true;
      }
      if(v.montaje?.huesos){
        for(const b of v.montaje.huesos){
          if(b.pieza===oldKey){b.pieza=newKey;tocado=true;}
          if(b.manos){
            for(const gk of Object.keys(b.manos)){
              if(b.manos[gk]===oldKey){b.manos[gk]=newKey;tocado=true;}
            }
          }
        }
      }
      if(v.cuerpo?.capas){
        for(const cap of Object.values(v.cuerpo.capas)){
          if(cap&&cap.pieza===oldKey){cap.pieza=newKey;tocado=true;}
        }
      }
      if(v.rostro?.capas){
        for(const [ck,cap] of Object.entries(v.rostro.capas)){
          if(cap&&cap.pieza===oldKey){
            cap.pieza=newKey;
            cap.sha=piezaNueva.sha;
            if(ck.startsWith('ojos_'))cap.sello=sellarOjoPiro(ck,piezaNueva.sha,[]);
            tocado=true;
          }
        }
      }
    }
  }
  for(const e of (obra.escenas||[])){
    for(const c of (e.capas||[])){
      if(!c.actor&&c.pieza===oldKey){c.pieza=newKey;tocado=true;}
    }
    for(const it of (e.interacciones||[])){
      if(it.b===oldKey){it.b=newKey;tocado=true;}
      if(it.prop===oldKey){it.prop=newKey;tocado=true;}
    }
  }
  return tocado;
}

export function agregarOReemplazarPorNombre(db,id,p,{reemplazarPorNombre=true}={}){
  return transaccion(db,'readwrite',(s,b,leer,fin,tx)=>{
    const piezas=tx.objectStore('piezas');
    const newId=p.clave||p.sha;
    const newKey=id+':'+newId;
    leer(s.get(id),obra=>{
      exigir(obra,'Obra inexistente');
      leer(piezas.get(newKey),exacta=>{
        if(exacta)return fin({estado:'repetida',pieza:exacta,obra});
        if(!reemplazarPorNombre){
          return leer(piezas.add(p,newKey),()=>fin({estado:'nueva',pieza:p,obra}));
        }
        leer(piezas.getAll(IDBKeyRange.bound(id+':',id+':~')),todas=>{
          const objetivo=normNombrePieza(p.nombre);
          const previa=(todas||[]).find(x=>normNombrePieza(x?.nombre)===objetivo);
          if(!previa){
            return leer(piezas.add(p,newKey),()=>fin({estado:'nueva',pieza:p,obra}));
          }
          const oldId=previa.clave||previa.sha;
          const oldKey=id+':'+oldId;
          leer(piezas.put(p,newKey),()=>{
            const seguir=()=>{
              const copia=structuredClone(obra);
              const cambioRefs=reescribirReferenciasPieza(copia,oldId,newId,p);
              if(!cambioRefs)return fin({estado:'reemplazada',pieza:p,obra,anteriorId:oldId,nuevaId:newId,referenciasActualizadas:false});
              copia.rev=(Number(copia.rev)||0)+1;
              b.put(obra,id);
              leer(s.put(copia,id),()=>fin({estado:'reemplazada',pieza:p,obra:copia,anteriorId:oldId,nuevaId:newId,referenciasActualizadas:true}));
            };
            if(oldKey!==newKey)leer(piezas.delete(oldKey),seguir);
            else seguir();
          });
        });
      });
    });
  });
}
