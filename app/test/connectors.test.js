import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { browsePlex, resolvePlexStream } from '../connectors/plex.js';
import {
  parseFtpList,
  parsePasvResponse,
  sanitizeFtpPath,
  browseFtp,
  openFtpStream,
} from '../connectors/ftp.js';

// --- Plex connector tests ---

test('browsePlex lists library sections when no parentId is provided', async () => {
  const calls = [];
  const fakeFetch = async (url, opts) => {
    calls.push({ url, opts });
    return {
      ok: true,
      json: async () => ({
        MediaContainer: {
          Directory: [
            { key: '1', title: 'Movies', type: 'movie' },
            { key: '2', title: 'TV Shows', type: 'show' },
          ],
        },
      }),
    };
  };

  const source = { baseUrl: 'http://192.168.1.20:32400/', token: 'plex-tok-123' };
  const res = await browsePlex(source, { fetchImpl: fakeFetch });

  assert.equal(res.ok, true);
  assert.deepEqual(res.items, [
    { id: 'sec:1', name: 'Movies', type: 'folder', durationSec: null, partKey: null },
    { id: 'sec:2', name: 'TV Shows', type: 'folder', durationSec: null, partKey: null },
  ]);
  assert.equal(calls[0].url, 'http://192.168.1.20:32400/library/sections');
  assert.equal(calls[0].opts.headers['X-Plex-Token'], 'plex-tok-123');
  assert.equal(calls[0].opts.headers.Accept, 'application/json');
  assert.equal(calls[0].opts.redirect, 'error');
  assert.ok(calls[0].opts.signal instanceof AbortSignal);
});

test('browsePlex lists items in section for sec:<id> and children for ratingKey', async () => {
  const urls = [];
  const fakeFetch = async (url) => {
    urls.push(url);
    if (url.endsWith('/library/sections/1/all')) {
      return {
        ok: true,
        json: async () => ({
          MediaContainer: {
            Metadata: [
              {
                ratingKey: '101',
                title: 'Big Buck Bunny',
                type: 'movie',
                duration: 596000,
                Media: [{ Part: [{ key: '/library/parts/101/1700000/bbb.mp4' }] }],
              },
              {
                ratingKey: '202',
                title: 'Anime Series',
                type: 'show',
              },
            ],
          },
        }),
      };
    }
    return {
      ok: true,
      json: async () => ({
        MediaContainer: {
          Metadata: [
            {
              ratingKey: '203',
              title: 'Episode 1',
              type: 'episode',
              duration: 1440500,
              Media: [{ Part: [{ key: '/library/parts/203/1700001/ep1.mkv' }] }],
            },
          ],
        },
      }),
    };
  };

  const source = { baseUrl: 'http://127.0.0.1:32400', token: 'tok' };

  const secRes = await browsePlex(source, { parentId: 'sec:1', fetchImpl: fakeFetch });
  assert.equal(secRes.ok, true);
  assert.deepEqual(secRes.items, [
    {
      id: '101',
      name: 'Big Buck Bunny',
      type: 'video',
      durationSec: 596,
      partKey: '/library/parts/101/1700000/bbb.mp4',
    },
    {
      id: '202',
      name: 'Anime Series',
      type: 'folder',
      durationSec: null,
      partKey: null,
    },
  ]);

  const childRes = await browsePlex(source, { parentId: '202', fetchImpl: fakeFetch });
  assert.equal(childRes.ok, true);
  assert.deepEqual(childRes.items, [
    {
      id: '203',
      name: 'Episode 1',
      type: 'video',
      durationSec: 1441,
      partKey: '/library/parts/203/1700001/ep1.mkv',
    },
  ]);

  assert.deepEqual(urls, [
    'http://127.0.0.1:32400/library/sections/1/all',
    'http://127.0.0.1:32400/library/metadata/202/children',
  ]);
});

