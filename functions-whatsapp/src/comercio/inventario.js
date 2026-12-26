'use strict';
// stock_actual is updated by POS. New WMS records also carry both location balances.
function disponible(p) {
  if (!p || p.activo === false || p.eliminado || p.agotado || p.agotado_manual) return 0;
  const piso = p.stock_piso ?? p.stock_piso_venta ?? p.stockPiso;
  const bodega = Number(p.stock_bodega ?? p.stockBodega ?? 0);
  const total = Number(p.stock_actual ?? p.stock_total ?? p.stockTotal ?? p.stock ?? (Number(piso) + bodega));
  const reservado = Number(p.stock_reservado ?? 0);
  if (![total,bodega,reservado].every(x=>Number.isFinite(x)&&x>=0)) return 0;
  const venta = p.vender_bodega === true || piso == null ? total : Math.min(Number(piso),total-bodega);
  return Number.isFinite(venta) ? Math.max(0, Math.floor((venta - reservado + 1e-9)*(p.es_pesable?1000:1))/(p.es_pesable?1000:1)) : 0;
}
async function paginaProductos(dir,objetivo,resumen=false) {
  for (const nombre of ['productos','Inventario']) {
    const base = dir.collection(nombre);
    if(objetivo && /^[a-zA-Z0-9_-]{1,96}$/.test(objetivo) && typeof base.doc==='function'){
      const d=await base.doc(objetivo).get();
      if(d.exists)return {docs:[d]};
      continue;
    }
    let snap = await base.limit(resumen?20:120).get();
    if (!snap.docs?.length) continue;
    const docs = [...snap.docs];
    while (snap.docs.length === 120 && docs.length < 2000 && typeof base.startAfter === 'function') {
      snap = await base.startAfter(docs.at(-1)).limit(Math.min(120,2000-docs.length)).get();
      docs.push(...snap.docs);
    }
    return {docs};
  }
  return {docs:[]};
}
module.exports={disponible,paginaProductos};
