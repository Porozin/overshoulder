import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeadscaleManager } from '../headscale.js';

test('fluxo completo de solicitação -> aprovação -> poll gera preauthkey Headscale para PC e Celular', async () => {
  let lastRequest = null;
  const fakeFetch = async (url, opts) => {
    lastRequest = { url, opts };
    if (url.includes('/api/v1/user')) {
      return { ok: true, json: async () => ({ users: [{ id: '1', name: 'watchparty' }] }) };
    }
    return {
      ok: true,
      json: async () => ({
        preAuthKey: { key: 'hskey-abc123', expiration: '2026-12-18T05:00:00Z' },
      }),
    };
  };

  const hs = createHeadscaleManager({
    apiUrl: 'http://127.0.0.1:8080',
    apiKey: 'hs-admin-secret',
    publicUrl: 'https://mesh.meuservidor.com',
    fetchImpl: fakeFetch,
    now: () => 1_700_000_000_000,
  });

  assert.equal(hs.isConfigured(), true);

  // 1. Amigo fora da rede solicita acesso
  const submitted = hs.submitAccessRequest({ name: 'Lucas', device: 'android', note: 'Quero assistir' });
  assert.equal(submitted.ok, true);
  assert.equal(submitted.request.status, 'pending');

  // 2. Poll antes da aprovação retorna pending (e rejeita secret inválido)
  const wrongSecret = hs.pollAccessRequest(submitted.request.id, 'errado');
  assert.equal(wrongSecret.ok, false);
  const before = hs.pollAccessRequest(submitted.request.id, submitted.secret);
  assert.equal(before.ok, true);
  assert.equal(before.status, 'pending');

  // 3. Anfitrião aceita a solicitação
  const approved = await hs.approveAccessRequest(submitted.request.id, { ttlHours: 12 });
  assert.equal(approved.ok, true);
  assert.equal(approved.invite.key, 'hskey-abc123');
  assert.ok(approved.invite.commands.linux.includes('--login-server https://mesh.meuservidor.com'));
  assert.ok(approved.invite.commands.linux.includes('--authkey hskey-abc123'));
  assert.equal(lastRequest.opts.headers.Authorization, 'Bearer hs-admin-secret');

  // 4. Amigo recebe a chave e instruções para Android/iOS/Windows/Linux
  const after = hs.pollAccessRequest(submitted.request.id, submitted.secret);
  assert.equal(after.ok, true);
  assert.equal(after.status, 'approved');
  assert.equal(after.invite.key, 'hskey-abc123');
  assert.ok(after.invite.commands.android.includes('https://mesh.meuservidor.com'));

  // Rejeitar após aprovado deve ser recusado
  const cantReject = hs.rejectAccessRequest(submitted.request.id);
  assert.equal(cantReject.ok, false);
});

test('rejeitar solicitação bloqueia geração de chave e retorna rejected no poll', () => {
  const hs = createHeadscaleManager({
    apiUrl: 'http://127.0.0.1:8080',
    apiKey: 'hs-admin-secret',
    publicUrl: 'https://mesh.meuservidor.com',
  });

  const submitted = hs.submitAccessRequest({ name: 'Desconhecido', device: 'windows' });
  const rejected = hs.rejectAccessRequest(submitted.request.id);
  assert.equal(rejected.ok, true);

  const poll = hs.pollAccessRequest(submitted.request.id, submitted.secret);
  assert.equal(poll.ok, true);
  assert.equal(poll.status, 'rejected');
  assert.equal(poll.invite, undefined);
});
