import test from 'node:test';
import assert from 'node:assert/strict';
import { limparTexto, handleLeadEmails } from '../netlify/lib/lead-emails.mjs';

test('lead emails: the quoted previous message is cut and bad addresses are refused', async () => {
  assert.equal(limparTexto('Obrigada!\nVou ver.\n\nEm 24/11/2026, Enat escreveu:\n> Segue a proposta'), 'Obrigada!\nVou ver.');
  assert.equal(limparTexto('Olá\n> citado\nAdeus'), 'Olá\nAdeus');
  assert.equal((await handleLeadEmails(new Request('https://x/api/email/conversa?email=nao-e-email'))).status, 400);
  const pass = process.env.SMTP_PASSWORD; delete process.env.SMTP_PASSWORD;
  assert.deepEqual(await (await handleLeadEmails(new Request('https://x/api/email/conversa?email=ana@exemplo.pt'))).json(), { configurado: false, emails: [] });
  if (pass) process.env.SMTP_PASSWORD = pass;
});

test('email replies: auto-replies are ignored', async () => {
  const { respostaAutomatica } = await import('../netlify/lib/lead-emails.mjs');
  assert.equal(respostaAutomatica('Resposta automática: Ausente até dia 5', new Map()), true);
  assert.equal(respostaAutomatica('RE: O seu orçamento', new Map([['auto-submitted', 'auto-replied']])), true);
  assert.equal(respostaAutomatica('RE: O seu orçamento', new Map([['auto-submitted', 'no']])), false);
  assert.equal(respostaAutomatica('RE: Ainda está interessado?', new Map()), false);
});
