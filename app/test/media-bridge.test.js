import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaBridge, parseWebDavPropfind } from '../media-bridge.js';

test('registerSource nunca expõe token ou senha na resposta pública', () => {
  const bridge = createMediaBridge();
  const created = bridge.registerSource({
    ownerId: 'u-1',
    kind: 'jellyfin',
    label: 'Meu Jellyfin',
    baseUrl: 'http://192.168.1.10:8096',
    token: 'segredo-super-privado',
  });
  assert.equal(created.ok, true);
  assert.equal(created.source.label, 'Meu Jellyfin');
  assert.equal(created.source.kind, 'jellyfin');
  assert.equal('token' in created.source, false);
  assert.equal('password' in created.source, false);
});

test('Jellyfin browse e resolveStreamRequest montam cabeçalho autenticado sem vazar chave', async () => {
  let calledUrl = '';
  let calledHeaders = null;
  const fakeFetch = async (url, opts) => {
    calledUrl = url;
    calledHeaders = opts.headers;
    return {
      ok: true,
      json: async () => ({
        Items: [
          { Id: 'abc123', Name: 'Interestelar', Type: 'Movie', RunTimeTicks: 101400000000 },
          { Id: 'dir1', Name: 'Séries', Type: 'CollectionFolder' },
        ],
      }),
    };
  };

  const bridge = createMediaBridge({ fetchImpl: fakeFetch });
  const { source } = bridge.registerSource({
    ownerId: 'u-1',
    kind: 'jellyfin',
    label: 'Casa',
    baseUrl: 'http://127.0.0.1:8096/',
    token: 'jf-key-999',
  });

  const listed = await bridge.browse(source.id, 'u-1');
  assert.equal(listed.ok, true);
  assert.equal(listed.items.length, 2);
  assert.equal(listed.items[0].type, 'video');
  assert.equal(listed.items[1].type, 'folder');
  assert.equal(calledHeaders['X-Emby-Token'], 'jf-key-999');
  assert.ok(calledUrl.startsWith('http://127.0.0.1:8096/Items'));

  const stream = bridge.resolveStreamRequest(source.id, 'abc123');
  assert.equal(stream.ok, true);
  assert.equal(stream.url, 'http://127.0.0.1:8096/Videos/abc123/stream?static=true');
  assert.equal(stream.headers['X-Emby-Token'], 'jf-key-999');
});

test('parseWebDavPropfind extrai pastas e vídeos do Nextcloud e resolveStreamRequest bloqueia path traversal', () => {
  const xml = `<?xml version="1.0"?>
  <d:multistatus xmlns:d="DAV:">
    <d:response>
      <d:href>/remote.php/dav/files/wally/Filmes/</d:href>
      <d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat>
    </d:response>
    <d:response>
      <d:href>/remote.php/dav/files/wally/Filmes/Anime/</d:href>
      <d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat>
    </d:response>
    <d:response>
      <d:href>/remote.php/dav/files/wally/Filmes/episodio01.mp4</d:href>
      <d:propstat><d:prop><d:resourcetype/></d:prop></d:propstat>
    </d:response>
    <d:response>
      <d:href>/remote.php/dav/files/wally/Filmes/notas.txt</d:href>
      <d:propstat><d:prop><d:resourcetype/></d:prop></d:propstat>
    </d:response>
  </d:multistatus>`;

  const items = parseWebDavPropfind(xml, '/remote.php/dav/files/wally/Filmes/', '/remote.php/dav/files/wally');
  assert.equal(items.length, 2);
  assert.equal(items[0].name, 'Anime');
  assert.equal(items[0].id, 'Filmes/Anime');
  assert.equal(items[0].type, 'folder');
  assert.equal(items[1].name, 'episodio01.mp4');
  assert.equal(items[1].id, 'Filmes/episodio01.mp4');
  assert.equal(items[1].type, 'video');

  const bridge = createMediaBridge();
  const { source } = bridge.registerSource({
    ownerId: 'u-1',
    kind: 'webdav',
    label: 'Nextcloud',
    baseUrl: 'https://cloud.example.com/remote.php/dav/files/wally',
    username: 'wally',
    password: 'app-password',
  });

  const traversal = bridge.resolveStreamRequest(source.id, '../segredo.mp4');
  assert.equal(traversal.ok, false);

  const encodedTraversal = bridge.resolveStreamRequest(source.id, '%2e%2e/segredo.mp4');
  assert.equal(encodedTraversal.ok, false);

  const malformedPct = bridge.resolveStreamRequest(source.id, 'Filmes/50%ZZ.mp4');
  assert.equal(malformedPct.ok, false);

  const ssrfMeta = bridge.registerSource({
    ownerId: 'u-1',
    kind: 'webdav',
    label: 'SSRF',
    baseUrl: 'http://169.254.169.254/latest/meta-data',
  });
  assert.equal(ssrfMeta.ok, false);

  const ssrfInternal = bridge.registerSource({
    ownerId: 'u-1',
    kind: 'jellyfin',
    label: 'Headscale',
    baseUrl: 'http://headscale:8080',
  });
  assert.equal(ssrfInternal.ok, false);

  const valid = bridge.resolveStreamRequest(source.id, 'Filmes/episodio01.mp4');
  assert.equal(valid.ok, true);
  assert.equal(valid.url, 'https://cloud.example.com/remote.php/dav/files/wally/Filmes/episodio01.mp4');
  assert.ok(valid.headers.Authorization.startsWith('Basic '));
});
