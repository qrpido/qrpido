import os, functools,http.server, pathlib, threading, sys
from playwright.sync_api import sync_playwright
d=pathlib.Path(__file__).resolve().parents[3]
version='v-ace7230cd27578f8'
h=(d/'docs/edt-au3/candidato-ace7230cd27578f8/edt-candidato.html').read_text().replace('/'+version+'/inicio.mjs','/'+version+'/fixture.mjs')
fixture=f"""
import {{montarEstudio}} from '/edt/{version}/estudio.mjs';
document.getElementById('acceso-shell').hidden=true;document.getElementById('estilo-acceso').media='not all';document.getElementById('estilo-estudio').media='all';
const space='alta-'+'c'.repeat(48);
const assigned=[{{id:'t1',title:'Primera',state:'pendiente'}},{{id:'t2',title:'Segunda',state:'pendiente'}}];let calls=[],fails=0;
window.out=()=>calls;
function agente(m,b){{
 if(m==='agentLink'&&b.op==='recibir')return Promise.resolve({{grants:[{{id:'g',scope:'ejecutor'}}]}});
 if(m==='agentLink'&&b.op==='acceso')return Promise.resolve({{generation:'g',spaceId:space,projectId:space,project:{{name:'Prueba'}},assigned}});
 calls.push([b.op,b.ticketId,b.requestId]);let status;
 if(b.op==='reclamar'&&b.ticketId==='t1')throw Object.assign(Error('lock'),{{code:'RECURSO_OCUPADO',status:409}});
 if(b.op==='consultarEntrega'){{const r=localStorage.getItem('recibo-fixture');return Promise.resolve(r?JSON.parse(r):{{projectId:space,ticketId:b.ticketId,status:'sin_recibo'}});}}
 if(b.op==='entregar'){{localStorage.setItem('recibo-fixture',JSON.stringify({{projectId:space,ticketId:b.ticketId,status:'confirmada',state:'revision',orderId:'orden',receiptId:'recibo-final'}}));throw Error('acuse de entrega perdido');}}
 const x={{projectId:space,ticketId:b.ticketId,orderId:'orden',receiptId:'recibo',execRev:1,state:'pendiente'}};
 return Promise.resolve(b.op==='reclamar'?{{...x,ticket:{{id:b.ticketId,state:'activo',title:'Segunda',goal:'Meta',criteria:[]}}}}:x);
}}
montarEstudio({{host:document.getElementById('estudio-montaje'),plantilla:document.getElementById('estudio-plantilla'),proyectos:[{{id:space,nombre:'Abrir proyecto'}}],abrir:(id,cb)=>cb({{estado:'listo',v:{{project:{{id:space,spaceId:space,name:'Prueba',goal:'Meta'}},tickets:[],events:[]}}}}),crear:async()=>{{}},salir:()=>{{}},actualizar:async()=>{{}},agente}});

"""
class Handler(http.server.SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path in ('/edt','/edt/'+version+'/fixture.mjs'):
   body=(h if self.path=='/edt' else fixture).encode()
   self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8' if self.path=='/edt' else 'text/javascript; charset=utf-8');self.end_headers();self.wfile.write(body)
  else: super().do_GET()
 def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=d/'public'));threading.Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('EDT_CHROMIUM'),args=['--no-sandbox'])
 ctx=b.new_context(viewport={'width':390,'height':844})
 def abrir():
  page=ctx.new_page();page.set_default_timeout(3500);page.goto(f'http://127.0.0.1:{s.server_port}/edt')
  page.get_by_role('button',name='Abrir proyecto',exact=True).click(timeout=3000)
  page.locator('[data-view-link=agente]').first.click(timeout=3000)
  page.get_by_text('Acceder como ejecutor',exact=True).click()
  page.get_by_role('button',name='Mis accesos',exact=True).click()
  page.get_by_role('button',name='Abrir acceso 1',exact=True).click()
  return page
 page=abrir()
 page.get_by_role('button',name='Tomar siguiente disponible',exact=True).click()
 page.get_by_text('Recepción registrada. La entrega no se aprueba sola.',exact=True).wait_for(timeout=3000)
 page.get_by_role('textbox',name='Resultado',exact=True).fill('Prueba')
 page.get_by_role('textbox',name='Referencia de evidencia',exact=True).fill('Evidencia')
 page.get_by_role('button',name='Devolver para revisión',exact=True).click()
 page.get_by_text('No se confirmó la operación. No incluyas datos nuevos al reintentar.',exact=True).wait_for(timeout=3000)
 page.close()
 page=abrir();page.locator('#agente-operaciones select').last.select_option('t2')
 page.get_by_role('button',name='Comprobar entrega',exact=True).click()
 page.get_by_text('El servidor confirma el recibo de tu entrega. No la envíes otra vez.',exact=True).wait_for(timeout=3000)
 assert [x[0] for x in page.evaluate('window.out()')]==['consultarEntrega']
 print('Chromium 390 px: cerrar, reabrir, comprobar entrega sin reenviar. Servidor simulado.')
