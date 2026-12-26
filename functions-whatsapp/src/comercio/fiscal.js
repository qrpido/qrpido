'use strict';
// Mismo formato del POS. Hora colombiana UTC-5.
module.exports = (ticketData) => {
            const fechaActual = new Date(Date.now()-5*3600000);
            const fechaIso = fechaActual.toISOString().split('T')[0];
            const horaIso = fechaActual.toISOString().slice(11,19);

            let totalGravableCentavos = 0;
            let totalImpuestoCentavos = 0;
            let totalExentoCentavos = 0;

             const itemsCanonicos = (ticketData.productos || []).map(function(prod) {
 const subtotal = prod.subtotal !== undefined
 ? Math.round(Number(prod.subtotal))
 : (prod.precio_fijado_balanza ? Math.round(Number(prod.precio)) : Math.round(Number(prod.precio) * Number(prod.cantidad)));
 const esIva19 = String(prod.impuesto) === "19";

                let baseLinea = subtotal;
                let ivaLinea = 0;
                let porcentaje = 0;

                if (esIva19) {
                    porcentaje = 19;
                    baseLinea = Number((subtotal / 1.19).toFixed(2));
                    ivaLinea = Number((subtotal - baseLinea).toFixed(2));
                    totalGravableCentavos += baseLinea;
                    totalImpuestoCentavos += ivaLinea;
                } else {
                    totalExentoCentavos += subtotal;
                }

                return {
                    sku: String(prod.codigo_barras || prod.plu || prod.id_prod || "GENERICO"),
                    nombre: String(prod.nombre || "Articulo sin descripcion"),
                    cantidad: Number(prod.cantidad),
                    unidad: prod.unidad_medida || "und",
                    precio_unitario_bruto: Number(prod.precio),
                    precio_unitario_base: esIva19 ? Number((prod.precio / 1.19).toFixed(2)) : Number(prod.precio),
                    subtotal: subtotal,
                    base_gravable: baseLinea,
                    impuesto_monto: ivaLinea,
                    porcentaje_impuesto: porcentaje,
                    tipo_impuesto: esIva19 ? "01" : "ZZ"
                };
            });

            const baseFinal = Math.round(totalGravableCentavos);
            const exentoFinal = Math.round(totalExentoCentavos);
            const totalPagar = Math.round(Number(ticketData.total));
            const ivaFinal = totalGravableCentavos > 0 ? (totalPagar - baseFinal - exentoFinal) : 0;

            const nitLimpio = (ticketData.cliente?.nit || "222222222222").replace(/\D/g, '');
            const esContingenciaOffline = Boolean(ticketData.factura_electronica && false);

            const pagosCanonicos = (ticketData.metodos_pago_split || []).map(p => ({
                metodo_pos: p.metodo,
                codigo_medio_pago_dian: p.metodo === 'TARJETA' ? "48" : (p.metodo === 'NEQUI' ? "47" : "10"),
                monto: Math.round(p.monto),
                referencia: p.referencia || null
            }));

            if (pagosCanonicos.length === 0) {
                pagosCanonicos.push({
                    metodo_pos: ticketData.metodo_pago,
                    codigo_medio_pago_dian: ticketData.metodo_pago === 'TARJETA' ? "48" : (ticketData.metodo_pago === 'NEQUI' ? "47" : "10"),
                    monto: totalPagar,
                    referencia: ticketData.referencia_datafono || null
                });
            }

            return {
                ticket_id_origen: ticketData.ticketIdLocal,
                fecha: fechaIso,
                hora: horaIso,
                tipo_documento_dian: ticketData.factura_electronica ? (esContingenciaOffline ? "04" : "01") : "POS_ELECTRONICO",
                tipo_operacion: esContingenciaOffline ? "CONTINGENCIA_DIAN" : "ESTANDAR",
                codigo_contingencia: esContingenciaOffline ? "04" : null,
                motivo_contingencia: esContingenciaOffline ? "Falla de conectividad o fluido electrico en terminal POS" : null,
                timestamp_emision_contingencia: esContingenciaOffline ? new Date().toISOString() : null,
                 cliente: {
 numero_documento: nitLimpio,
 tipo_documento: (ticketData.cliente && ticketData.cliente.tipo_documento)
 ? String(ticketData.cliente.tipo_documento).trim()
 : (nitLimpio === "222222222222" ? "13" : (nitLimpio.length === 10 ? "31" : "13")),
 dv: (ticketData.cliente && ticketData.cliente.dv)
 ? String(ticketData.cliente.dv).replace(/\D/g, '').slice(0, 1)
 : "",
 razon_social: (ticketData.cliente && ticketData.cliente.nombre) ? ticketData.cliente.nombre : "Consumidor Final",
 email: (ticketData.cliente && ticketData.cliente.email) ? ticketData.cliente.email : ""
 },
                totales: {
                    total_pagar: totalPagar,
                    base_gravable: baseFinal,
                    impuesto_iva: ivaFinal,
                    total_exento: exentoFinal
                },
                items: itemsCanonicos,
                pagos: pagosCanonicos
            };
        };
