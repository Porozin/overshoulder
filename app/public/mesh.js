import { mountLanguageSwitch, t, translatePage } from '/static/i18n.js';
import { $, api, busy, copyText, showError } from '/static/ui.js';

translatePage();
mountLanguageSwitch();

const STORAGE_KEY = 'mesh:pending';
let pollTimer = null;
let currentInvite = null;
let selectedDevice = 'android';

const savePending = (data) => {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch {}
};

const loadPending = () => {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
};

const clearPending = () => {
  clearInterval(pollTimer);
  pollTimer = null;
  try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
};

const showSection = (which) => {
  $('mesh-form').hidden = which !== 'form';
  $('mesh-waiting').hidden = which !== 'waiting';
  $('mesh-approved').hidden = which !== 'approved';
  $('mesh-rejected').hidden = which !== 'rejected';
};

const renderApproved = (invite, device) => {
  currentInvite = invite;
  const cmd = invite?.commands?.[device] || invite?.commands?.linux || invite?.key || '';
  $('mesh-command').textContent = cmd;
  $('mesh-expires').textContent = invite?.expiresAt
    ? t('Válido até {date}', { date: new Date(invite.expiresAt).toLocaleString() })
    : '';
  showSection('approved');
};

const startPolling = (pending) => {
  selectedDevice = pending.device || 'android';
  showSection('waiting');

  const check = async () => {
    try {
      const res = await api('/api/mesh/poll', { requestId: pending.requestId, secret: pending.secret });
      if (res.status === 'approved' && res.invite) {
        clearPending();
        renderApproved(res.invite, selectedDevice);
      } else if (res.status === 'rejected') {
        clearPending();
        showSection('rejected');
      }
    } catch {
      clearPending();
      showSection('form');
    }
  };

  check();
  clearInterval(pollTimer);
  pollTimer = setInterval(check, 3000);
};

$('mesh-form').addEventListener('submit', (e) => {
  e.preventDefault();
  $('mesh-error').hidden = true;
  busy(e.target, async () => {
    try {
      const device = $('mesh-device').value;
      const res = await api('/api/mesh/request', {
        name: $('mesh-name').value.trim(),
        device,
        note: $('mesh-note').value.trim(),
      });
      const pending = { requestId: res.request.id, secret: res.secret, device };
      savePending(pending);
      startPolling(pending);
    } catch (err) {
      showError($('mesh-error'), err);
    }
  });
});

$('mesh-cancel').addEventListener('click', () => {
  clearPending();
  showSection('form');
});

$('mesh-retry').addEventListener('click', () => {
  clearPending();
  showSection('form');
});

$('mesh-copy-cmd').addEventListener('click', async (e) => {
  const text = $('mesh-command').textContent;
  if (!text) return;
  await copyText(text);
  e.target.textContent = t('Copiado!');
  setTimeout(() => { e.target.textContent = t('Copiar comando / instruções'); }, 1800);
});

$('mesh-copy-key').addEventListener('click', async (e) => {
  if (!currentInvite?.key) return;
  await copyText(currentInvite.key);
  e.target.textContent = t('Copiado!');
  setTimeout(() => { e.target.textContent = t('Copiar só a chave'); }, 1800);
});

const saved = loadPending();
if (saved?.requestId && saved?.secret) {
  startPolling(saved);
}
