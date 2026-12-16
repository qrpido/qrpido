import {centroInformacion} from './centro-informacion.mjs';

export function renderCentroVisual(opts){
 const {el,lang}=opts;
 const c=centroInformacion(opts);

 const tr=(es,en)=>lang==='en'?en:es;

 const labels={
  dispositivo:tr('Dispositivo','Device'),
  nube:tr('Nube personal','Personal cloud'),
  propio:tr('Servidor propio','Own server'),
  geokatu:'GEOKATU',
  principal_actual:tr('Principal','Primary'),
  en_desarrollo:tr('En desarrollo','In development'),
  sin_configurar:tr('Sin configurar','Not configured'),
  sin_verificar:tr('Sin verificar','Unverified'),
  confirmado:tr('Último envío confirmado','Last delivery confirmed'),
  pendiente:tr('Pendiente','Pending'),
  conflicto:tr('Conflicto','Conflict'),
  credenciales_invalidas:tr('Revisar credenciales','Check credentials'),
  error:'Error',
  red_bloqueada:tr('Red bloqueada','Network blocked'),
  online:tr('Con conexión','Online'),
  offline:tr('Sin conexión','Offline'),
  desconocida:tr('Sin datos','Unknown')
 };

 const label=k=>labels[k]||labels.desconocida;

 const row=(name,value,state='')=>
  el('div',{cls:'ci-row'},
   el('span',{},name),
   el('b',{'data-ci':state},String(value))
  );

 const group=(title,...items)=>
  el('section',{},
   el('h3',{},title),
   ...items
  );

 const note=s=>el('small',{cls:'muted'},s);

 const drive=c.destinos.find(
  d=>d.id==='drive'
 )?.estado;

 const primary=c.destinos.find(
  d=>d.estado==='principal_actual'
 );

 const date=c.buzon.ultimaSincronizacion;

 const catalog=el('details',{cls:'ci-list'},
  el('summary',{},
   tr('Ver destinos','View destinations')+
   ' · '+c.destinos.length
  ),
  ...['dispositivo','nube','propio','geokatu'].map(k=>
   group(label(k),
    ...c.destinos.filter(d=>d.grupo===k)
     .map(d=>row(d.nombre,label(d.estado),d.estado))
   )
  )
 );

 return el('details',{cls:'ci-root'},

  el('summary',{},
   tr('Centro de información','Information center')
  ),

  el('div',{cls:'ci-grid'},

   group(tr('Almacenamiento','Storage'),

    row(
     tr('Principal','Primary'),
     primary?.nombre||label('desconocida')
    ),

    row(tr('Tareas','Tasks'),c.tareas),

    row(
     tr('Espacio usado','Space used'),
     label('desconocida')
    ),

    catalog
   ),

   group(tr('Sincronización','Synchronization'),

    row('Google Drive',label(drive),drive),

    row(
     tr('Último registro','Last record'),
     date?new Date(date).toLocaleString(
      lang==='en'?'en-US':'es-CO'
     ):label('desconocida')
    )
   ),

   group(tr('Asistente y agentes','Assistant and agents'),

    row('KATU',
     c.katuActivo
      ?tr('Activo','On')
      :tr('Inactivo','Off')
    ),

    row(
     tr('Llaves activas de la cuenta','Active account keys'),
     c.llavesActivas
    ),

    row(
     tr('Créditos','Credits'),
     label('desconocida')
    ),

    note(
     tr('Una llave no confirma un envío.',
        'A key does not confirm delivery.')
    )
   ),

   group(tr('Privacidad y red','Privacy and network'),

    row(
     tr('Red','Network'),
     label(c.conectividad)
    ),

    row(
     tr('Copia local independiente','Independent local copy'),
     label('en_desarrollo')
    ),

    note(
     tr('La caché no sustituye un respaldo.',
        'Cache is not a backup.')
    )
   )
  )
 );
}
