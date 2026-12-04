import { getStore } from '@netlify/blobs';
import { atualizar } from '../lib/extratos.mjs';

// «Extratos correntes»: lê os emails novos dos fornecedores de 30 em 30 minutos (das 7h às 21h, hora UTC).
export default async () => {
  const store = getStore({ name: 'enat', consistency: 'strong' });
  try { const r = await atualizar(store, { orcamento: 24000 }); if (r.novos || r.lidos || r.erro) console.log('extratos', r); }
  catch (e) { console.error('extratos falhou', e?.message || e); }
};

export const config = { schedule: '*/30 7-21 * * *' };