test('browsePlex rejects invalid parentId, SSRF baseUrl, and handles upstream failure', async () => {
  const source = { baseUrl: 'http://127.0.0.1:32400', token: 'tok' };

  const badParent = await browsePlex(source, { parentId: '../admin' });
  assert.equal(badParent.ok, false);
  assert.equal(badParent.status, 400);

  const badSec = await browsePlex(source, { parentId: 'sec:1/../../users' });
  assert.equal(badSec.ok, false);
  assert.equal(badSec.status, 400);

  const ssrf = await browsePlex({ baseUrl: 'http://169.254.169.254', token: 'tok' });
  assert.equal(ssrf.ok, false);
  assert.equal(ssrf.status, 400);

  const internalSsrf = await browsePlex({ baseUrl: 'http://headscale:8080', token: 'tok' });
  assert.equal(internalSsrf.ok, false);
  assert.equal(internalSsrf.status, 400);

  const failHttp = await browsePlex(source, {
    fetchImpl: async () => ({ ok: false, status: 401 }),
  });
  assert.equal(failHttp.ok, false);
  assert.equal(failHttp.status, 502);

  const failNet = await browsePlex(source, {
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(failNet.ok, false);
  assert.equal(failNet.status, 502);
});

test('resolvePlexStream validates /library/parts/ prefix and blocks traversal/injection', () => {
  const source = { baseUrl: 'http://192.168.1.20:32400/', token: 'plex-secret' };

  const valid = resolvePlexStream(source, '/library/parts/55/1700000/Movie%20Name.mp4');
  assert.equal(valid.ok, true);
  assert.equal(valid.url, 'http://192.168.1.20:32400/library/parts/55/1700000/Movie%20Name.mp4');
  assert.deepEqual(valid.headers, { 'X-Plex-Token': 'plex-secret' });

  const badCases = [
    '/library/metadata/55',
    '/library/parts/',
    '/library/parts/../../etc/passwd',
    '/library/parts/%2e%2e/secret.mp4',
    '/library/parts/55\\file.mp4',
    '/library/parts/55/file.mp4?X-Plex-Token=stolen',
    '/library/parts/55/file.mp4#fragment',
    '/library/parts/55/file.mp4\r\nInjected: 1',
    null,
    '',
  ];

  for (const key of badCases) {
    const res = resolvePlexStream(source, key);
    assert.equal(res.ok, false, `Expected rejection for ${String(key)}`);
    assert.equal(res.status, 400);
  }

  const ssrf = resolvePlexStream(
    { baseUrl: 'http://metadata.google.internal', token: 'x' },
    '/library/parts/1/1/a.mp4',
  );
  assert.equal(ssrf.ok, false);
  assert.equal(ssrf.status, 400);
});

// --- FTP connector unit tests ---

test('sanitizeFtpPath normalizes clean paths and blocks CRLF injection, null bytes, and traversal', () => {
  assert.equal(sanitizeFtpPath(''), '/');
  assert.equal(sanitizeFtpPath('/'), '/');
  assert.equal(sanitizeFtpPath('movies/action/'), '/movies/action');
  assert.equal(sanitizeFtpPath('///movies//action//clip.mp4'), '/movies/action/clip.mp4');
  assert.equal(sanitizeFtpPath('/v1..2/clip.mp4'), '/v1..2/clip.mp4');

  const rejected = [
    '/movies\r\nDELE file.mp4',
    '/movies\nQUIT',
    '/movies\rLIST',
    '/movies/file.mp4\0.txt',
    '..',
    '../etc/passwd',
    '/movies/../etc/passwd',
    '/movies/..',
    '..\\secret.mp4',
    '/.',
    '/movies/./a.mp4',
    null,
    undefined,
    42,
  ];

  for (const p of rejected) {
    assert.equal(sanitizeFtpPath(p), null, `Expected null for ${String(p)}`);
  }
});

test('parsePasvResponse parses valid 227 responses and rejects invalid or blocked ones', () => {
  assert.deepEqual(
    parsePasvResponse('227 Entering Passive Mode (192,168,1,50,200,10)'),
    { host: '192.168.1.50', port: 51210 },
  );
  assert.deepEqual(
    parsePasvResponse('227 Entering Passive Mode (127,0,0,1,19,136).'),
    { host: '127.0.0.1', port: 5000 },
  );

  assert.equal(parsePasvResponse('200 OK (127,0,0,1,19,136)'), null);
  assert.equal(parsePasvResponse('227 Entering Passive Mode (999,0,0,1,19,136)'), null);
  assert.equal(parsePasvResponse('227 Entering Passive Mode (127,0,0,1,0,0)'), null);
  assert.equal(parsePasvResponse('227 Entering Passive Mode (127,0,0,1,256,0)'), null);
  assert.equal(parsePasvResponse('227 Entering Passive Mode (169,254,169,254,0,80)'), null);
  assert.equal(parsePasvResponse('garbage'), null);
  assert.equal(parsePasvResponse(null), null);
});

test('parseFtpList parses Unix LIST and MLSD entries, filtering media and blocking . and ..', () => {
  const unixList = [
    'total 48',
    'drwxr-xr-x 2 ftp ftp 4096 Dec 17 02:00 .',
    'drwxr-xr-x 2 ftp ftp 4096 Dec 17 02:00 ..',
    'drwxr-xr-x 2 ftp ftp 4096 Dec 17 02:00 Anime',
    '-rw-r--r-- 1 ftp ftp 10485760 Dec 17 02:00 Big Buck Bunny.mp4',
    '-rw-r--r-- 1 ftp ftp 512 Dec 17 02:00 readme.txt',
    '-rw-r--r-- 1 ftp ftp 2048000 Jan  5  2024 theme.mp3',
  ].join('\r\n');

  assert.deepEqual(parseFtpList(unixList, '/Media'), [
    { id: '/Media/Anime', name: 'Anime', type: 'folder' },
    { id: '/Media/Big Buck Bunny.mp4', name: 'Big Buck Bunny.mp4', type: 'video' },
    { id: '/Media/theme.mp3', name: 'theme.mp3', type: 'video' },
  ]);

  const mlsdList = [
    'type=cdir;modify=20241217020000; .',
    'type=pdir;modify=20241217020000; ..',
    'Type=DIR;Modify=20241217020000; Series',
    'type=file;size=9999; episodio01.mkv',
    'type=file;size=100; notes.nfo',
    'type=file;size=1200; stream.m3u8',
  ].join('\r\n');

  assert.deepEqual(parseFtpList(mlsdList, '/'), [
    { id: '/Series', name: 'Series', type: 'folder' },
    { id: '/episodio01.mkv', name: 'episodio01.mkv', type: 'video' },
    { id: '/stream.m3u8', name: 'stream.m3u8', type: 'video' },
  ]);
});

// --- Mock passive FTP server integration tests ---

function startMockFtpServer({ listOutput, fileContent = Buffer.from('0123456789abcdef'), rejectAuth = false }) {
  const dataServers = [];
  const ctrlServer = net.createServer((ctrl) => {
    ctrl.write('220 Mock FTP Ready\r\n');
    let buf = '';
    let restOffset = 0;
    let pendingDataConn = null;
    let pendingDataServer = null;

    const cleanupData = () => {
      if (pendingDataConn) {
        pendingDataConn.destroy();
        pendingDataConn = null;
      }
      if (pendingDataServer) {
        pendingDataServer.close();
        pendingDataServer = null;
      }
    };

    ctrl.on('close', cleanupData);

    ctrl.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      while (buf.includes('\n')) {
        const idx = buf.indexOf('\n');
        const line = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        const [cmd, ...rest] = line.split(' ');
        const arg = rest.join(' ');
        const upper = cmd.toUpperCase();

        if (upper === 'USER') {
          ctrl.write('331 Password required\r\n');
        } else if (upper === 'PASS') {
          ctrl.write(rejectAuth ? '530 Login incorrect\r\n' : '230 Logged in\r\n');
        } else if (upper === 'TYPE') {
          ctrl.write('200 Type set\r\n');
        } else if (upper === 'REST') {
          restOffset = Number.parseInt(arg, 10) || 0;
          ctrl.write(`350 Restarting at ${restOffset}\r\n`);
        } else if (upper === 'PASV') {
          cleanupData();
          const ds = net.createServer((conn) => {
            pendingDataConn = conn;
          });
          pendingDataServer = ds;
          dataServers.push(ds);
          ds.listen(0, '127.0.0.1', () => {
            const { port } = ds.address();
            const p1 = Math.floor(port / 256);
            const p2 = port % 256;
            ctrl.write(`227 Entering Passive Mode (127,0,0,1,${p1},${p2})\r\n`);
          });
        } else if (upper === 'LIST') {
          ctrl.write('150 Opening ASCII mode data connection\r\n');
          const sendList = () => {
            pendingDataConn.end(listOutput, () => {
              ctrl.write('226 Transfer complete\r\n');
              cleanupData();
            });
          };
          if (pendingDataConn) sendList();
          else pendingDataServer.once('connection', (conn) => { pendingDataConn = conn; sendList(); });
        } else if (upper === 'RETR') {
          ctrl.write('150 Opening BINARY mode data connection\r\n');
          const payload = fileContent.subarray(restOffset);
          const sendFile = () => {
            pendingDataConn.end(payload, () => {
              ctrl.write('226 Transfer complete\r\n');
              cleanupData();
            });
          };
          if (pendingDataConn) sendFile();
          else pendingDataServer.once('connection', (conn) => { pendingDataConn = conn; sendFile(); });
        } else if (upper === 'QUIT') {
          ctrl.write('221 Goodbye\r\n');
          ctrl.end();
        } else {
          ctrl.write('502 Command not implemented\r\n');
        }
      }
    });
  });

  return new Promise((resolve) => {
    ctrlServer.listen(0, '127.0.0.1', () => {
      const { port } = ctrlServer.address();
      resolve({
        port,
        close: () =>
          new Promise((done) => {
            for (const ds of dataServers) ds.close();
            ctrlServer.close(() => done());
          }),
      });
    });
  });
}

