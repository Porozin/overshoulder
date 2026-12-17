import net from 'node:net';

const PLAYABLE_EXT_RE = /\.(mp4|webm|mkv|m4v|ogv|ogg|m3u8|mp3|wav)$/i;
const BLOCKED_HOSTS = new Set(['headscale', 'livekit', 'metadata.google.internal']);

const isBlockedHost = (hostname) => {
  const h = hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  return false;
};

/**
 * Sanitize and normalize an FTP path, blocking CRLF injection, null bytes, and traversal.
 */
export const sanitizeFtpPath = (rawPath) => {
  if (typeof rawPath !== 'string') return null;
  if (/[\x00-\x1f\x7f]/.test(rawPath)) return null;
  const normalized = rawPath.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  for (const seg of segments) {
    if (seg === '.' || seg === '..') return null;
  }
  return `/${segments.join('/')}`;
};

/**
 * Parse an FTP 227 PASV response into { host, port } or null if malformed/unsafe.
 */
export const parsePasvResponse = (line) => {
  if (typeof line !== 'string') return null;
  const match = line.match(
    /^227[\s-].*\((\d{1,3}),(\d{1,3}),(\d{1,3}),(\d{1,3}),(\d{1,3}),(\d{1,3})\)/,
  );
  if (!match) return null;
  const nums = match.slice(1, 7).map((v) => Number.parseInt(v, 10));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  const [h1, h2, h3, h4, p1, p2] = nums;
  const port = p1 * 256 + p2;
  if (port < 1 || port > 65535) return null;
  const host = `${h1}.${h2}.${h3}.${h4}`;
  if (isBlockedHost(host)) return null;
  return { host, port };
};

const isSafeEntryName = (name) =>
  Boolean(name) && name !== '.' && name !== '..' && !/[/\\\r\n\0]/.test(name);

const buildEntryId = (cleanDir, name) =>
  cleanDir === '/' ? `/${name}` : `${cleanDir}/${name}`;

/**
 * Parse Unix LIST or RFC 3659 MLSD output into filtered folder/video entries.
 */
export const parseFtpList = (rawList, currentDir = '/') => {
  if (typeof rawList !== 'string') return [];
  const cleanDir = sanitizeFtpPath(currentDir) ?? '/';
  const items = [];

  for (const rawLine of rawList.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line || /^total\s+\d+$/i.test(line)) continue;

    const mlsdMatch = line.match(
      /^([A-Za-z0-9_-]+=[^;\s]*(?:;[A-Za-z0-9_-]+=[^;\s]*)*);?\s+(.+)$/,
    );
    if (mlsdMatch) {
      const facts = new Map();
      for (const pair of mlsdMatch[1].split(';')) {
        if (!pair) continue;
        const eq = pair.indexOf('=');
        if (eq > 0) {
          facts.set(pair.slice(0, eq).toLowerCase(), pair.slice(eq + 1).toLowerCase());
        }
      }
      const factType = facts.get('type');
      if (factType !== 'dir' && factType !== 'file') continue;
      const name = mlsdMatch[2];
      if (!isSafeEntryName(name)) continue;
      const isDir = factType === 'dir';
      if (!isDir && !PLAYABLE_EXT_RE.test(name)) continue;
      items.push({ id: buildEntryId(cleanDir, name), name, type: isDir ? 'folder' : 'video' });
      continue;
    }

    const unixMatch = line.match(
      /^([dl-])([rwxstST-]{9})[+@.]?\s+\d+\s+\S+\s+\S+\s+\d+\s+(?:[A-Za-z]{3}\s+\d{1,2}\s+(?:\d{1,2}:\d{2}|\d{4})|\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s+(.+)$/,
    );
    if (!unixMatch) continue;
    const kindChar = unixMatch[1];
    let name = unixMatch[3];
    if (kindChar === 'l') {
      name = name.split(' -> ')[0];
    }
    if (!isSafeEntryName(name)) continue;
    const isDir = kindChar === 'd';
    if (!isDir && !PLAYABLE_EXT_RE.test(name)) continue;
    items.push({ id: buildEntryId(cleanDir, name), name, type: isDir ? 'folder' : 'video' });
  }

  return items;
};

