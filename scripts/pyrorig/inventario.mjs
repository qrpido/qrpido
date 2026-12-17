import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const familias=[
  ['Conectores',/edt|drive|chincheta/],
  ['Interfaz antigua',/\.html$|\.css$|shell|[-]ui-|\/app\.js/],
  ['Fábrica y validación',/fabrica|certificador|ojos|guia-360/],
  ['Rig y composición',/compositor|manos|tobillos|cadera|rig\.js/],
  ['Tiempo y salida',/hibrido|timeline|export|ritmo/],
  ['Producción',/universo|proyecto|direccion|produccion/]
];
export function inventario(ref){
  const filas=execFileSync('git',['ls-tree','-r',ref,'--','public'],{encoding:'utf8'})
    .split('\n').filter(x=>/\tpublic\/piro-.*\.(?:html|m?js|css)$/.test(x));
  const grupos={};
  for(const fila of filas){
    const [objeto,ruta]=fila.split('\t');
    const bytes=readFileSync(ruta);
    const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    if(!objeto.endsWith(' '+hash))throw Error('Revisar cambios locales en '+ruta);
    const grupo=familias.find(([,re])=>re.test(ruta))?.[0]||'Revisión';
    (grupos[grupo]??=[]).push({ruta,hash,bytes:bytes.length});
  }
  return {ref,total:filas.length,grupos};
}