test('browseFtp connects via passive FTP, logs in, and parses LIST response', async () => {
  const srv = await startMockFtpServer({
    listOutput: [
      'drwxr-xr-x 2 ftp ftp 4096 Dec 17 02:00 .',
      'drwxr-xr-x 2 ftp ftp 4096 Dec 17 02:00 Trailers',
      '-rw-r--r-- 1 ftp ftp 1024 Dec 17 02:00 movie.mp4',
      '-rw-r--r-- 1 ftp ftp 256 Dec 17 02:00 info.txt',
    ].join('\r\n'),
  });

  try {
    const res = await browseFtp(
      { host: '127.0.0.1', port: srv.port, username: 'wally', password: 'pw' },
      { path: '/Movies' },
    );
    assert.equal(res.ok, true);
    assert.deepEqual(res.items, [
      { id: '/Movies/Trailers', name: 'Trailers', type: 'folder' },
      { id: '/Movies/movie.mp4', name: 'movie.mp4', type: 'video' },
    ]);

    const badPath = await browseFtp(
      { host: '127.0.0.1', port: srv.port, username: 'wally', password: 'pw' },
      { path: '/Movies/../../etc' },
    );
    assert.equal(badPath.ok, false);
    assert.equal(badPath.status, 400);
  } finally {
    await srv.close();
  }
});

