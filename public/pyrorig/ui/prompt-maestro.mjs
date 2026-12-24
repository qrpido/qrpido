import {publicarProyectoNube,gestionarAgenteProyectoNube} from '../connectors/compartido.mjs';
import {entrarConGoogle,usuarioActualNube} from '../connectors/nube.mjs';

export function construirPromptMaestro({obra,credencial}){
  const meta=obra?.meta||{};
  const formato=meta.formato||'9:16';
  const tipo=meta.tipo||'prueba';
  const estilo=meta.estilo||'Estilo 2D limpio, líneas nítidas y colores definidos.';
  const idea=(obra?.idea||'').trim()||'Crea un piloto corto de 1 a 3 escenas listo para reproducir y exportar.';
  const credJson=JSON.stringify({
    endpoint:credencial.endpoint||'https://www.geokatu.com/pyrorig-api/agente',
    proyectoId:credencial.proyectoId,
    agenteId:credencial.agenteId,
    secret:credencial.secret,
    scopes:credencial.scopes||['guion','piezas','personajes','escenas']
  },null,2);

  return [
    'MISIÓN AGENTE IA — PRODUCCIÓN DIRECTA EN PYRORIG',
    '',
    'Trabaja directamente sobre este proyecto en la nube. El usuario NO debe copiar archivos ni tocar configuraciones.',
    '',
    '=== DIRECCIÓN FACIAL (BIBLIOTECA MEME) ===',
    'Puedes insertar etiquetas [expr:side_eye], [expr:ceja_incredula], [expr:ojos_plato], [expr:deadpan], [expr:dolor_interno], [expr:calculo_mental], [expr:sarcasmo], [expr:indignacion_seca], [expr:bochorno], [expr:extasis_chisme] en los diálogos.',
    '',
    '=== CONVENCIÓN DE NOMBRES v70 (AUTO-VINCULACIÓN EN 1 TOQUE) ===',
    '- Vistas reales: vista_frente.png, vista_tres_cuartos.png, vista_perfil.png, vista_espalda_tres_cuartos.png, vista_espalda.png.',
    '- Despiece 2D: rig_pelvis.png, rig_torso.png, rig_cabeza_1.png (sin ojos/cejas/boca), rig_brazo_1_hombro.png, rig_brazo_1_codo.png, rig_brazo_1_muneca.png, rig_brazo_2_..., rig_pierna_1_..., rig_pierna_2_....',
    '- Manos 4/4: mano_1_abierta.png, mano_1_agarre.png, mano_1_puno.png, mano_1_senalar.png (y mano_2_...).',
    '- 31 canales faciales: ojos_abiertos.png (sin pupilas si usas pupilas independientes), ojos_cerrados.png, ojos_izquierda/derecha/arriba/abajo.png, pupila_izq/der.png, parpado_izq/der.png, cejas.png, ceja_izq/der.png, cejas_alegre/triste/enfado/sorpresa.png, boca_mbp/aa/ee/oh/oo/fv/sh.png, boca_interior/lengua/dientes.png, boca_alegre/triste/enfado/sorpresa.png.',
    '- Buzón Drive (Cloud Functions EDT drive62): sube PNGs al proyecto EDT o usa + Lote local (Chroma) y pulsa Auto-vincular por nombre en Personajes.',
    '',
    '=== REGLA CHROMA VERDE (#00FF00) Y SILUETA 2.5D/3D ===',
    '- Genera personajes y piezas sobre fondo verde chroma PURO (#00FF00) 100% plano, sin degradados, sin sombras proyectadas ni reflejos verdosos sobre el contorno.',
    '- PROHIBIDO usar verde neón o verde chroma (#00FF00 o similares) en la ropa, piel, ojos o accesorios del personaje (si una prenda es verde, usa verde oliva oscuro o petróleo lejos del chroma).',
    '- Mantén silueta nítida y cerrada, con brazos levemente separados del torso y piernas separadas entre sí en vista Frontal y Lateral para extracción automática de borde, nodos (codos, muñecas, dedos, cintura, rodillas, pies) y volumen 2.5D/3D.',
    '',
    '=== CALIBRADOR UNIVERSAL DE MOVIMIENTOS (PYRORIG/calibre/1) ===',
    '- Puedes asignar actuacion3d en cualquier personaje con { calibreId: "caminar_seguro|correr_agil|frenar_resorte|saludar_mano|senalar_firme|asentir_hablar", capaBaseId: "...", secuencia: [{ calibreId, inicio, fin, zonas }] }.',
    '- Los calibres se mezclan por zonas (piernas, torso, brazoDel, brazoTras, dedos, cabeza) y se adaptan automáticamente a las proporciones de cualquier personaje.',
    '',
    '=== MOTOR PRINCIPAL 2D ARTICULADO + ADN Y VIDA ORGÁNICA (v38) ===',
    '- Define personalidad motriz en cualquier personaje con adn: { preset: "neutro|seguro|nervioso|cansado|dramatico", energia, seguridad, expresividad, rigidez, gesticulacion, amplitudPaso } (0-100).',
    '- Activa biomecánica determinista en vista.montaje.organico: { activo: true, gravedad, anticipacion, inercia, squash, micro, apoyos: [{ id, inicio, fin, sentido }] } y física secundaria por hueso con secundario: { rigidez, amortiguacion, arrastre }.',
    '',
    '=== MOTOR FACIAL AVANZADO E INTERACCIONES FÍSICAS (v39) ===',
    '- Capas faciales opcionales en rostro.capas: boca_interior, boca_lengua, boca_dientes, parpado_izq, parpado_der; la coarticulación y análisis acústico local suavizan la apertura labial.',
    '- En cualquier escena puedes definir interacciones: [{ tipo: "mirarse|dar_mano|abrazarse|entregar_objeto|empujar|sentarse|beber_vaso|levantar_objeto", a: "<actorId>", b: "<actorId|piezaSha>", inicio: 0, fin: 4 }].',
    '',
    '=== ESQUELETO UNIVERSAL (CRIATURAS Y N EXTREMIDADES) ===',
    'Puedes definir rigUniversal en cualquier personaje con { plantilla: "humano|antropomorfico|cuadrupedo|angel_demonio", cabezas, brazos, piernas, colas, tentaculos, alas, cuernos }.',
    '',
    '=== FICHA DEL PROYECTO ===',
    'Nombre: '+(obra?.nombre||'Proyecto PYRORIG'),
    'Tipo: '+tipo+' | Formato: '+formato+(meta.bilingue?' | Bilingüe: ES/EN':''),
    'Estilo visual maestro: '+estilo,
    'Lo que pidió el usuario:',
    idea,
    '',
    '=== ACCESO AL PUENTE (POST https://www.geokatu.com/pyrorig-api/agente) ===',
    credJson,
    '',
    '=== PROTOCOLO OBLIGATORIO ===',
    '- Content-Type: application/json',
    '- Headers en cada petición:',
    '  * x-pyrorig-agente: <agenteId>',
    '  * x-pyrorig-ts: <Date.now() en ms, ventana ±5 min>',
    '  * x-pyrorig-nonce: <string único 8-64 car. alfanuméricos, 1 solo uso>',
    '  * x-pyrorig-firma: HMAC-SHA256 hex de `${ts}.${nonce}.${rawJsonBody}` con <secret>',
    '',
    '=== SECUENCIA DE TRABAJO ===',
    '1. Leer estado: {"proyectoId":"<proyectoId>","op":"leer_proyecto"} -> guarda `rev`.',
    '2. Reservar áreas: {"proyectoId":"<proyectoId>","op":"reservar","recurso":"guion"} (y "personajes", "escenas").',
    '3. Subir piezas PNG/WAV deduplicadas: {"proyectoId":"<proyectoId>","op":"subir_pieza","nombre":"fondo.png","mime":"image/png","dataBase64":"...","w":1080,"h":1920,"expectedRev":<rev>}.',
    '4. Guardar cambios atómicos: {"proyectoId":"<proyectoId>","op":"aplicar_cambios","expectedRev":<rev>,"idea":"...","elenco":[...],"escenas":[...],"liberarRecursos":["guion","personajes","escenas"]}.',
    '   - Si recibes HTTP 409 (CONFLICTO_REV), ejecuta `leer_proyecto` antes de reintentar.',
    '',
    'Al terminar, dime solo: "Listo, toca Traer cambios IA en PYRORIG" junto con el número de revisión final.'
  ].join('\n');
}

