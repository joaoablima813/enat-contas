// Orçamento automático rápido (poucos segundos):
// 1. Um modelo rápido lê o pedido e devolve só os dados da obra (divisões, áreas, metros, marca, o que excluir).
// 2. O servidor monta logo o kit completo de cada tipologia com os cálculos técnicos (quote-kit.mjs).
// 3. A app procura cada linha nas tabelas, catálogos e faturas; um modelo rápido escolhe o produto certo
//    (se falhar, a app escolhe sozinha pelas medidas).
// Os preços NUNCA vêm da IA: vêm das tabelas/catálogos (na app) ou da tabela de mão de obra do utilizador.
import OpenAI from 'openai';
import { EXTRACT, cleanSpec, buildPlan, UNITS, TOPICS } from './quote-kit.mjs';

export { KINDS, UNITS } from './quote-kit.mjs';
export const MODEL = 'gpt-5.4-mini';
const json = (status, body) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'content-type': 'application/json' } });
const clip = (s, n) => String(s ?? '').slice(0, n);
const safeArr = (a, n) => (Array.isArray(a) ? a.slice(0, n) : []);

function parseJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}

// Um único pedido curto à IA, com resposta em JSON. Sem ferramentas nem várias voltas: responde em segundos.
async function ask(instructions, input, { effort = 'none', timeout = 30000 } = {}) {
  const ai = new OpenAI({ timeout, maxRetries: 1 });
  const r = await ai.responses.create({ model: MODEL, instructions, input, store: false, reasoning: { effort }, text: { format: { type: 'json_object' } }, max_output_tokens: 8000 });
  if (!r.output_text) throw new Error('Resposta vazia da IA (' + r.status + ')');
  return parseJson(r.output_text);
}

export async function runFast(input) {
  const labour = input.maoObra.map((m) => `- ${m.id}: ${m.nome} (por ${m.unidade})`).join('\n') || '(sem tabela)';
  const msg = `PEDIDO / NOTAS DA VISITA:\n${input.texto}\n
Tipologias marcadas no orçamento: ${input.tipologias.join(', ') || '(nenhuma — deduz do pedido)'}
Marca já escolhida no orçamento: ${input.marca || '(nenhuma)'}
${input.regras ? `REGRAS DA EMPRESA (usa-as para preencher os campos que o pedido não diz):\n${input.regras}\n` : ''}
TABELA DE MÃO DE OBRA (ids):\n${labour}

Responde apenas com o objeto JSON.`;
  const spec = cleanSpec(await ask(EXTRACT, msg), input.maoObra.map((m) => m.id));
  // Um preço de mão de obra só conta se o número estiver mesmo escrito no pedido.
  const nums = new Set((input.texto.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => Number(n.replace(',', '.'))));
  spec.precos_mao_obra = spec.precos_mao_obra.filter((m) => nums.has(m.preco));
  if (!spec.tipologias.length && input.tipologias.length) Object.assign(spec, cleanSpec({ ...spec, tipologias: input.tipologias }));
  // «pré-instalação de ar condicionado?: Sim» no questionário do cliente: sem tubo de cobre, mesmo que a IA não o marque.
  if (spec.ac && /pr[ée]-?instala[çc][ãa]o[^\n]*?[?:]\s*sim\b/i.test(input.texto)) spec.ac.pre_instalacao = true;
  return buildPlan(spec, input);
}

const PICK = `Para cada linha do orçamento escolhe, entre os candidatos encontrados nas tabelas de preços, o produto que corresponde tecnicamente à especificação (potência, diâmetros, secção, volume, número de saídas, tipo, marca pedida). Se nenhum corresponder, usa null — é preferível uma linha sem preço a um produto errado.
Linhas em metros (cabos, tubos, condutas, calhas, isolamentos) ficam SEMPRE em metros, com a mesma quantidade, mesmo que o produto seja vendido em rolo: unidade "m". Só para outras linhas: se o produto é vendido em embalagem/caixa (ex.: "caixa 100 un."), converte a quantidade em embalagens inteiras e põe a unidade "un.".
Responde APENAS com JSON: {"escolhas": [{"id": "i1", "candidato": número ou null, "quantidade": n, "unidade": "m|un."}]}`;

