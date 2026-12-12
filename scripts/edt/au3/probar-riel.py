import os, functools,http.server, pathlib, threading, sys
from playwright.sync_api import sync_playwright
d=pathlib.Path(__file__).resolve().parents[3]
version='v-ace7230cd27578f8'
h=(d/'docs/edt-au3/candidato-ace7230cd27578f8/edt-candidato.html').read_text().replace('/'+version+'/inicio.mjs','/'+version+'/fixture.mjs')
fixture=f"""
import {{montarEstudio}} from '/edt/{version}/estudio.mjs';
document.getElementById('acceso-shell').hidden=true;document.getElementById('estilo-acceso').media='not all';document.getElementById('estilo-estudio').media='all';
const tickets=Array.from({{length:9}},(_,i)=>({{id:'T'+i,title:i===0?'Bloqueo':i===1?'Independiente':i===2?'Título largo '+'l'.repeat(190):'Ticket '+i,goal:'x '.repeat(1100),proof:'evidencia '+i,criteria:['Texto de criterio'],deps:i===2?['T0']:[],state:i===0?'bloqueado':i===8?'aprobado':'pendiente',asignado:i===4,files:i===1?['archivo de muestra']:[]}}));
const v={{project:{{id:'p',name:'Prueba de riel',goal:'Proyecto sintético'}},tickets,events:[{{event:'evento global'}},{{event:'Avance atribuido',ticketId:'T1',actorLabel:'Ejecutor de prueba'}}]}};
montarEstudio({{host:document.getElementById('estudio-montaje'),plantilla:document.getElementById('estudio-plantilla'),proyectos:[{{id:'p',nombre:'Prueba de riel'}}],abrir:(id,cb)=>cb({{estado:'listo',v}}),crear:async()=>{{}},salir:()=>{{}},actualizar:async()=>{{}}}});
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
 for width in (360,390,412):
  for theme in ('clara','oscura'):
   page=b.new_page(viewport={'width':width,'height':844},reduced_motion='reduce'); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(f'http://127.0.0.1:{s.server_port}/edt')
   if theme=='oscura':
    page.locator('[data-nav=cuenta]').click();page.locator('#tema').select_option('oscura')
    page.locator('[data-nav=inicio]').click()
   page.get_by_role('button',name='Prueba de riel').click()
   page.get_by_role('button',name='Bloqueo · Bloqueada').click()
   page.get_by_role('button',name='Abrir siguiente disponible').click()
   assert page.get_by_role('button',name='Independiente · Pendiente').get_attribute('aria-pressed')=='true'
   page.get_by_role('button',name='Elementos',exact=True).click();assert page.get_by_text('archivo de muestra').is_visible()
   page.get_by_role('button',name='Bitácora',exact=True).click();assert page.locator('#ticket-detalle').get_by_text('Avance atribuido',exact=False).is_visible()
   assert not page.locator('#ticket-detalle').get_by_text('evento global',exact=False).count()
   page.locator('#lista-tareas').evaluate('e=>e.scrollLeft=245');page.wait_for_function('document.querySelector("#lista-tareas").scrollLeft>0')
   page.locator('[data-nav=cuenta]').click();page.locator('[data-nav=proyectos]').click()
   assert page.get_by_role('button',name='Bitácora',exact=True).get_attribute('aria-pressed')=='true'
   assert page.locator('#lista-tareas').evaluate('e=>e.scrollLeft')>0
   page.get_by_role('button',name='Objetivo',exact=True).click()
   for height in (844,500):
    page.set_viewport_size({'width':width,'height':height})
    m=page.evaluate("""() => {const r=document.querySelector('#lista-tareas'),m=document.querySelector('#panel-estudio'),d=document.querySelector('[data-nav=cuenta]');return [r.scrollWidth>r.clientWidth,m.scrollHeight>m.clientHeight,document.documentElement.scrollWidth===innerWidth,document.documentElement.scrollHeight<=innerHeight,d.getBoundingClientRect().bottom<=innerHeight]}""")
    assert all(m),(width,theme,height,m)
   page.locator('[data-nav=inicio]').click();page.get_by_role('button',name='Crear proyecto',exact=True).click()
   textarea=page.locator('#idea-campos textarea').first
   textarea.fill('Texto largo '+('contenido para teclado simulado '*40));assert textarea.evaluate('e=>document.activeElement===e')
   assert page.locator('[data-nav=cuenta]').evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')
   assert not errors,errors
   print(width,theme,'OK: riel horizontal, panel vertical, página fija, retorno y teclado simulado')
   page.close()
