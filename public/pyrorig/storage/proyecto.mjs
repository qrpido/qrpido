import {obra} from '../core/obras.mjs';
import {nuevaEscena,capa,formatos,validarEscenas} from '../core/escenas.mjs';
import {nuevo,fichaValida,enlazar} from '../factory/personajes.mjs';
import {vistas as VISTAS_VALIDAS} from '../factory/catalogo.mjs';
import {preparar} from '../factory/imagen.mjs';
import {nuevaCara} from '../factory/rostro.mjs';
import {inicial as actuacionInicial,emociones,miradas} from '../factory/actuacion.mjs';

export const PLANTILLAS_PROYECTO=[
  {id:'prueba',nombre:'Prueba rápida',formato:'9:16',bilingue:false,estilo:'Estilo 2D limpio de prueba, líneas nítidas, colores planos y contraste claro.'},
  {id:'comedia_2d',nombre:'Comedia 2D / Rig',formato:'9:16',bilingue:false,estilo:'A 2D cartoon animation character, BoJack Horseman style, clean black ink outlines, flat vibrant colors.'},
  {id:'scifi_2d',nombre:'Sci-Fi / Thriller 2D',formato:'9:16',bilingue:true,estilo:'2D adult hard sci-fi animation in the visual language of Pantheon and Mars Express, realistic adult anatomy, restrained clean linework, two-tone cel shading, atmospheric lineless backgrounds, no text.'},
  {id:'noticiero',nombre:'Noticiero / Opinión',formato:'9:16',bilingue:false,estilo:'2D editorial satire animation, crisp ink outlines, clean broadcast studio lighting, high contrast, expressive framing.'},
  {id:'comercial',nombre:'Comercial / Promo',formato:'9:16',bilingue:false,estilo:'Bold 2D motion graphic illustration, vibrant accent lighting, clean silhouettes, modern commercial framing.'}
];

export function esProyectoIni(raw){
  return Boolean(raw&&typeof raw==='object'&&!Array.isArray(raw)&&(raw.formato==='PYRORIG/proyecto/1'||raw.formato==='PYRORIG/episodio/1'));
}

export function dataUrlABlob(dataUrl,fallbackMime='application/octet-stream'){
  const s=String(dataUrl||'').trim();
  const m=s.match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/);
  if(!m)throw Error('Data URL inválido.');
  const mime=m[1]||fallbackMime;
  if(m[2]){
    const bin=atob(m[3].replace(/\s+/g,''));
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    return new Blob([bytes],{type:mime});
  }
  return new Blob([decodeURIComponent(m[3])],{type:mime});
}

export async function cargarBlobRecurso(fuente,fallbackMime='image/png'){
  const s=String(fuente||'').trim();
  if(!s)return null;
  if(s.startsWith('data:'))return dataUrlABlob(s,fallbackMime);
  if(/^https:\/\//i.test(s)){
    const r=await fetch(s);
    if(!r.ok)throw Error('HTTP '+r.status+' al descargar recurso.');
    return await r.blob();
  }
  return null;
}

function clamp(v,a,b,def){
  const n=Number(v);
  return Number.isFinite(n)?Math.max(a,Math.min(b,n)):def;
}

