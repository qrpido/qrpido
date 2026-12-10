import GeokatuDB from '../core-db.js';
import {montarInicio} from './inicio.mjs';
const a=GeokatuDB.SecurityService;
montarInicio({observe:f=>a.observarEstadoSesion(f),login:async()=>{const r=await a.iniciarConGoogle();if(!r.success)throw Error('NO_AUTENTICADO');},logout:()=>a.cerrarSesion()});
