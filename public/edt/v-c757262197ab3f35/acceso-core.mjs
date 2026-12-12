export function montarAccesoEdt({identidad,cargarEspacio,operarAgente,pintar}) {
 let ciclo=0,actual=null,peticion,abriendo,creando,ids=new Set(),operando=false;
 let confirmado=false;
 const agentePendiente=new Set();
 const cancelarAgente=()=>{for(const r of agentePendiente)r.abort();agentePendiente.clear();};
 const vista=(fase,mensaje='',proyectos=[])=>pintar({fase,mensaje,proyectos});
 const vigente=(n,u)=>ciclo===n&&actual?.uid===u?.uid;
 async function sesion(u){
  const n=++ciclo;cancelarAgente();ids.clear();confirmado=false;creando?.abort();creando=null;abriendo?.abort();peticion?.abort();peticion=new AbortController();
  actual=u||null;
  if(!u){vista('sin-sesion');return;}
  if(u.emailVerified!==true){vista('verificar');return;}
  vista('comprobando','Comprobando tu acceso a EDT…');
  try{
   const datos=await cargarEspacio(u,{signal:peticion.signal});
   if(!vigente(n,u))return;
   if(datos?.perfil?.producto!=='edt'||datos.perfil.uid!==u.uid||!Array.isArray(datos.proyectos)||datos.proyectos.length>50||
      !datos.proyectos.every(x=>typeof x?.id==='string'&&typeof x?.nombre==='string'&&x.nombre.length<=300))throw Error('RESPUESTA_NO_CONFIRMADA');
   ids=new Set(datos.proyectos.map(x=>x.id));
   confirmado=true;vista('espacio','',datos.proyectos);
  }catch(e){if(vigente(n,u))vista('error',({
    APP_CHECK_NO_CONFIRMADO:'No se pudo verificar esta aplicación. Reintenta.',
    SESION_NO_CONFIRMADA:'No se pudo validar tu sesión. Vuelve a entrar.',
    ACCESO_DENEGADO:'El servicio no confirmó el acceso de esta cuenta a EDT.',
    SERVICIO_EDT_NO_DISPONIBLE:'El servicio de Cuenta de EDT no está disponible.',
    RESPUESTA_NO_JSON:'El servidor no devolvió una respuesta válida de EDT.'
   })[e?.message]??'No pudimos confirmar tu espacio de EDT. Reintenta.');}
 }
 const quitar=identidad.observar(sesion,()=>{
  ++ciclo;cancelarAgente();actual=null;ids.clear();confirmado=false;creando?.abort();abriendo?.abort();peticion?.abort();
  vista('error','No se pudo comprobar la sesión. Reintenta.');
 });
 async function exclusivo(fn){
  if(operando)return;operando=true;
  try{return await fn();}finally{operando=false;}
 }
 return {
  entrar:(correo,clave)=>exclusivo(()=>identidad.entrar(correo,clave)),
  registrar:(correo,clave)=>exclusivo(async()=>{
   const u=await identidad.registrar(correo,clave);
   try{await identidad.enviarVerificacion(u);}
   catch{return {enviado:false};}
   return {enviado:true};
  }),
  reenviar:()=>exclusivo(()=>{if(actual&&actual.emailVerified!==true)return identidad.enviarVerificacion(actual);}),
  refrescar:()=>exclusivo(async()=>{
   const u=actual, n=ciclo;
   if(!u)return;
   const confirmado=await identidad.recargar(u);
   if(vigente(n,u))await sesion(confirmado);
  }),
  async agente(metodo,body){
   const u=actual,n=ciclo;
   if(!u||!confirmado||typeof operarAgente!=='function')throw Error('ACCESO_NO_CONFIRMADO');
   const r=new AbortController();agentePendiente.add(r);
   try{
    const v=await operarAgente(u,metodo,body,r.signal);
    if(!vigente(n,u)||r.signal.aborted)throw Error('SESION_CAMBIO');
    return v;
   }finally{agentePendiente.delete(r);}
  },
  async crearProyecto(draft){
   const u=actual,n=ciclo;
   if(!u||!confirmado||creando)throw Error('ACCESO_NO_CONFIRMADO');
   const req=creando=new AbortController();
   try{
    const r=await cargarEspacio(u,{draft,signal:req.signal});
    if(!vigente(n,u)||!/^alta-[a-f0-9]{48}$/.test(r?.projectId)||!['creado','reabierto'].includes(r?.status))throw Error('ALTA_NO_CONFIRMADA');
    return r;
   }finally{if(creando===req)creando=null;}
  },
  async abrirProyecto(projectId,pintarDetalle){
   const u=actual,n=ciclo;if(!u||!ids.has(projectId))return;
   abriendo?.abort();const req=abriendo=new AbortController();
   const paso=()=>vigente(n,u)&&abriendo===req&&!req.signal.aborted;
   pintarDetalle({estado:'cargando'});
   try{
    const v=await cargarEspacio(u,{projectId,signal:req.signal});
    if(v?.project?.id!==projectId||typeof v.project.name!=='string'||typeof v.project.goal!=='string'||
       !Array.isArray(v.tickets)||v.tickets.length>250||!Array.isArray(v.events)||v.events.length>380)throw Error('PROYECTO_NO_CONFIRMADO');
    if(paso())pintarDetalle({estado:'listo',v});
   }catch{if(paso())pintarDetalle({estado:'error'});}
  },
  salir:()=>exclusivo(async()=>{
   ++ciclo;cancelarAgente();ids.clear();confirmado=false;creando?.abort();creando=null;abriendo?.abort();peticion?.abort();actual=null;vista('sin-sesion');
   try{await identidad.salir();}
   catch{vista('error','No se confirmó el cierre. Vuelve a intentarlo.');}
  }),
  desconectar(){++ciclo;cancelarAgente();actual=null;ids.clear();confirmado=false;creando?.abort();creando=null;abriendo?.abort();peticion?.abort();quitar?.();}
 };
}