export async function importarProyectoIni(raw){
  const nom=String(raw?.nombre||'Proyecto PYRORIG').trim().slice(0,100)||'Proyecto PYRORIG';
  const idea=String(raw?.idea||raw?.guion||'').slice(0,150000);
  const formatoDef=formatos[raw?.formato_video]?raw.formato_video:'9:16';
  const tipoObj=PLANTILLAS_PROYECTO.find(x=>x.id===raw?.tipo)||PLANTILLAS_PROYECTO[0];
  const meta={
    tipo:tipoObj.id,
    formato:formatoDef,
    bilingue:typeof raw?.bilingue==='boolean'?raw.bilingue:tipoObj.bilingue,
    estilo:String(raw?.estilo_visual||tipoObj.estilo).trim().slice(0,800)
  };

  const items=[],mapaPieza=new Map(),avisos=[];
  const registrarPieza=async(def,idx)=>{
    const fuente=def?.dataUrl||def?.url||'';
    const nombreArc=String(def?.nombre||def?.alias||('pieza_'+(idx+1)+'.png')).trim().slice(0,100);
    if(!fuente){avisos.push('Pieza omitida sin fuente ('+nombreArc+').');return null;}
    try{
      const blob=await cargarBlobRecurso(fuente,'image/png');
      if(!blob||!blob.size)return null;
      const p=await preparar(blob,nombreArc);
      if(!items.some(x=>x.sha===p.sha))items.push(p);
      const idClave=p.clave||p.sha;
      if(def?.alias)mapaPieza.set(String(def.alias).trim(),p);
      mapaPieza.set(nombreArc,p);
      mapaPieza.set(idClave,p);
      return p;
    }catch(e){
      avisos.push('Pieza omitida ('+nombreArc+'): '+(e?.message||e));
      return null;
    }
  };

  if(Array.isArray(raw?.piezas)){
    if(raw.piezas.length>60)avisos.push('Límite de 60 piezas: se omitieron '+(raw.piezas.length-60)+' piezas adicionales.');
    for(let i=0;i<Math.min(raw.piezas.length,60);i++)await registrarPieza(raw.piezas[i],i);
  }

  const elencoRaw=[],mapaActor=new Map();
  if(Array.isArray(raw?.personajes)){
    if(raw.personajes.length>40)avisos.push('Límite de 40 personajes: se omitieron '+(raw.personajes.length-40)+'.');
    for(let i=0;i<Math.min(raw.personajes.length,40);i++){
      const pd=raw.personajes[i]||{};
      const base=nuevo();
      const nombre=String(pd.nombre||pd.alias||('Actor '+(i+1))).trim().slice(0,80)||('Actor '+(i+1));
      const rasgos=String(pd.rasgos||'').trim().slice(0,800);
      const boca=pd.boca==='hocico'?'hocico':'plana';
      const vistas=[];
      const vList=Array.isArray(pd.vistas)?pd.vistas:(pd.pieza||pd.dataUrl||pd.url?[{k:'tres_cuartos',pieza:pd.pieza,dataUrl:pd.dataUrl,url:pd.url,texto:pd.texto,voz_dataUrl:pd.voz_dataUrl,voz_url:pd.voz_url}]:[]);
      for(let j=0;j<vList.length;j++){
        const vd=vList[j]||{};
        const k=VISTAS_VALIDAS.includes(vd.k)?vd.k:'tres_cuartos';
        if(vistas.some(x=>x.k===k))continue;
        let p=vd.pieza?mapaPieza.get(String(vd.pieza).trim()):null;
        if(!p&&(vd.dataUrl||vd.url))p=await registrarPieza({alias:nombre+'_'+k,nombre:nombre+'_'+k+'.png',dataUrl:vd.dataUrl,url:vd.url},items.length);
        if(!p)continue;
        const vObj={k,pieza:p.clave||p.sha,w:p.w,h:p.h,puntos:Array.isArray(vd.puntos)?vd.puntos:[]};
        const act=actuacionInicial();
        if(emociones.includes(vd.emocion))act.emocion=vd.emocion;
        if(miradas.includes(vd.mirada))act.mirada=vd.mirada;
        if(typeof vd.parpadeo==='boolean')act.parpadeo=vd.parpadeo;
        if(typeof vd.texto==='string')act.texto=vd.texto.slice(0,1200);
        let vozBlob=null;
        if(vd.voz_dataUrl||vd.voz_url){
          try{vozBlob=await cargarBlobRecurso(vd.voz_dataUrl||vd.voz_url,'audio/wav');}
          catch(e){avisos.push('Voz omitida ('+nombre+'): '+(e?.message||e));}
        }
        if(act.texto||act.emocion!=='neutra'||act.mirada!=='auto'||!act.parpadeo||vozBlob){
          vObj.rostro={...nuevaCara(),actuacion:act,...(vozBlob?{voz:vozBlob}:{})};
        }
        vistas.push(vObj);
      }
      const ficha={...base,nombre,rasgos,boca,vistas};
      elencoRaw.push(ficha);
      if(pd.alias)mapaActor.set(String(pd.alias).trim(),ficha);
      mapaActor.set(nombre,ficha);
      mapaActor.set(ficha.id,ficha);
    }
  }
  const elenco=fichaValida(elencoRaw);

  const escenas=[];
  if(Array.isArray(raw?.escenas)){
    if(raw.escenas.length>40)avisos.push('Límite de 40 escenas: se omitieron '+(raw.escenas.length-40)+'.');
    for(let i=0;i<Math.min(raw.escenas.length,40);i++){
      const ed=raw.escenas[i]||{};
      const sc=nuevaEscena(i+1);
      sc.nombre=String(ed.nombre||sc.nombre).trim().slice(0,80)||sc.nombre;
      sc.formato=formatos[ed.formato]?ed.formato:formatoDef;
      sc.duracion=clamp(ed.duracion,1,90,6);
      if(typeof ed.fondo==='string'&&/^#[0-9a-fA-F]{6}$/.test(ed.fondo))sc.fondo=ed.fondo;
      if(typeof ed.subtitulo==='string'&&ed.subtitulo.trim())sc.subtitulo=ed.subtitulo.trim().slice(0,160);
      if(ed.camara?.inicio&&ed.camara?.fin){
        sc.camara={
          inicio:{x:clamp(ed.camara.inicio.x,0,1,.5),y:clamp(ed.camara.inicio.y,0,1,.5),z:clamp(ed.camara.inicio.z,.5,3,1)},
          fin:{x:clamp(ed.camara.fin.x,0,1,.5),y:clamp(ed.camara.fin.y,0,1,.5),z:clamp(ed.camara.fin.z,.5,3,1)}
        };
      }
      const caps=[];
      for(const cd of (Array.isArray(ed.capas)?ed.capas.slice(0,24):[])){
        const plano=Math.round(clamp(cd?.plano,0,4,cd?.actor?3:0));
        let ref=null;
        if(cd?.actor){
          const aObj=mapaActor.get(String(cd.actor).trim());
          const vk=aObj?.vistas?.some(v=>v.k===cd.vista)?cd.vista:aObj?.vistas?.[0]?.k;
          if(aObj&&vk)ref={actor:aObj.id,vista:vk};
        }else if(cd?.pieza){
          const pObj=mapaPieza.get(String(cd.pieza).trim());
          if(pObj)ref={pieza:pObj.clave||pObj.sha};
        }
        if(!ref)continue;
        const c=capa(ref,plano);
        c.x=clamp(cd.x,-.5,1.5,.5);
        c.y=clamp(cd.y,-.5,1.5,ref.actor?.62:.5);
        c.escala=clamp(cd.escala,.1,4,ref.actor?.85:1);
        if(typeof cd.visible==='boolean')c.visible=cd.visible;
        if(typeof cd.espejo==='boolean')c.espejo=cd.espejo;
        if(ref.actor&&cd.vozInicio!==undefined){
          const vi=clamp(cd.vozInicio,0,90,0);
          if(vi>0)c.vozInicio=vi;
        }
        caps.push(c);
      }
      sc.capas=caps;
      escenas.push(sc);
    }
  }

  const o={...obra(nom,idea),meta,elenco,escenas};
  enlazar(o.elenco,items);
  o.escenas=validarEscenas(o.escenas,o.elenco,items);
  const esperadas={
    piezas:Array.isArray(raw?.piezas)?raw.piezas.length:0,
    personajes:Array.isArray(raw?.personajes)?raw.personajes.length:0,
    escenas:Array.isArray(raw?.escenas)?raw.escenas.length:0
  };
  return {o,items,avisos,origen:'proyecto_json',esperadas};
}