const validateSource = (source) => {
  const host = typeof source?.host === 'string' ? source.host.trim() : '';
  if (!host || /[\s\r\n\0]/.test(host) || isBlockedHost(host)) return null;
  const port = source?.port === undefined ? 21 : Number(source.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const username =
    source?.username === undefined || source?.username === ''
      ? 'anonymous'
      : String(source.username);
  const password = source?.password === undefined ? '' : String(source.password);
  if (/[\r\n\0]/.test(username) || /[\r\n\0]/.test(password)) return null;
  return { host, port, username, password };
};

const createFtpSession = (host, port, timeoutMs) => {
  const socket = net.createConnection({ host, port });
  let buffer = '';
  let multiCode = null;
  let multiLines = [];
  const replyQueue = [];
  const waiters = [];
  let fatalError = null;
  let deadlineTimer = null;

  const failAll = (err) => {
    if (fatalError) return;
    fatalError = err;
    while (waiters.length > 0) {
      const w = waiters.shift();
      w.reject(err);
    }
  };

  const onTimeout = [];

  if (timeoutMs > 0) {
    deadlineTimer = setTimeout(() => {
      const err = new Error('FTP operation timed out');
      socket.destroy(err);
      for (const cb of onTimeout) cb(err);
      failAll(err);
    }, timeoutMs);
  }

  socket.on('error', (err) => failAll(err));
  socket.on('close', () => failAll(new Error('FTP control connection closed')));

  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    while (buffer.includes('\n')) {
      const idx = buffer.indexOf('\n');
      const line = buffer.slice(0, idx).replace(/\r$/, '');
      buffer = buffer.slice(idx + 1);
      if (!line) continue;

      if (multiCode !== null) {
        multiLines.push(line);
        if (line.startsWith(`${multiCode} `)) {
          const reply = { code: Number.parseInt(multiCode, 10), text: line, lines: multiLines };
          multiCode = null;
          multiLines = [];
          if (waiters.length > 0) waiters.shift().resolve(reply);
          else replyQueue.push(reply);
        }
        continue;
      }

      const startMulti = line.match(/^(\d{3})-/);
      if (startMulti) {
        multiCode = startMulti[1];
        multiLines = [line];
        continue;
      }

      const single = line.match(/^(\d{3})(?:\s(.*))?$/);
      if (single) {
        const reply = { code: Number.parseInt(single[1], 10), text: line, lines: [line] };
        if (waiters.length > 0) waiters.shift().resolve(reply);
        else replyQueue.push(reply);
      }
    }
  });

  const readReply = () => {
    if (replyQueue.length > 0) return Promise.resolve(replyQueue.shift());
    if (fatalError) return Promise.reject(fatalError);
    return new Promise((resolve, reject) => {
      waiters.push({ resolve, reject });
    });
  };

  const sendCommand = (cmd) => {
    if (/[\r\n\0]/.test(cmd)) return Promise.reject(new Error('Unsafe FTP command'));
    socket.write(`${cmd}\r\n`);
    return readReply();
  };

  const clearDeadline = () => {
    if (deadlineTimer) {
      clearTimeout(deadlineTimer);
      deadlineTimer = null;
    }
  };

  const close = () => {
    clearDeadline();
    socket.destroy();
  };

  return { socket, readReply, sendCommand, clearDeadline, onTimeout, close };
};

const connectAndLogin = async (cfg, timeoutMs) => {
  const session = createFtpSession(cfg.host, cfg.port, timeoutMs);
  try {
    const greeting = await session.readReply();
    if (greeting.code !== 220) throw new Error(`Unexpected FTP greeting: ${greeting.code}`);

    const userRes = await session.sendCommand(`USER ${cfg.username}`);
    if (userRes.code === 331) {
      const passRes = await session.sendCommand(`PASS ${cfg.password}`);
      if (passRes.code !== 230) throw new Error(`FTP auth failed: ${passRes.code}`);
    } else if (userRes.code !== 230) {
      throw new Error(`FTP user rejected: ${userRes.code}`);
    }
    return session;
  } catch (err) {
    session.close();
    throw err;
  }
};

