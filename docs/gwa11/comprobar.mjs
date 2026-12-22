import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
const files=JSON.parse(readFileSync(resolve(dir,'archivos.json'),'utf8'))
const root=resolve(process.argv[2]||'.')
let problems=0
for(const [path,{before,after}] of Object.entries(files)){
 const file=resolve(root,path)
 const value=existsSync(file)?createHash('sha256').update(readFileSync(file)).digest('hex'):null
 if(value!==after&&value!==before){console.error('Revisar cambios locales en',path);problems++}
}
if(problems)process.exitCode=1
else console.log('Archivos compatibles con la base o con GWA-11. No se escribió nada.')
