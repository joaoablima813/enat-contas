// Resumo de um orçamento para o cliente distinguir vários orçamentos na sua página:
// o que é (com monosplit/multisplit no ar condicionado) e a marca orçamentada.
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Marcas procuradas nas descrições quando o orçamento não tem marca nem linhas da tabela de preços.
const MARCAS = ['Mitsubishi Electric', 'Mitsubishi Heavy', 'Daikin', 'Mitsubishi', 'Fujitsu', 'Panasonic', 'Toshiba', 'Hitachi', 'Samsung', 'LG', 'Haier', 'Gree', 'Midea', 'Hisense', 'TCL', 'Carrier', 'Tosot', 'Airwell', 'Sharp', 'Bosch', 'Vaillant', 'Ariston', 'Baxi', 'Junkers', 'Thermor', 'Atlantic', 'Chofu', 'Huawei', 'AlphaESS', 'Fronius', 'SMA', 'Growatt', 'GoodWe', 'Solis', 'Sungrow', 'Jinko', 'LONGi', 'Trina', 'JA Solar', 'Canadian Solar', 'Wallbox'];
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const bonita = (m) => {
  const s = String(m || '').replace(/\s+/g, ' ').trim();
  const conhecida = MARCAS.find((x) => norm(x) === norm(s));
  if (conhecida) return conhecida;
  return s.length > 3 && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : s;
};

export function resumoOrcamento(q = {}) {
  const topics = (q.topics || []).map((t) => String(t || '').trim()).filter(Boolean);
  const lines = Array.isArray(q.lines) ? q.lines : [];
  const equip = lines.filter((l) => /equipamento/i.test(l?.kind || ''));
  const texto = norm(lines.map((l) => l?.description).join('\n'));

  // Monosplit ou multisplit (só no ar condicionado).
  let sistema = '';
  const ehAC = (t) => /ar condicionado|split|climatizacao/.test(norm(t));
  if (topics.some(ehAC) || /split/.test(texto)) {
    const multi = /multi[\s-]?split|\bmulti\b|\d+\s?saidas/.test(texto);
    const mono = /mono[\s-]?split|interior\s?\+\s?exterior|\bui\s?\+\s?ue\b|\bconjunto\b/.test(texto);
    // Sem indicação de multisplit: um split por divisão (o normal, e o que a app assume).
    sistema = multi && mono ? 'monosplit e multisplit' : multi ? 'multisplit' : 'monosplit';
  }
  const partes = topics.length ? [...topics] : ['Orçamento'];
  if (sistema) {
    const i = partes.findIndex(ehAC);
    if (i >= 0) partes[i] = partes[i] + ' ' + sistema;
    else partes.push('Ar condicionado ' + sistema);
  }

  // Marca: a escolhida no orçamento; senão a das linhas da tabela de preços; senão a que aparece nas descrições.
  const marcas = [];
  const junta = (m) => { const b = bonita(m); if (b && !marcas.some((x) => norm(x) === norm(b))) marcas.push(b); };
  if (String(q.brand || '').trim()) junta(q.brand);
  else {
    for (const l of equip) if (l?.catalog?.brand) junta(l.catalog.brand);
    if (!marcas.length) {
      const desc = norm((equip.length ? equip : lines).map((l) => l?.description).join('\n'));
      for (const m of MARCAS) {
        if (marcas.some((x) => norm(x).startsWith(norm(m)) || norm(m).startsWith(norm(x)))) continue;
        if (new RegExp('(^|[^a-z0-9])' + reEsc(norm(m)) + '($|[^a-z0-9])').test(desc)) junta(m);
      }
    }
  }
  return { titulo: partes.join(', '), marca: marcas.slice(0, 3).join(' / ') };
}