// Gama pedida pelo cliente no questionário: entre os candidatos que cumprem a especificação, escolher pelo preço.
const GAMA = {
  preco: 'GAMA: o cliente quer o melhor preço. Entre os candidatos que cumprem a especificação, escolhe o de preço mais baixo (marcas fiáveis de gama de entrada).',
  media: 'GAMA: o cliente quer equilíbrio. Entre os candidatos que cumprem a especificação, escolhe um de preço intermédio, de boa marca, evitando o mais barato e o mais caro.',
  qualidade: 'GAMA: o cliente quer a máxima qualidade. Entre os candidatos que cumprem a especificação, escolhe o de gama mais alta (melhor marca, maior eficiência, mais silencioso), normalmente o mais caro.',
};
export async function runPick(input) {
  const r = await ask('És o orçamentista técnico sénior da ENAT (climatização). ' + PICK + (GAMA[input.gama] ? '\n' + GAMA[input.gama] : ''), `Marca pedida: ${input.marca || '(nenhuma)'}\nGama pedida pelo cliente: ${input.gama || '(sem preferência)'}\n\nLINHAS E CANDIDATOS:\n${JSON.stringify(input.itens)}\n\nResponde apenas com o objeto JSON.`, { effort: 'low', timeout: 25000 });
  const ids = new Set(input.itens.map((i) => i.id));
  return {
    escolhas: safeArr(r.escolhas, 200).filter((e) => e && ids.has(e.id)).map((e) => {
      const it = input.itens.find((i) => i.id === e.id), c = Number(e.candidato), q = Number(e.quantidade);
      // Regra ENAT: o que está em metros fica em metros (a quantidade da linha mantém-se).
      if (it.unidade === 'm') return { id: e.id, candidato: e.corresponde !== false && e.candidato !== null && Number.isInteger(c) && c >= 0 && c < (it.candidatos || []).length ? c : null, quantidade: null, unidade: 'm' };
      return { id: e.id, candidato: e.corresponde !== false && e.candidato !== null && Number.isInteger(c) && c >= 0 && c < (it.candidatos || []).length ? c : null, quantidade: Number.isFinite(q) && q > 0 ? Math.round(q * 1000) / 1000 : null, unidade: UNITS.includes(e.unidade) ? e.unidade : null };
    }),
  };
}

// ---------- Validação dos pedidos da app ----------
export function readPlanInput(b) {
  const texto = clip(b?.texto, 8000).trim();
  if (texto.length < 10) return null;
  return {
    texto, marca: clip(b.marca, 100), morada: clip(b.morada, 300), regras: clip(b.regras, 4000),
    tipologias: safeArr(b.tipologias, 10).filter((t) => TOPICS.includes(t)),
    maoObra: safeArr(b.maoObra, 80).filter((m) => m && m.id && m.nome).map((m) => ({ id: clip(m.id, 40), nome: clip(m.nome, 120), unidade: UNITS.includes(m.unidade) ? m.unidade : 'un.', preco: Number(m.preco) > 0 ? Number(m.preco) : 0 })),
  };
}
export function readPickInput(b) {
  const itens = safeArr(b?.itens, 200).filter((i) => i && i.id).map((i) => ({
    id: clip(i.id, 20), descricao: clip(i.descricao, 400), especificacao: clip(i.especificacao, 400), quantidade: Number(i.quantidade) || 1, unidade: clip(i.unidade, 10),
    candidatos: safeArr(i.candidatos, 8).map((c, n) => ({ n, nome: clip(c?.nome, 200), ref: clip(c?.ref, 40), marca: clip(c?.marca, 40), preco: Number(c?.preco) || 0 })),
  })).filter((i) => i.candidatos.length);
  return itens.length ? { marca: clip(b.marca, 100), gama: ['preco', 'media', 'qualidade'].includes(b.gama) ? b.gama : '', itens } : null;
}

