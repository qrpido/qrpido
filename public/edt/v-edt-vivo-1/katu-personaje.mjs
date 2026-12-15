// KATU-05 · Caché de recursos gráficos
const katuPngCache = new Map();

export function crearKatu(mood='happy',size=220){
  const root=document.createElement('div');
  root.className='katu-character';
  root.style.cssText=`position:relative;width:${size}px;height:${size}px;flex:none;`;
  root.setAttribute('aria-hidden','true');

  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const parts={};

  function pieza(name,draw){
    const common=['cuerpo','hoja','rostro','sombra'].includes(name);
    const key=(common?'base':mood)+':'+name;
    let png=katuPngCache.get(key);
    if(!png){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=256;
      const c=canvas.getContext('2d');
      draw(c);
      png=canvas.toDataURL('image/png');
      if(katuPngCache.size<100)katuPngCache.set(key,png);
    }
    const img=new Image();
    img.src=png;
    img.alt='';
    img.draggable=false;
    img.dataset.piece=name;
    img.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    root.append(img);
    parts[name]=img;
    return img;
  }

  function forma(c,d,color){
    c.fillStyle=color;
    c.fill(new Path2D(d));
  }

  function oval(c,x,y,rx,ry,color,angle=0){
    c.beginPath();
    c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);
    c.fillStyle=color;
    c.fill();
  }

  function linea(c,d,color,width){
    c.strokeStyle=color;
    c.lineWidth=width;
    c.lineCap='round';
    c.stroke(new Path2D(d));
  }

  function degradado(c,x,y,x2,y2,colors){
    const g=c.createLinearGradient(x,y,x2,y2);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }

  function animar(node,frames,duration,delay=0){
    if(reduced)return;
    node.animate(frames,{
      duration,delay,iterations:Infinity,
      easing:'ease-in-out'
    });
  }

  pieza('sombra',c=>{
    oval(c,124,242,61,7,'rgba(0,0,0,.23)');
  });

  pieza('cuerpo',c=>{
    const orange=degradado(c,60,58,158,231,
      ['#ffb331','#ff8508','#f96900','#c64200']);
    forma(c,
      'M163 39 C144 76 157 76 185 91 C237 121 232 179 192 208 C164 229 132 242 103 231 C45 208 23 164 45 118 C67 73 120 76 163 39Z',
      orange);
    forma(c,
      'M42 139 Q52 193 112 216 Q162 234 210 183 C181 227 135 246 102 231 Q36 204 42 139Z',
      '#dc4c00');
    forma(c,
      'M151 59 Q139 78 163 83 L184 92 Q150 90 130 76Z',
      '#d54b00');
    oval(c,82,96,17,6,'#ffd675',-.58);
    oval(c,62,112,5,3,'#ffda81',-.6);
  });

  const leaf=pieza('hoja',c=>{
    forma(c,
      'M155 52 C161 19 180 8 207 15 Q227 22 243 9 C235 49 203 61 175 49 Q165 45 155 52Z',
      degradado(c,177,10,204,56,
        ['#d9f739','#8dce29','#398c32']));
    forma(c,
      'M156 52 Q176 30 203 30 Q230 25 243 9 Q232 47 201 50 Q177 47 156 52Z',
      '#5eb344');
    linea(c,'M152 59 Q165 37 201 30','#9bce34',3);
  });

  leaf.style.transformOrigin='61% 20%';
  animar(leaf,[
    {transform:'rotate(-4deg)'},
    {transform:'rotate(7deg)'},
    {transform:'rotate(-4deg)'}
  ],3200);

  pieza('rostro',c=>{
    forma(c,
      'M69 163 C60 129 85 108 123 98 C158 87 190 91 203 118 C224 160 198 191 159 203 C113 218 80 198 69 163Z',
      degradado(c,101,98,162,210,
        ['#40374e','#271f35','#17172d']));
  });


  // KATU-04 · Expresiones independientes

  // KATU-07 · Sueño sin conexión
  if(mood==='sleep'){
    root.classList.add('katu-sleep');

    for(const animation of leaf.getAnimations()){
      animation.cancel();
    }

    pieza('ojos_dormidos',c=>{
      linea(c,'M88 148 Q108 170 130 143','#eeeef2',6);
      linea(c,'M153 132 Q172 151 194 124','#eeeef2',6);

      linea(c,'M88 148 l-6 -3','#eeeef2',3);
      linea(c,'M194 124 l5 -5','#eeeef2',3);
    });

    pieza('cejas_dormidas',c=>{
      linea(c,'M92 127 Q107 120 119 124','#141522',4);
      linea(c,'M158 112 Q172 105 185 110','#141522',4);
    });

    pieza('boca_dormida',c=>{
      oval(c,145,175,7,6,'#10121c');
      oval(c,145,178,4,2,'#858590');
    });

    for(const [side,x,y,a] of [
      ['izq',126,205,-.4],
      ['der',154,201,.35]
    ]){
      pieza('mano_dormida_'+side,c=>{
        oval(c,x,y,19,13,
          degradado(c,x,y-13,x,y+13,
          ['#e0e3e9','#afb4be','#777e89']),a);
        oval(c,x-5,y-7,8,6,'#cdd1d9',a);
      });
    }

    const body=document.createElement('div');
    body.style.cssText=
      'position:absolute;inset:0;filter:grayscale(1);transform-origin:50% 85%;';

    for(const node of [...root.children]){
      if(node.dataset.piece!=='sombra')body.append(node);
    }
    root.append(body);

    animar(body,[
      {transform:'translateY(1%) rotate(-5deg) scaleY(.97)'},
      {transform:'translateY(-1%) rotate(-3deg) scaleY(1.015)'},
      {transform:'translateY(1%) rotate(-5deg) scaleY(.97)'}
    ],4400);

    const sleepMarks=pieza('sueno',c=>{
      c.textAlign='center';
      c.textBaseline='middle';
      c.strokeStyle='#171e2b';
      c.lineWidth=5;
      c.lineJoin='round';

      for(const [x,y,s] of [
        [46,86,25],
        [64,60,34],
        [91,30,45]
      ]){
        c.font='900 '+s+'px sans-serif';
        c.strokeText('Z',x,y);
        c.fillStyle='#c3d8f5';
        c.fillText('Z',x,y);
      }
    });

    animar(sleepMarks,[
      {transform:'translateY(2%)',opacity:.6},
      {transform:'translateY(-2%)',opacity:1},
      {transform:'translateY(2%)',opacity:.6}
    ],3200);

    root.piezas=parts;
    return root;
  }

  const tender=mood==='alert';
  const sad=mood==='sad';
  const happy=mood==='happy';
  const excited=mood==='excited';
  const guide=mood==='guide';

  const eyes=tender
    ? [['izq',111,151,31,31],['der',174,134,29,29]]
    : [['izq',113,151,27,32],['der',174,133,24,30]];

  for(const [side,x,y,rx,ry] of eyes){
    const left=side==='izq';

    const eye=pieza('ojo_'+side,c=>{
      if(happy){
        linea(c,
          'M'+(x-20)+' '+(y+3)+
          ' Q'+x+' '+(y-25)+' '+(x+20)+' '+(y-3),
          '#ffebcf',7);
        return;
      }
      oval(c,x,y,rx,ry,'#fff1da',tender?0:-.28);
    });

    const pupil=pieza('pupila_'+side,c=>{
      if(happy)return;

      if(tender){
        const px=x+(left?2:-2);
        const py=y-3;
        const r=rx-4;

        const iris=c.createRadialGradient(
          px-4,py-8,2,px,py,r
        );
        iris.addColorStop(0,'#17111c');
        iris.addColorStop(.68,'#1c1420');
        iris.addColorStop(.88,'#553523');
        iris.addColorStop(1,'#9c5b25');

        oval(c,px,py,r,r,iris);
        oval(c,px,py-2,r*.84,r*.84,'#100e18');

        const shine=c.createRadialGradient(
          px-8,py-11,1,px-8,py-11,11
        );
        shine.addColorStop(0,'#ffffff');
        shine.addColorStop(.65,'#fff7e6');
        shine.addColorStop(1,'rgba(255,255,255,0)');

        oval(c,px-8,py-11,10,10,shine);
        oval(c,px-9,py-12,6.5,6.5,'#fff');
        oval(c,px+9,py-5,3.4,3.4,'#fff');
        oval(c,px+5,py+13,5,2.5,'#d99752',-.3);
        oval(c,px-10,py+9,2,2,'#fff9dc');

        linea(c,
          'M'+(px-12)+' '+(py+17)+
          ' Q'+px+' '+(py+23)+' '+(px+12)+' '+(py+16),
          '#f5ae5a',1.5);
        return;
      }

      const px=x+(sad?-3:guide?5:1);
      const py=y+(sad?6:excited?-4:-2);
      const r=excited?18:15;

      oval(c,px,py,r,22,'#583823',-.2);
      oval(c,px,py-2,r-2,19,'#15131e',-.2);
      oval(c,px+5,py-11,5,5,'#ffb13e');
      oval(c,px+6,py-12,3.5,3.5,'#fff');
      oval(c,px-6,py+8,2,2,'#fff');

      if(excited){
        linea(c,
          'M'+(px-7)+' '+(py-12)+
          'v10 M'+(px-12)+' '+(py-7)+'h10',
          '#fff',2.5);
      }
    });

    const group=document.createElement('div');
    group.style.cssText='position:absolute;inset:0;';
    group.style.transformOrigin=(x/2.56)+'% '+(y/2.56)+'%';
    root.append(group);
    group.append(eye,pupil);

    const lid=pieza('parpado_'+side,c=>{
      linea(c,
        'M'+(x-rx+4)+' '+y+
        ' Q'+x+' '+(y-9)+' '+(x+rx-4)+' '+(y-3),
        '#151220',4);
    });
    lid.style.opacity='0';

    if(!happy){
      const duration=tender?4700:sad?4100:3300;

      animar(group,[
        {transform:'scaleY(1)',offset:0},
        {transform:'scaleY(1)',offset:.92},
        {transform:'scaleY(.02)',offset:.95},
        {transform:'scaleY(.02)',offset:.96},
        {transform:'scaleY(1)',offset:1}
      ],duration);

      animar(lid,[
        {opacity:0,offset:0},
        {opacity:0,offset:.94},
        {opacity:1,offset:.95},
        {opacity:1,offset:.96},
        {opacity:0,offset:.98},
        {opacity:0,offset:1}
      ],duration);

      animar(pupil,[
        {transform:'translate(0,0)'},
        {transform:tender?'translate(0,-.35%)':
          'translate(-1.2%,.5%)',offset:.4},
        {transform:'translate(0,0)'}
      ],tender?4200:3200);
    }

    pieza('ceja_'+side,c=>{
      const h=y-ry-5;
      if(tender||sad){
        const d=left
          ? 'M'+(x-15)+' '+(h+4)+' q14 0 25 -8'
          : 'M'+(x-12)+' '+(h-4)+' q12 8 24 7';
        linea(c,d,'#15121e',tender?3:4);
      }else{
        linea(c,
          'M'+(x-14)+' '+h+
          ' q12 -8 25 -2','#171323',3.5);
      }
    });

    pieza('mejilla_'+side,c=>{
      if(!(tender||happy||excited))return;
      const cx=left?103:183;
      const cy=left?183:163;
      const g=c.createRadialGradient(cx,cy,1,cx,cy,15);
      g.addColorStop(0,'rgba(255,113,119,.65)');
      g.addColorStop(1,'rgba(255,113,119,0)');
      oval(c,cx,cy,15,7,g,-.2);
    });
  }

  pieza('boca',c=>{
    if(tender){
      linea(c,'M137 178 Q143 185 149 177 Q155 182 160 173',
        '#100d19',3.3);
    }else if(sad){
      linea(c,'M137 184 Q147 168 161 179','#100d19',4);
    }else if(happy){
      linea(c,'M131 169 Q148 192 167 162','#100d19',5);
    }else if(guide){
      linea(c,'M137 175 Q149 185 160 169','#100d19',4);
    }else{
      forma(c,'M128 168 Q148 176 169 160 Q172 190 152 195 Q133 197 128 168Z',
        '#170f1c');
      forma(c,'M137 186 Q151 175 165 182 Q155 201 137 186Z',
        '#ff8273');
      forma(c,'M131 169 Q149 176 166 163 Q159 177 137 176Z',
        '#fff1d8');
    }
  });

  const hands=tender
    ? [['izq',129,205,-.55],['der',156,201,.4]]
    : excited
      ? [['izq',34,135,-.8],['der',222,104,.7]]
      : sad
        ? [['izq',62,220,-.4],['der',202,202,.35]]
        : guide
          ? [['izq',37,207,-.6],['der',224,135,-.8]]
          : [['izq',42,207,-.6],['der',220,183,-.5]];

  for(const [side,x,y,a] of hands){
    const hand=pieza('mano_'+side,c=>{
      oval(c,x,y,19,13,
        degradado(c,x,y-13,x,y+13,
          ['#ffc255','#ff890c','#d94a00']),a);
      oval(c,x-6,y-8,8,6,'#ff9b24',a);
      oval(c,x-7,y-10,4,2,'#ffda7b',a);
    });

    hand.style.transformOrigin=(x/2.56)+'% '+(y/2.56)+'%';

    const lift=tender?-1:excited?-5:guide?-2.5:-1.5;
    const angle=tender?2:excited?19:guide?10:4;

    animar(hand,[
      {transform:'translateY(0) rotate(0deg)'},
      {transform:'translateY('+lift+'%) rotate('+
        (side==='izq'?-angle:angle)+'deg)'},
      {transform:'translateY(0) rotate(0deg)'}
    ],tender?2900:excited?850:2700);
  }

  root.piezas=parts;
  return root;
}
