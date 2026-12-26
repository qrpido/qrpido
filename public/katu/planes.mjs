export const planes={"base":{"nombre":"Base","cop":80000,"productos":100},"crecimiento":{"nombre":"Crecimiento","cop":180000,"productos":500},"escala":{"nombre":"Escala","cop":360000,"productos":2000}};
export const resumen=Object.values(planes).map(p=>p.nombre+' $'+p.cop.toLocaleString('es-CO')).join(' · ')+' COP al mes';
