import {api,panel,boton,nodo} from './comercio.mjs';
export function conectarCaja({uid,actor,vacio,buscar,agregar,limpiar}){
  let cargado='';
  const clave=()=> 'gk43.caja.'+uid()+'.'+actor();
  const leer=()=>JSON.parse(localStorage.getItem(clave())||'null');
  const guardar=p=>p?localStorage.setItem(clave(),JSON.stringify(p)):localStorage.removeItem(clave());
  const igual=(items,carrito)=>items.length===carrito.length&&items.every(i=>carrito.some(c=>c.id_prod===i.productoId&&c.cantidad===i.cantidad&&Number(c.precio)===i.precio_unitario_oficial));
  async function cerrar(venta){
    const p=leer(),tienda=uid(),k=clave();
    if(!p||!p.items||p.ticket) return {success:false,error:'Revisa la caja de WhatsApp.'};
    try{
      const payload=p.pendiente||venta;
      guardar({...p,pendiente:payload});
      const r=await api({accion:'cerrar',id:p.id,clave:p.clave,venta:payload},tienda);
      if(k!==clave()||!r.registrado||!r.ticket)throw Error('Verifica la sesión de caja.');
      const cache='geokatu_catalogo_'+tienda;
      try{
        const lista=JSON.parse(localStorage.getItem(cache)||'[]');
        for(const [id,saldo] of r.saldos||[]){
          const item=lista.find(x=>x.id_prod===id);if(item)item.stock_actual=saldo;
        }
        localStorage.setItem(cache,JSON.stringify(lista));
      }catch{}
      guardar(null);cargado="";
      return {success:true,ticketId:r.ticket,repetido:r.repetido};
    }catch(e){return {success:false,error:e.message+' · No repitas el cobro. Abre WhatsApp para verificar el ticket.'}}
  }
  const btn=boton('WhatsApp',async()=>{
    const sesion=clave(),tienda=uid(),d=panel('Pedidos de WhatsApp');
    const llamar=async datos=>{if(sesion!==clave())throw Error('Cambió la sede');return api(datos,tienda)};
    const previo=leer();
    async function cargar(p){
      if(!vacio())throw Error('Primero vacía o finaliza el ticket actual.');
      const actual=leer();
      if(actual && actual.clave!==p.clave)throw Error('Ya hay un pedido abierto.');
      guardar(p);
      let items,vence;
      try {
        const r=await llamar({accion:'tomar',id:p.id,clave:p.clave});
        if(clave()!==sesion)throw Error('Cambió la sesión');
        if(r.registrado){guardar(null);d.append(nodo('p','Ya registrado. Ticket '+r.ticket));return}
        ({items,vence}=r);
      }
      catch(e){if(sesion===clave()&&['EN_OTRA_CAJA','NO_DISPONIBLE','SIN_EXISTENCIAS','PRECIO_CAMBIO'].includes(e.message)&&!actual)guardar(null);throw e}
      if(!vacio()||clave()!==sesion||!d.open)throw Error('Reabre WhatsApp para recuperar el pedido.');
      const filas=items.map(i=>[buscar(i.productoId),i]);
      if(filas.some(([prod,i])=>!prod||Number(prod.precio)!==i.precio_unitario_oficial))throw Error('Sincroniza el catálogo antes de cargar el ticket.');
      cargado=sesion;guardar({...p,items,vence});for(const [prod,i] of filas)agregar(prod,i.cantidad);d.close();
    }
    if(previo){
      d.append(nodo('p','Pedido '+previo.id.slice(-8)));
      if(previo.pendiente){
        d.append(nodo('p','Cierre sin confirmar. No vuelvas a cobrar.'),boton('Verificar y reintentar registro',async()=>{
          if(clave()!==sesion)throw Error('Cambió la sesión');
          const estado=await llamar({accion:'estadoCaja',id:previo.id,clave:previo.clave});
          if(clave()!==sesion||leer()?.clave!==previo.clave)throw Error('Cambió la sesión o el pedido');
          if(estado.terminal){
            d.append(nodo('p','Reserva terminada sin ticket. Comprueba si recibiste dinero y concilia el pago antes de retirar el pedido.'),boton('Ya concilié. Retirar de esta caja',()=>{
              if(clave()!==sesion||leer()?.clave!==previo.clave)return;
              guardar(null);cargado='';limpiar();d.close();
            }));return;
          }
          const r=await cerrar(previo.pendiente);
          if(!r.success)throw Error(r.error);
          limpiar();d.replaceChildren(nodo('p','Venta registrada. Ticket '+r.ticketId),boton('Cerrar',()=>d.close()));
        }));
      }
      else if(vacio())d.append(boton('Recuperar',()=>cargar(previo)),boton('Devolver a la bandeja',async()=>{
        try{await llamar({accion:'liberar',id:previo.id,clave:previo.clave})}catch(e){if(!['NO_ASIGNADO','NO_DISPONIBLE','RESERVA_VENCIDA'].includes(e.message))throw e}
        if(clave()!==sesion||leer()?.clave!==previo.clave)return;
        guardar(null);cargado='';d.close();
      }));
      else d.append(nodo('p','Finaliza este ticket o vacíalo para liberar el pedido.'));
      return;
    }
    try{
      const {pedidos}=await llamar({accion:'listar'});
      if(!pedidos.length)d.append(nodo('p','Sin pedidos web pendientes.'));
      for(const p of pedidos){
        d.append(nodo('p',p.id.slice(-8)+' · vence '+new Date(p.vence).toLocaleTimeString('es-CO')+' · '+(p.detalle||'')+' · '+p.items.map(i=>i.cantidad+' × '+i.nombre).join(', ')),boton('Cargar $'+p.total.toLocaleString('es-CO'),()=>cargar({id:p.id,clave:crypto.randomUUID()})));
      }
    }catch(e){d.append(nodo('p',e.message))}
  });
  btn.style.cssText+=';font-size:11px;padding:5px 8px;min-height:34px';
  document.querySelector('.ticket-header h2')?.after(btn);
  return {cerrar,asignado:()=>Boolean(leer()),validar(carrito){
    const p=leer();
    if(cargado&&(!p||clave()!==cargado)){panel('Cambió la sesión').append(nodo('p','Recarga la caja y verifica el ticket.'));return false}
    if(!p)return true;
    if(!navigator.onLine||p.pendiente||p.vence<=Date.now()||!p.items||!igual(p.items,carrito)){
      panel('Pedido pendiente').append(nodo('p','Revisa el pedido en WhatsApp. Deben coincidir los productos, precios y cantidades.'));return false;
    }return true;
  }};
}
