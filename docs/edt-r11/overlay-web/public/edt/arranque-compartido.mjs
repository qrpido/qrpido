import GeokatuDB from '../core-db.js';
import {db} from '../firebase-config.js';
import {montarEdtCompartido} from './ui-compartido.mjs';
import {crearTransporteEdt} from './transporte.mjs';
const auth=GeokatuDB.SecurityService;
let usuario=null; // Auth's current User, never a UID supplied by a form.
const transporte=crearTransporteEdt({obtenerToken:()=>usuario?.getIdToken?.()});
montarEdtCompartido({db,reservarEnServidor:transporte.reservarMigracion,buzonPrivado:transporte,observar:f=>auth.observarEstadoSesion(u=>{usuario=u;f(u);}),entrar:async()=>{const r=await auth.iniciarConGoogle();if(!r.success)throw Error(r.error||'No se pudo iniciar sesión');},salir:()=>auth.cerrarSesion()});