test('browseFtp returns 502 on authentication failure', async () => {
  const srv = await startMockFtpServer({ listOutput: '', rejectAuth: true });
  try {
    const res = await browseFtp({
      host: '127.0.0.1',
      port: srv.port,
      username: 'wally',
      password: 'wrong',
    });
    assert.equal(res.ok, false);
    assert.equal(res.status, 502);
  } finally {
    await srv.close();
  }
});

test('openFtpStream supports TYPE I, PASV, REST offset, RETR, and clean close', async () => {
  const srv = await startMockFtpServer({
    listOutput: '',
    fileContent: Buffer.from('0123456789abcdef'),
  });

  try {
    const res = await openFtpStream(
      { host: '127.0.0.1', port: srv.port, username: 'wally', password: 'pw' },
      '/Movies/clip.mp4',
      { startOffset: 6 },
    );
    assert.equal(res.ok, true);
    assert.equal(typeof res.close, 'function');

    const chunks = [];
    for await (const chunk of res.stream) {
      chunks.push(chunk);
    }
    res.close();
    assert.equal(Buffer.concat(chunks).toString('utf8'), '6789abcdef');

    const badFile = await openFtpStream(
      { host: '127.0.0.1', port: srv.port, username: 'wally', password: 'pw' },
      '/Movies/clip.mp4\r\nQUIT',
    );
    assert.equal(badFile.ok, false);
    assert.equal(badFile.status, 400);
  } finally {
    await srv.close();
  }
});
