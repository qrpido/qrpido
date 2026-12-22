// Rodilla suave después de la suma. Reserva margen antes de codificar.
export function limitarPCM(x){
  if(!Number.isFinite(x))return 0;
  const a=Math.abs(x);
  return a<=.75?x:Math.sign(x)*(.75+.17*Math.tanh((a-.75)/.17));
}
// El mismo PCM puede sonar con niveles distintos en cada turno.
export function conectarVoz(ctx,src,bus,nivel=1){
  if(nivel===1){src.connect(bus);return}
  const volumen=ctx.createGain();volumen.gain.value=nivel;
  src.connect(volumen);volumen.connect(bus);
}
let curva;
export function busVocal(ctx,destino){
  if(!curva)curva=Float32Array.from({length:32769},(_,i)=>limitarPCM((i/16384-1)*4));
  // WaveShaper interpola en [-1,1]. El preescalado deja margen para señales sumadas.
  const entrada=ctx.createGain(),forma=ctx.createWaveShaper();
  entrada.gain.value=.25;forma.curve=curva;
  entrada.connect(forma);forma.connect(destino);
  return entrada;
}
