import {EXPRESIONES_MEME} from './expresiones-meme.mjs';
import {exigir} from '../core/base.mjs';
export const emociones=['neutra','alegre','triste','enfado','sorpresa'];
export const miradas=['auto','centro','izquierda','derecha','arriba','abajo'];
export const variantes=[...miradas.slice(2).map(x=>'ojos_'+x),...emociones.slice(1).flatMap(x=>['cejas_'+x,'boca_'+x])];
export const inicial=()=>({emocion:'neutra',mirada:'auto',expresion:'neutra',parpadeo:true,texto:''});
export const limite=12*1024*1024;
export function validarActuacion(r){
  const a=r.actuacion;
  if(a!==undefined)exigir(a&&emociones.includes(a.emocion)&&miradas.includes(a.mirada)&&
    typeof a.parpadeo==='boolean'&&typeof a.texto==='string'&&a.texto.length<=1200&&(a.expresion===undefined||Boolean(EXPRESIONES_MEME[a.expresion])),'Actuación inválida.');
  if(r.voz!==undefined)exigir(r.voz instanceof Blob&&r.voz.size>0&&r.voz.size<=limite,'Audio inválido.');
}
