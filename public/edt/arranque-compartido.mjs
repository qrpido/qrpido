import GeokatuDB from '../core-db.js';
import {db} from '../firebase-config.js';
import {montarEdtCompartido} from './ui-compartido.mjs';
const auth=GeokatuDB.SecurityService;
montarEdtCompartido({db,observar:f=>auth.observarEstadoSesion(f),entrar:async()=>{const r=await auth.iniciarConGoogle();if(!r.success)throw Error(r.error||'No se pudo iniciar sesión');},salir:()=>auth.cerrarSesion()});
