export function palabraAVisemasPiro(palabra) {
  const w = String(palabra || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  if (!w) return [];
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const ch = w[i], nxt = w[i + 1] || '', dig = ch + nxt;
    let v = '';
    if (dig === 'ch' || dig === 'sh') { v = 'boca_sh'; i++; }
    else if (dig === 'ph') { v = 'boca_fv'; i++; }
    else if (dig === 'qu' || dig === 'oo' || dig === 'wh') { v = 'boca_oo'; i++; }
    else if (dig === 'aw' || dig === 'ay' || dig === 'ai') { v = 'boca_aa'; i++; }
    else if (dig === 'or') { v = 'boca_oh'; i++; }
    else if (ch === 'a') v = 'boca_aa';
    else if (ch === 'e' || ch === 'i' || ch === 'y') v = 'boca_ee';
    else if (ch === 'o') v = 'boca_oh';
    else if (ch === 'u' || ch === 'w') v = 'boca_oo';
    else if (ch === 'm' || ch === 'b' || ch === 'p') v = 'boca_mbp';
    else if (ch === 'f' || ch === 'v') v = 'boca_fv';
    if (v && (out.length === 0 || out[out.length - 1] !== v)) out.push(v);
  }
  if (!out.length) out.push('boca_ee');
  return out;
}