const openPassiveDataSocket = async (session, fallbackHost) => {
  const pasvRes = await session.sendCommand('PASV');
  if (pasvRes.code !== 227) throw new Error(`PASV failed: ${pasvRes.code}`);
  const pasv = parsePasvResponse(pasvRes.text);
  if (!pasv) throw new Error('Invalid PASV response');

  const dataHost = pasv.host === '0.0.0.0' ? fallbackHost : pasv.host;
  if (isBlockedHost(dataHost)) throw new Error('Blocked passive data host');

  const dataSocket = net.createConnection({ host: dataHost, port: pasv.port });
  await new Promise((resolve, reject) => {
    const cleanup = () => {
      dataSocket.removeListener('error', onErr);
      dataSocket.removeListener('connect', onConnect);
      const idx = session.onTimeout.indexOf(onTimeoutErr);
      if (idx !== -1) session.onTimeout.splice(idx, 1);
    };
    const onTimeoutErr = (err) => {
      cleanup();
      dataSocket.destroy(err);
      reject(err);
    };
    const onErr = (err) => {
      cleanup();
      reject(err);
    };
    const onConnect = () => {
      cleanup();
      resolve();
    };
    session.onTimeout.push(onTimeoutErr);
    dataSocket.once('error', onErr);
    dataSocket.once('connect', onConnect);
  });
  return dataSocket;
};

/**
 * Browse a passive FTP directory using USER/PASS, PASV, and LIST.
 */
export const browseFtp = async (source, { path = '/', timeoutMs = 8000 } = {}) => {
  const cfg = validateSource(source);
  if (!cfg) {
    return { ok: false, status: 400, error: 'Configuração de servidor FTP inválida.' };
  }
  const safePath = sanitizeFtpPath(path);
  if (safePath === null) {
    return { ok: false, status: 400, error: 'Caminho FTP inválido.' };
  }

  let session = null;
  let dataSocket = null;
  try {
    session = await connectAndLogin(cfg, timeoutMs);
    dataSocket = await openPassiveDataSocket(session, cfg.host);

    const chunks = [];
    const dataDone = new Promise((resolve, reject) => {
      dataSocket.on('data', (c) => chunks.push(c));
      dataSocket.once('end', resolve);
      dataSocket.once('error', reject);
    });

    const listRes = await session.sendCommand(`LIST ${safePath}`);
    if (listRes.code !== 150 && listRes.code !== 125) {
      throw new Error(`LIST rejected: ${listRes.code}`);
    }

    const [, transferDone] = await Promise.all([dataDone, session.readReply()]);
    if (transferDone.code !== 226 && transferDone.code !== 250) {
      throw new Error(`LIST transfer failed: ${transferDone.code}`);
    }

    try {
      session.socket.write('QUIT\r\n');
    } catch {
      // best-effort QUIT
    }

    const rawList = Buffer.concat(chunks).toString('utf8');
    return { ok: true, items: parseFtpList(rawList, safePath) };
  } catch {
    return { ok: false, status: 502, error: 'Não foi possível listar o servidor FTP.' };
  } finally {
    if (dataSocket) dataSocket.destroy();
    if (session) session.close();
  }
};

/**
 * Open a passive binary FTP read stream with optional REST byte offset.
 */
export const openFtpStream = async (
  source,
  filePath,
  { startOffset = 0, timeoutMs = 10000 } = {},
) => {
  const cfg = validateSource(source);
  if (!cfg) {
    return { ok: false, status: 400, error: 'Configuração de servidor FTP inválida.' };
  }
  const safePath = sanitizeFtpPath(filePath);
  if (!safePath || safePath === '/') {
    return { ok: false, status: 400, error: 'Caminho de arquivo FTP inválido.' };
  }
  if (!Number.isInteger(startOffset) || startOffset < 0) {
    return { ok: false, status: 400, error: 'Offset inicial inválido.' };
  }

  let session = null;
  let dataSocket = null;
  try {
    session = await connectAndLogin(cfg, timeoutMs);

    const typeRes = await session.sendCommand('TYPE I');
    if (typeRes.code !== 200) throw new Error(`TYPE I failed: ${typeRes.code}`);

    dataSocket = await openPassiveDataSocket(session, cfg.host);

    if (startOffset > 0) {
      const restRes = await session.sendCommand(`REST ${startOffset}`);
      if (restRes.code !== 350) throw new Error(`REST failed: ${restRes.code}`);
    }

    const retrRes = await session.sendCommand(`RETR ${safePath}`);
    if (retrRes.code !== 150 && retrRes.code !== 125) {
      throw new Error(`RETR rejected: ${retrRes.code}`);
    }

    session.clearDeadline();
    session.socket.on('error', () => {});
    dataSocket.once('close', () => session.close());

    const close = () => {
      dataSocket.destroy();
      session.close();
    };

    return { ok: true, stream: dataSocket, close };
  } catch {
    if (dataSocket) dataSocket.destroy();
    if (session) session.close();
    return { ok: false, status: 502, error: 'Não foi possível abrir o stream FTP.' };
  }
};