// ---------- Nota da chamada com a lead ----------
// A app transcreve a chamada no Chrome; aqui a IA transforma a transcrição numa nota para a lead e no pedido para o orçamento.
export const CALL_SOLUTIONS = ['Ar condicionado', 'Bomba de calor AQS', 'Bomba de calor climatização', 'Painéis fotovoltaicos', 'Painéis solares térmicos', 'Piso radiante', 'VMC', 'Carregador automóvel'];
export const CALL_HOUSES = ['Moradia', 'Apartamento', 'Moradia antiga', 'Moradia geminada'];
const CALL_FIELDS = ['rooms', 'area', 'heating', 'timing', 'bill', 'brand', 'address', 'email'];
const CHAMADA = `Recebes a transcrição automática de uma chamada telefónica entre a ENAT (empresa de Ponte de Lima que instala ar condicionado, bombas de calor, fotovoltaico, solar térmico, piso radiante, VMC e carregadores) e um cliente.
A transcrição tem erros de reconhecimento e frases cortadas. Pode vir com as falas identificadas («ENAT:» é a empresa, «Cliente:» é o cliente) ou misturadas sem indicar quem fala; nesse caso interpreta pelo contexto. O que conta para o orçamento é o que o cliente pede e confirma.
Devolve APENAS JSON:
{"resumo": "3 a 8 frases curtas: o que o cliente quer, a situação da casa, o que ficou decidido e as dúvidas dele",
"pedido": "texto para preparar o orçamento: soluções, divisões, áreas, equipamentos atuais, medidas, distâncias, marcas e preferências (preço/qualidade). Só o que foi dito",
"proximos": "próximos passos combinados (visita e quando, enviar orçamento, voltar a ligar e quando) ou ''",
"campos": {"solutions": [só destas opções: ${CALL_SOLUTIONS.join(' | ')}], "house": uma de ${CALL_HOUSES.join(' | ')} ou "",
 "rooms": "divisões a climatizar", "area": "áreas", "heating": "como aquece hoje a água", "timing": "quando quer instalar", "bill": "fatura de eletricidade", "brand": "marca pedida", "address": "morada ou localidade", "email": "email do cliente"}}
Nunca inventes: o que não foi dito fica "" (ou lista vazia). Valores e números exatamente como foram ditos. Português de Portugal.`;
export function readCallInput(b) {
  const texto = clip(b?.texto, 30000).trim();
  if (texto.length < 20) return null;
  const l = b.lead && typeof b.lead === 'object' ? b.lead : {};
  return { texto, lead: { nome: clip(l.nome, 200), solucoes: safeArr(l.solucoes, 20).map((s) => clip(s, 100)), notas: clip(l.notas, 2000) } };
}
export function cleanCallNote(r) {
  const c = r?.campos && typeof r.campos === 'object' ? r.campos : {};
  const campos = Object.fromEntries(CALL_FIELDS.map((k) => [k, clip(typeof c[k] === 'string' ? c[k] : '', k === 'email' ? 320 : 1000).trim()]));
  if (campos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campos.email)) campos.email = '';
  campos.solutions = [...new Set(safeArr(c.solutions, 20).filter((s) => CALL_SOLUTIONS.includes(s)))];
  campos.house = CALL_HOUSES.includes(c.house) ? c.house : '';
  return { resumo: clip(r?.resumo, 2500).trim(), pedido: clip(r?.pedido, 3000).trim(), proximos: clip(r?.proximos, 600).trim(), campos };
}
export async function runCallNote(input) {
  const ctx = `Cliente: ${input.lead.nome || '(sem nome)'}\nSoluções já marcadas na lead: ${input.lead.solucoes.join(', ') || '(nenhuma)'}\n${input.lead.notas ? 'Notas que já existiam: ' + input.lead.notas + '\n' : ''}`;
  const r = cleanCallNote(await ask(CHAMADA, `${ctx}\nTRANSCRIÇÃO DA CHAMADA:\n${input.texto}\n\nResponde apenas com o objeto JSON.`, { timeout: 25000 }));
  if (!r.resumo) throw new Error('Resposta sem resumo');
  return r;
}

const errMsg = (e) => {
  const status = Number(e?.status);
  console.error('orcamento-ia', status || '', e?.message || e);
  return status === 429 ? 'A IA está ocupada. Aguarde um minuto e tente novamente.' : e?.name === 'APIConnectionTimeoutError' ? 'A IA demorou a responder. Tente novamente.' : 'Não foi possível ler o pedido. Reformule ou tente novamente.';
};

export async function handleQuoteAi(req, path) {
  if (req.method !== 'POST') return json(404, { error: 'Não encontrado.' });
  let b; try { b = await req.json(); } catch { return json(400, { error: 'Dados inválidos.' }); }
  if (path === 'orcamento-ia/rapido') {
    const input = readPlanInput(b);
    if (!input) return json(400, { error: 'Descreva a obra com um pouco mais de detalhe.' });
    try { return json(200, await runFast(input)); } catch (e) { return json(502, { error: e?.message === 'Sem linhas' ? 'Não percebi que solução quer. Indique a tipologia (ex.: ar condicionado, bomba de calor AQS) e as divisões.' : errMsg(e) }); }
  }
  if (path === 'orcamento-ia/escolher') {
    const input = readPickInput(b);
    if (!input) return json(400, { error: 'Sem produtos para escolher.' });
    try { return json(200, await runPick(input)); } catch (e) { return json(502, { error: errMsg(e) }); }
  }
  if (path === 'orcamento-ia/chamada') {
    const input = readCallInput(b);
    if (!input) return json(400, { error: 'A transcrição está vazia. Verifique se o microfone estava ligado, ou escreva o resumo à mão.' });
    try { return json(200, await runCallNote(input)); } catch (e) { errMsg(e); return json(502, { error: 'A IA não conseguiu fazer a nota. A transcrição ficou guardada; tente outra vez daqui a pouco.' }); }
  }
  return json(404, { error: 'Não encontrado.' });
}
