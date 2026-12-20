const $=s=>document.querySelector(s);
const trazos={
 play:'M6 3l14 9-14 9Z',
 send:'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',
 pulse:'M2 12h5l3-8 4 16 3-8h5',
 library:'M3 10l9-7 9 7v11h-7v-7h-4v7H3Z',
 story:'M15 5l4 4 M4 20l5-1L21 7l-4-4L5 15Z M13 21h8',
 image:'M3 4h18v16H3Z M4 17l5-5 4 4 3-3 5 5 M15 8h1v1h-1Z',
 copy:'M7 8h13v13H7Z M4 16H3V3h13v2',
 search:'M17 10a7 7 0 1 0-14 0 7 7 0 0 0 14 0 M15 15l6 6',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 folder:'M2 6h8l2 3h10v11H2Z M3 12h18'
};
function icono(k){
  const ns='http://www.w3.org/2000/svg',v=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  v.setAttribute('viewBox','0 0 24 24');v.setAttribute('aria-hidden','true');p.setAttribute('d',trazos[k]);v.append(p);return v;
}
function descargar(blob,nombre){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=nombre;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

export { $, icono, descargar };