export function abrirPromptMaestro(d,{obtenerContexto,onSincronizado,aviso}={}){
  if(!d)return;
  let cerrado=false,promptListo='',ocupado=false;

  d.replaceChildren();
  const el=(p,t,txt,cls)=>{const n=document.createElement(t);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;};
  const btn=(p,txt,fn,cls)=>{const b=el(p,'button',txt,cls);b.type='button';b.onclick=fn;return b;};

  const cab=el(d,'div','','row');
  const tw=el(cab,'div','');
  el(tw,'h2','Conectar con tu Agente IA');
  el(tw,'small','Un solo copiar y pegar · sin configurar nada más','bv-sub');
  btn(cab,'Cerrar',()=>d.close());

  const body=el(d,'div','','bv-body');
  const stat=el(d,'output','','bv-stat');
  const setStat=(m,tipo='')=>{stat.textContent=m;stat.dataset.tipo=tipo;};

  async function preparar(){
    if(ocupado||cerrado)return;
    const {obraActual,items}=obtenerContexto();
    if(!obraActual){setStat('Abre o crea un proyecto primero.','warn');return;}
    body.replaceChildren();

    if(!navigator?.onLine){
      setStat('Sin conexión a internet. Tu proyecto ya está guardado en modo local.','warn');
      btn(body,'Ir a mi proyecto',()=>d.close(),'primary wide');
      return;
    }

    const u=await usuarioActualNube().catch(()=>null);
    if(!u){
      setStat('Inicia sesión con Google una sola vez para generar el enlace directo a tu agente IA.','warn');
      btn(body,'Conectar con Google y generar Prompt',async()=>{
        try{
          const nu=await entrarConGoogle();
          if(nu)await preparar();
        }catch(e){setStat('Error Google: '+(e?.message||e),'err');}
      },'primary wide');
      btn(body,'Seguir sin conectar (modo local)',()=>d.close(),'wide');
      return;
    }

    ocupado=true;
    setStat('Preparando proyecto en la nube y llave del agente…');
    try{
      let obraCur=obraActual;
      if(!obraCur.nube?.id){
        const pub=await publicarProyectoNube({
          obraActual:obraCur,
          items:items||[],
          onEstado:m=>{if(!cerrado)setStat(m);}
        });
        await onSincronizado(pub.nube);
        obraCur={...obraCur,nube:pub.nube};
      }
      if(cerrado)return;
      setStat('Autorizando agente IA…');
      const ag=await gestionarAgenteProyectoNube({
        cloudId:obraCur.nube.id,
        nombre:'Agente IA',
        scopes:['guion','piezas','personajes','escenas'],
        accion:'agregar'
      });
      if(cerrado)return;
      await onSincronizado({...obraCur.nube,rev:ag.rev});
      promptListo=construirPromptMaestro({obra:obraCur,credencial:ag});

      body.replaceChildren();
      const box=el(body,'div','','acct-box');
      el(box,'strong','¡Listo! Tu proyecto "'+obraCur.nombre+'" ya está conectado');
      el(box,'small','Copia este bloque y pégalo en tu agente IA (Ini, ChatGPT, Claude, etc.). Cuando termine, toca "Traer cambios IA" en tu proyecto.');

      const copyBtn=btn(body,'Copiar para mi agente IA',()=>{
        if(!navigator.clipboard?.writeText){
          setStat('Tu navegador bloqueó el portapapeles; abre "Ver texto" abajo y cópialo.','warn');
          return;
        }
        navigator.clipboard.writeText(promptListo).then(()=>{
          copyBtn.textContent='¡Copiado! Pégalo en tu agente IA';
          setStat('Prompt Maestro copiado al portapapeles.','ok');
          aviso?.('Prompt Maestro copiado.');
        }).catch(()=>setStat('No se pudo copiar automáticamente; usa "Ver texto".','warn'));
      },'primary wide');

      const det=el(body,'details','');
      el(det,'summary','Ver texto del Prompt Maestro');
      const ta=el(det,'textarea');ta.readOnly=true;ta.value=promptListo;ta.style.minHeight='140px';ta.style.marginTop='6px';

      btn(body,'Ir a mi proyecto',()=>d.close(),'wide');
      setStat('Todo listo · revisión '+(ag.rev||obraCur.nube.rev)+'.','ok');
    }catch(e){
      if(!cerrado){
        setStat('No se pudo conectar automáticamente: '+(e?.message||e),'err');
        btn(body,'Reintentar',()=>preparar(),'primary wide');
        btn(body,'Ir a mi proyecto',()=>d.close(),'wide');
      }
    }finally{ocupado=false;}
  }

  d.onclose=()=>{cerrado=true;promptListo='';d.replaceChildren();d.onclose=null;};
  d.showModal();
  preparar();
}
