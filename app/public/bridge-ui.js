// Explorador visual do Media Bridge (Jellyfin, Nextcloud/WebDAV e HTTP)
// Permite ao anfitrião conectar suas fontes e iniciar vídeos sincronizados para a sala inteira
// (PC e Celular) sem nunca expor senhas ou tokens aos espectadores.
import { api } from '/static/ui.js';
import { t } from '/static/i18n.js';

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

export const mountBridgeExplorer = ({ openBtn, dialog, onPickMedia, toast }) => {
  if (!openBtn || !dialog) return;
  openBtn.hidden = false;

  const q = (sel) => dialog.querySelector(sel);
  const closeBtn = q('#bridge-close');
  const form = q('#bridge-form');
  const kindSel = q('#bridge-kind');
  const labelInput = q('#bridge-label');
  const urlInput = q('#bridge-url');
  const tokenRow = q('#bridge-token-row');
  const tokenInput = q('#bridge-token');
  const authRow = q('#bridge-auth-row');
  const userInput = q('#bridge-user');
  const passInput = q('#bridge-pass');
  const errorEl = q('#bridge-error');
  const sourcesList = q('#bridge-sources');
  const browserWrap = q('#bridge-browser');
  const breadcrumbEl = q('#bridge-breadcrumb');
  const backBtn = q('#bridge-back');
  const itemsList = q('#bridge-items');

  let activeSource = null;
  let historyStack = [];

  const syncAuthFields = () => {
    const usesToken = kindSel.value === 'jellyfin' || kindSel.value === 'plex';
    tokenRow.hidden = !usesToken;
    authRow.hidden = usesToken;
  };
  kindSel.addEventListener('change', syncAuthFields);
  syncAuthFields();

  const showError = (err) => {
    errorEl.textContent = err?.message || String(err);
    errorEl.hidden = false;
  };

  const clearError = () => { errorEl.hidden = true; };

  const buildBridgeUri = (source, item) => {
    const rawId = source.kind === 'jellyfin'
      ? item.id
      : source.kind === 'plex'
        ? (item.partKey || item.id).replace(/^\/+/, '')
        : item.id.replace(/^\/+/, '');
    const encoded = rawId
      .split('/')
      .filter(Boolean)
      .map((s) => {
        try { return encodeURIComponent(decodeURIComponent(s)); } catch { return encodeURIComponent(s); }
      })
      .join('/');
    return `bridge://${source.id}/${encoded}`;
  };

  const loadFolder = async (source, target = { path: '', parentId: null, name: source.label }) => {
    clearError();
    activeSource = source;
    browserWrap.hidden = false;
    breadcrumbEl.textContent = historyStack.map((h) => h.name).concat(target.name).join(' / ');
    backBtn.hidden = historyStack.length === 0;
    itemsList.replaceChildren(el('li', 'muted small', t('Carregando…')));

    try {
      const { items } = await api('/api/bridge/browse', {
        sourceId: source.id,
        path: target.path,
        parentId: target.parentId,
      });
      if (!items.length) {
        itemsList.replaceChildren(el('li', 'muted small', t('Nenhum vídeo ou pasta encontrado aqui.')));
        return;
      }
      itemsList.replaceChildren(
        ...items.map((item) => {
          const li = el('li', 'bridge-item');
          const title = el('span', 'bridge-item-name', `${item.type === 'folder' ? '📁 ' : '🎬 '}${item.name}`);
          li.append(title);
          const actions = el('div', 'bridge-item-actions');
          if (item.type === 'folder') {
            const open = el('button', 'secondary', t('Abrir'));
            open.type = 'button';
            open.addEventListener('click', () => {
              historyStack.push(target);
              const next = (source.kind === 'jellyfin' || source.kind === 'plex')
                ? { path: '', parentId: item.id, name: item.name }
                : { path: item.id, parentId: null, name: item.name };
              loadFolder(source, next);
            });
            actions.append(open);
          } else {
            const playBtn = el('button', '', t('Assistir'));
            playBtn.type = 'button';
            playBtn.addEventListener('click', () => {
              onPickMedia?.({ url: buildBridgeUri(source, item), title: item.name, mode: 'load' });
              dialog.close();
            });
            const queueBtn = el('button', 'secondary', t('+ Fila'));
            queueBtn.type = 'button';
            queueBtn.addEventListener('click', () => {
              onPickMedia?.({ url: buildBridgeUri(source, item), title: item.name, mode: 'queue' });
              toast?.(t('Adicionado à fila.'));
            });
            actions.append(playBtn, queueBtn);
          }
          li.append(actions);
          return li;
        }),
      );
    } catch (err) {
      itemsList.replaceChildren();
      showError(err);
    }
  };

  backBtn.addEventListener('click', () => {
    if (!activeSource || !historyStack.length) return;
    const prev = historyStack.pop();
    loadFolder(activeSource, prev);
  });

  const refreshSources = async () => {
    clearError();
    try {
      const { sources } = await api('/api/bridge/sources');
      if (!sources.length) {
        sourcesList.replaceChildren(el('li', 'muted small', t('Nenhuma fonte conectada ainda. Adicione seu Jellyfin ou Nextcloud acima.')));
        return;
      }
      sourcesList.replaceChildren(
        ...sources.map((s) => {
          const li = el('li', 'bridge-item');
          const info = el('span', 'bridge-item-name', `${s.label} (${s.kind})`);
          const actions = el('div', 'bridge-item-actions');
          const browseBtn = el('button', '', t('Explorar'));
          browseBtn.type = 'button';
          browseBtn.addEventListener('click', () => {
            historyStack = [];
            loadFolder(s);
          });
          const rmBtn = el('button', 'secondary', t('Remover'));
          rmBtn.type = 'button';
          rmBtn.addEventListener('click', async () => {
            try {
              await api('/api/bridge/sources/delete', { sourceId: s.id });
              if (activeSource?.id === s.id) {
                activeSource = null;
                browserWrap.hidden = true;
              }
              refreshSources();
            } catch (err) {
              showError(err);
            }
          });
          actions.append(browseBtn, rmBtn);
          li.append(info, actions);
          return li;
        }),
      );
    } catch (err) {
      showError(err);
    }
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();
    try {
      await api('/api/bridge/sources', {
        kind: kindSel.value,
        label: labelInput.value.trim(),
        baseUrl: urlInput.value.trim(),
        token: tokenInput.value.trim(),
        username: userInput.value.trim(),
        password: passInput.value,
      });
      form.reset();
      syncAuthFields();
      toast?.(t('Fonte conectada com segurança no servidor.'));
      await refreshSources();
    } catch (err) {
      showError(err);
    }
  });

  openBtn.addEventListener('click', () => {
    dialog.showModal();
    refreshSources();
  });

  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
};
