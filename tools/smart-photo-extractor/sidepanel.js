import { evaluateItems } from './filter-engine.js';

const STORAGE_KEYS = {
  dashboardUrl: 'spe_dashboard_url',
  preset: 'spe_preset',
  aspectFilter: 'spe_aspect',
  hideUi: 'spe_hide_ui',
  hideCrops: 'spe_hide_crops',
  dedupe: 'spe_dedupe',
  autoHd: 'spe_auto_hd',
  zeroDataPreview: 'spe_zero_data_preview',
  allowLightbox: 'spe_allow_lightbox',
};

const appState = {
  activeTabId: null,
  activePageUrl: '',
  rawItems: [],
  evaluatedItems: [],
  activeViewTab: 'real', // 'real' | 'pending' | 'all'
  displayMode: 'grid', // 'grid' | 'urls'
  preset: 'balanced',
  aspectFilter: 'all',
  hideUiAndAvatars: true,
  hideGridCrops: true,
  deduplicate: true,
  autoResolveHd: true,
  zeroDataPreview: true,
  allowLightbox: false,
  searchQuery: '',
  selectedUrls: new Set(),
  deselectedRealUrls: new Set(),
  forceIncludedUrls: new Set(),
  scrolling: false,
  resolvingHd: false,
  autoResolvePending: false,
  lastHdNotice: '',
  dashboardUrl: '',
};

const el = {
  pageHost: document.getElementById('page-host'),
  btnSettings: document.getElementById('btn-settings'),
  settingsDrawer: document.getElementById('settings-drawer'),
  toggleZeroData: document.getElementById('toggle-zero-data'),
  toggleAllowLightbox: document.getElementById('toggle-allow-lightbox'),
  dashboardUrlInput: document.getElementById('dashboard-url'),
  btnSaveSettings: document.getElementById('btn-save-settings'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  btnScan: document.getElementById('btn-scan'),
  btnScroll: document.getElementById('btn-scroll'),
  scrollLabel: document.getElementById('scroll-label'),
  btnResolveHd: document.getElementById('btn-resolve-hd'),
  hdLabel: document.getElementById('hd-label'),
  btnRetryHd: document.getElementById('btn-retry-hd'),
  btnClear: document.getElementById('btn-clear'),
  statusBanner: document.getElementById('status-banner'),
  statusText: document.getElementById('status-text'),
  tabReal: document.getElementById('tab-real'),
  tabPending: document.getElementById('tab-pending'),
  tabAll: document.getElementById('tab-all'),
  countReal: document.getElementById('count-real'),
  countPending: document.getElementById('count-pending'),
  countAll: document.getElementById('count-all'),
  presetSelect: document.getElementById('preset-select'),
  aspectSelect: document.getElementById('aspect-select'),
  searchInput: document.getElementById('search-input'),
  toggleHideUi: document.getElementById('toggle-hide-ui'),
  toggleHideCrops: document.getElementById('toggle-hide-crops'),
  toggleDedupe: document.getElementById('toggle-dedupe'),
  toggleAutoHd: document.getElementById('toggle-auto-hd'),
  selectAll: document.getElementById('select-all'),
  selectedSummary: document.getElementById('selected-summary'),
  viewGrid: document.getElementById('view-grid'),
  viewUrls: document.getElementById('view-urls'),
  emptyState: document.getElementById('empty-state'),
  photoGrid: document.getElementById('photo-grid'),
  urlListWrap: document.getElementById('url-list-wrap'),
  urlListBox: document.getElementById('url-list-box'),
  btnSendDashboard: document.getElementById('btn-send-dashboard'),
  btnCopy: document.getElementById('btn-copy'),
  btnExportTxt: document.getElementById('btn-export-txt'),
  btnExportJson: document.getElementById('btn-export-json'),
};

function setStatus(message, tone = 'info', pulsing = false) {
  if (!message) {
    el.statusBanner.classList.add('hidden');
    return;
  }
  el.statusBanner.className = 'status-banner';
  if (tone === 'success') el.statusBanner.classList.add('success');
  if (tone === 'error') el.statusBanner.classList.add('error');
  if (pulsing) el.statusBanner.classList.add('pulsing');
  el.statusText.textContent = message;
  el.statusBanner.classList.remove('hidden');
}

function getUnresolvedAlbumCount(includeFailed = false) {
  return appState.rawItems.filter(
    item =>
      !item.isPageCover &&
      !item.isCircular &&
      !item.inAvatarContext &&
      !item.hdResolved &&
      (item.photoPageUrl || item.fbid || item.upgradeCandidateUrl) &&
      (includeFailed || !item.hdFailed),
  ).length;
}

function getFailedAlbumCount() {
  return appState.rawItems.filter(
    item => !item.hdResolved && item.hdFailed,
  ).length;
}

function updateHdButton() {
  const pending = getUnresolvedAlbumCount(false);
  const failed = getFailedAlbumCount();

  if (appState.resolvingHd) {
    el.btnResolveHd.classList.remove('hidden', 'btn-emerald');
    el.btnResolveHd.classList.add('btn-danger');
    el.hdLabel.textContent = 'Stop HD';
    el.btnRetryHd.classList.add('hidden');
    return;
  }

  el.btnResolveHd.classList.remove('btn-danger');
  el.btnResolveHd.classList.add('btn-emerald');
  if (pending > 0) {
    el.btnResolveHd.classList.remove('hidden');
    el.hdLabel.textContent = `Resolve HD (${pending})`;
  } else {
    el.btnResolveHd.classList.add('hidden');
  }

  if (failed > 0) {
    el.btnRetryHd.classList.remove('hidden');
    el.btnRetryHd.textContent = `Retry (${failed})`;
  } else {
    el.btnRetryHd.classList.add('hidden');
  }
}

function updateScrollButton(isScrolling) {
  appState.scrolling = isScrolling;
  if (isScrolling) {
    el.btnScroll.classList.remove('btn-primary');
    el.btnScroll.classList.add('btn-danger');
    el.scrollLabel.textContent = 'Stop Scroll';
  } else {
    el.btnScroll.classList.remove('btn-danger');
    el.btnScroll.classList.add('btn-primary');
    el.scrollLabel.textContent = 'Auto-Scroll';
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

function isScriptableTab(tab) {
  if (!tab?.id || !tab.url) return false;
  return tab.url.startsWith('http://') || tab.url.startsWith('https://');
}

async function ensureScannerInjected(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      files: ['main-world-hook.js'],
    });
  } catch {
    // Some restricted pages may disallow MAIN world injection; isolated scanner still runs.
  }
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['page-scanner.js'],
  });
}

async function runScannerAction(actionName, actionArg = null) {
  const tab = await getActiveTab();
  if (!isScriptableTab(tab)) {
    setStatus('Open a regular http:// or https:// page first.', 'error');
    return null;
  }
  appState.activeTabId = tab.id;
  updateHostSubtitle(tab.url);

  await ensureScannerInjected(tab.id);
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: async (method, arg) => {
      const api = window.__smartPhotoExtractor;
      if (!api || typeof api[method] !== 'function') return null;
      return arg === null || arg === undefined ? await api[method]() : await api[method](arg);
    },
    args: [actionName, actionArg ?? null],
  });
  return results?.[0]?.result ?? null;
}

function updateHostSubtitle(urlString) {
  try {
    const parsed = new URL(urlString);
    el.pageHost.textContent = parsed.hostname;
  } catch {
    el.pageHost.textContent = 'Ready to scan active tab';
  }
}

function getVisibleItems() {
  if (appState.activeViewTab === 'real') {
    return appState.evaluatedItems.filter(item => item.isReal);
  }
  if (appState.activeViewTab === 'pending') {
    return appState.evaluatedItems.filter(item => item.isPendingHd);
  }
  return appState.evaluatedItems;
}

function getSelectedOrderedItems() {
  return appState.evaluatedItems.filter(item => appState.selectedUrls.has(item.url));
}

function getSelectedOrderedUrls() {
  return getSelectedOrderedItems().map(item => item.url);
}

function recomputeEvaluation() {
  appState.evaluatedItems = evaluateItems(appState.rawItems, {
    preset: appState.preset,
    aspectFilter: appState.aspectFilter,
    hideUiAndAvatars: appState.hideUiAndAvatars,
    hideGridCrops: appState.hideGridCrops,
    deduplicate: appState.deduplicate,
    searchQuery: appState.searchQuery,
    forceIncludedUrls: appState.forceIncludedUrls,
  });

  const nextSelected = new Set();
  for (const item of appState.evaluatedItems) {
    if (item.isReal && !appState.deselectedRealUrls.has(item.url)) {
      nextSelected.add(item.url);
    } else if (!item.isReal && appState.forceIncludedUrls.has(item.url)) {
      nextSelected.add(item.url);
    }
  }
  appState.selectedUrls = nextSelected;
}

function shortenUrlLabel(item) {
  if (item.alt) return item.alt;
  try {
    const parsed = new URL(item.url);
    const tail = parsed.pathname.split('/').filter(Boolean).pop() || parsed.hostname;
    return decodeURIComponent(tail);
  } catch {
    return item.url;
  }
}

function render() {
  const realCount = appState.evaluatedItems.filter(item => item.isReal).length;
  const pendingCount = appState.evaluatedItems.filter(item => item.isPendingHd).length;
  const allCount = appState.evaluatedItems.length;

  el.countReal.textContent = String(realCount);
  el.countPending.textContent = String(pendingCount);
  el.countAll.textContent = String(allCount);

  el.tabReal.classList.toggle('active', appState.activeViewTab === 'real');
  el.tabReal.setAttribute('aria-selected', String(appState.activeViewTab === 'real'));
  el.tabPending.classList.toggle('active', appState.activeViewTab === 'pending');
  el.tabPending.setAttribute('aria-selected', String(appState.activeViewTab === 'pending'));
  el.tabAll.classList.toggle('active', appState.activeViewTab === 'all');
  el.tabAll.setAttribute('aria-selected', String(appState.activeViewTab === 'all'));

  const visible = getVisibleItems();
  const selectedUrls = getSelectedOrderedUrls();
  const selectedVisibleCount = visible.filter(item => appState.selectedUrls.has(item.url)).length;

  el.selectedSummary.textContent = `${selectedUrls.length} selected`;
  el.selectAll.checked = visible.length > 0 && selectedVisibleCount === visible.length;
  el.selectAll.indeterminate = selectedVisibleCount > 0 && selectedVisibleCount < visible.length;

  const hasSelected = selectedUrls.length > 0;
  el.btnSendDashboard.disabled = !hasSelected;
  el.btnCopy.disabled = !hasSelected;
  el.btnExportTxt.disabled = !hasSelected;
  el.btnExportJson.disabled = !hasSelected;

  el.viewGrid.classList.toggle('active', appState.displayMode === 'grid');
  el.viewUrls.classList.toggle('active', appState.displayMode === 'urls');

  if (visible.length === 0) {
    el.emptyState.classList.remove('hidden');
    el.photoGrid.classList.add('hidden');
    el.urlListWrap.classList.add('hidden');
    return;
  }

  el.emptyState.classList.add('hidden');

  if (appState.displayMode === 'urls') {
    el.photoGrid.classList.add('hidden');
    el.urlListWrap.classList.remove('hidden');
    el.urlListBox.value = selectedUrls.join('\n');
    return;
  }

  el.urlListWrap.classList.add('hidden');
  el.photoGrid.classList.remove('hidden');
  el.photoGrid.textContent = '';

  const fragment = document.createDocumentFragment();
  for (const item of visible) {
    const isChecked = appState.selectedUrls.has(item.url);
    const card = document.createElement('article');
    card.className = `photo-card${isChecked ? ' selected' : ''}${!item.isReal ? ' filtered-item' : ''}`;

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'thumb-wrap';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'card-check';
    checkbox.checked = isChecked;
    checkbox.setAttribute('aria-label', 'Select photo URL');

    const toggleItemSelection = (checked) => {
      if (checked) {
        appState.deselectedRealUrls.delete(item.url);
        if (!item.isReal) appState.forceIncludedUrls.add(item.url);
      } else {
        appState.deselectedRealUrls.add(item.url);
        appState.forceIncludedUrls.delete(item.url);
      }
      recomputeEvaluation();
      render();
    };

    checkbox.addEventListener('click', (event) => event.stopPropagation());
    checkbox.addEventListener('change', (event) => toggleItemSelection(event.target.checked));
    thumbWrap.addEventListener('click', () => toggleItemSelection(!isChecked));
    thumbWrap.appendChild(checkbox);

    const previewSrc = item.thumbUrl || (!appState.zeroDataPreview ? item.url : '');
    if (previewSrc) {
      const img = document.createElement('img');
      img.className = 'thumb-img';
      img.src = previewSrc;
      img.alt = item.alt || 'Detected photo';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => {
        img.remove();
        const fallback = document.createElement('div');
        fallback.className = 'thumb-fallback';
        fallback.textContent = 'Cached preview unavailable';
        thumbWrap.appendChild(fallback);
      });
      thumbWrap.appendChild(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'thumb-placeholder';
      placeholder.textContent = item.hdResolved ? 'HD URL Ready (0 MB preview)' : 'URL Ready (0 MB preview)';
      thumbWrap.appendChild(placeholder);
    }

    if (item.effectiveWidth > 0 && item.effectiveHeight > 0) {
      const dim = document.createElement('span');
      dim.className = `dim-badge${item.hdResolved ? ' hd' : ''}`;
      dim.textContent = `${item.effectiveWidth}x${item.effectiveHeight}${item.hdResolved ? ' HD' : ''}`;
      thumbWrap.appendChild(dim);
    }

    const openLink = document.createElement('a');
    openLink.className = 'open-link';
    openLink.href = item.url;
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.title = 'Open image URL in new tab';
    openLink.textContent = '↗';
    openLink.addEventListener('click', (event) => event.stopPropagation());
    thumbWrap.appendChild(openLink);

    const meta = document.createElement('div');
    meta.className = 'card-meta';

    const title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = shortenUrlLabel(item);
    title.title = item.url;
    meta.appendChild(title);

    if (appState.activeViewTab !== 'real' || item.forced || item.isPendingHd) {
      const reasonRow = document.createElement('div');
      reasonRow.className = 'reason-row';
      if (item.isReal) {
        const pill = document.createElement('span');
        pill.className = 'pill pill-real';
        pill.textContent = item.forced ? 'Included manually' : 'Real HD';
        reasonRow.appendChild(pill);
      } else if (item.hdFailed) {
        const pill = document.createElement('span');
        pill.className = 'pill pill-failed';
        pill.textContent = 'HD metadata unavailable';
        reasonRow.appendChild(pill);
      } else if (item.isPendingHd) {
        const pill = document.createElement('span');
        pill.className = 'pill pill-pending';
        pill.textContent = 'Pending HD';
        reasonRow.appendChild(pill);
      } else {
        for (const reason of item.reasons.slice(0, 2)) {
          const pill = document.createElement('span');
          pill.className = 'pill pill-filtered';
          pill.textContent = reason;
          reasonRow.appendChild(pill);
        }
      }
      meta.appendChild(reasonRow);
    }

    card.appendChild(thumbWrap);
    card.appendChild(meta);
    fragment.appendChild(card);
  }

  el.photoGrid.appendChild(fragment);
}

function applyRawScanResult(payload, isDone = true) {
  if (!payload) return;
  if (payload.pageUrl) {
    appState.activePageUrl = payload.pageUrl;
    updateHostSubtitle(payload.pageUrl);
  }
  if (typeof payload.hdNotice === 'string' && payload.hdNotice) {
    appState.lastHdNotice = payload.hdNotice;
  }

  appState.rawItems = Array.isArray(payload.items) ? payload.items : [];
  recomputeEvaluation();
  render();

  const realCount = appState.evaluatedItems.filter(item => item.isReal).length;
  const rawCount = appState.rawItems.length;
  const pendingHd = getUnresolvedAlbumCount(false);
  const failedHd = getFailedAlbumCount();

  appState.resolvingHd = Boolean(payload.resolvingHd);
  updateScrollButton(Boolean(payload.scrolling));
  updateHdButton();

  if (payload.scrolling) {
    setStatus(`Auto-scrolling… ${rawCount} detected · ${realCount} HD ready`, 'info', true);
    return;
  }

  if (payload.resolvingHd) {
    const progress = payload.hdTotal ? ` (${payload.hdDone ?? 0}/${payload.hdTotal})` : '';
    setStatus(`Resolving HD URLs${progress} (zero image downloads)… ${realCount} ready`, 'info', true);
    return;
  }

  if (isDone) {
    if (appState.autoResolvePending && appState.autoResolveHd && pendingHd > 0) {
      appState.autoResolvePending = false;
      void handleResolveHd(false);
      return;
    }
    appState.autoResolvePending = false;
    if (rawCount === 0) {
      setStatus('No image URLs detected on this view yet.', 'info', false);
    } else if (failedHd > 0 && realCount === 0 && appState.lastHdNotice) {
      setStatus(appState.lastHdNotice, 'info', false);
    } else if (pendingHd > 0 && realCount === 0) {
      setStatus(`Detected ${pendingHd} album thumbnails. Click Resolve HD to extract Full-HD URLs.`, 'info', false);
    } else if (failedHd > 0) {
      setStatus(`Ready: ${realCount} HD URLs · ${failedHd} could not resolve (check Pending tab or click Retry).`, 'success', false);
    } else {
      setStatus(`Ready: ${realCount} Full-HD photo URL${realCount === 1 ? '' : 's'} (filtered from ${rawCount} total).`, 'success', false);
    }
  }
}

async function handleScanNow() {
  appState.lastHdNotice = '';
  setStatus('Scanning active page…', 'info', true);
  appState.autoResolvePending = true;
  try {
    const result = await runScannerAction('scanNow');
    if (result) applyRawScanResult(result, true);
  } catch (error) {
    appState.autoResolvePending = false;
    setStatus(error?.message || 'Unable to scan this page.', 'error');
  }
}

async function handleToggleAutoScroll() {
  appState.lastHdNotice = '';
  try {
    if (appState.scrolling) {
      appState.autoResolvePending = true;
      const result = await runScannerAction('stopAutoScroll');
      updateScrollButton(false);
      if (result) {
        const scan = await runScannerAction('scanNow');
        if (scan) applyRawScanResult(scan, true);
      }
      return;
    }

    appState.autoResolvePending = true;
    setStatus('Auto-scrolling page and collecting photo links…', 'info', true);
    updateScrollButton(true);
    await runScannerAction('startAutoScroll');
  } catch (error) {
    appState.autoResolvePending = false;
    updateScrollButton(false);
    setStatus(error?.message || 'Unable to auto-scroll this page.', 'error');
  }
}

async function handleResolveHd(retryFailed = false) {
  appState.autoResolvePending = false;
  appState.lastHdNotice = '';
  try {
    if (appState.resolvingHd && !retryFailed) {
      await runScannerAction('stopAutoScroll');
      appState.resolvingHd = false;
      updateHdButton();
      return;
    }
    const pending = getUnresolvedAlbumCount(retryFailed);
    if (!pending) return;
    appState.resolvingHd = true;
    updateHdButton();
    setStatus(`Resolving Full-HD URLs for ${pending} items (zero image downloads)…`, 'info', true);
    await runScannerAction('resolveFullHd', {
      allowLightbox: appState.allowLightbox,
      retryFailed,
    });
  } catch (error) {
    appState.resolvingHd = false;
    updateHdButton();
    setStatus(error?.message || 'Unable to resolve Full-HD URLs.', 'error');
  }
}

async function handleClear() {
  appState.rawItems = [];
  appState.evaluatedItems = [];
  appState.selectedUrls.clear();
  appState.deselectedRealUrls.clear();
  appState.forceIncludedUrls.clear();
  appState.autoResolvePending = false;
  appState.resolvingHd = false;
  appState.lastHdNotice = '';
  updateScrollButton(false);
  updateHdButton();
  setStatus('');
  render();

  try {
    const tab = await getActiveTab();
    if (isScriptableTab(tab)) {
      await ensureScannerInjected(tab.id);
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => window.__smartPhotoExtractor?.clearCollected?.(),
      });
    }
  } catch {
    // Ignore if active tab changed.
  }
}

async function copyUrlsToClipboard(urls) {
  const text = urls.join('\n');
  await navigator.clipboard.writeText(text);
}

async function handleCopyUrls() {
  const urls = getSelectedOrderedUrls();
  if (!urls.length) return;
  try {
    await copyUrlsToClipboard(urls);
    setStatus(`Copied ${urls.length} HD photo URL${urls.length === 1 ? '' : 's'} to clipboard.`, 'success');
  } catch {
    setStatus('Clipboard write failed. Switch to URLs view and copy manually.', 'error');
  }
}

function handleExportTxt() {
  const urls = getSelectedOrderedUrls();
  if (!urls.length) return;
  const blob = new Blob([urls.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `photo-urls-${Date.now()}.txt`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  setStatus(`Exported ${urls.length} URLs as .txt list.`, 'success');
}

function handleExportJson() {
  const items = getSelectedOrderedItems();
  if (!items.length) return;
  const payload = items.map(item => ({
    url: item.url,
    width: item.effectiveWidth || 0,
    height: item.effectiveHeight || 0,
    alt: item.alt || '',
    hdResolved: Boolean(item.hdResolved),
    sourceType: item.sourceType || 'img',
  }));
  const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `photo-urls-${Date.now()}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  setStatus(`Exported ${items.length} URLs with metadata as .json.`, 'success');
}

async function findDashboardTab() {
  const allTabs = await chrome.tabs.query({});
  const savedTarget = appState.dashboardUrl.trim();

  const matchesSaved = (tab) => {
    if (!savedTarget || !tab.url) return false;
    try {
      const target = new URL(savedTarget);
      const current = new URL(tab.url);
      return current.origin === target.origin && current.pathname.startsWith('/dashboard');
    } catch {
      return false;
    }
  };

  const matchesDashboard = (tab) => {
    if (!tab.url) return false;
    try {
      const parsed = new URL(tab.url);
      return (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        parsed.pathname.startsWith('/dashboard')
      );
    } catch {
      return false;
    }
  };

  return (
    allTabs.find(tab => matchesSaved(tab) && tab.active) ||
    allTabs.find(tab => matchesSaved(tab)) ||
    allTabs.find(tab => matchesDashboard(tab) && tab.active) ||
    allTabs.find(tab => matchesDashboard(tab)) ||
    null
  );
}

async function waitForTabComplete(tabId, timeoutMs = 15000) {
  const current = await chrome.tabs.get(tabId);
  if (current.status === 'complete') return;

  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    }, timeoutMs);

    function onUpdated(updatedId, info) {
      if (updatedId === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

async function injectUrlsIntoDashboard(tabId, urlsText) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: async (payloadText) => {
      const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

      const findButtonByText = (text) =>
        Array.from(document.querySelectorAll('button')).find(btn =>
          (btn.textContent || '').toLowerCase().includes(text.toLowerCase()),
        );

      let textarea = document.getElementById('import-links');
      if (!textarea) {
        let remoteBtn = findButtonByText('Remote Import');
        if (!remoteBtn) {
          const sfmNavBtn = findButtonByText('Smart File Manager');
          if (sfmNavBtn) {
            sfmNavBtn.click();
            for (let i = 0; i < 15; i += 1) {
              await sleep(150);
              remoteBtn = findButtonByText('Remote Import');
              if (remoteBtn) break;
            }
          }
        }
        if (remoteBtn) {
          if (remoteBtn.disabled) {
            return { ok: false, reason: 'Remote Import is disabled (exit Trash Bin or wait for active uploads).' };
          }
          remoteBtn.click();
          for (let i = 0; i < 15; i += 1) {
            await sleep(100);
            textarea = document.getElementById('import-links');
            if (textarea) break;
          }
        }
      }

      if (!textarea) {
        return { ok: false, reason: 'Could not locate the Remote Import box on /dashboard.' };
      }

      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value',
      )?.set;
      if (setter) {
        setter.call(textarea, payloadText);
      } else {
        textarea.value = payloadText;
      }

      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
      textarea.focus();
      textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });

      return { ok: true };
    },
    args: [urlsText],
  });

  return results?.[0]?.result ?? { ok: false, reason: 'Injection failed.' };
}

async function handleSendToDashboard() {
  const urls = getSelectedOrderedUrls();
  if (!urls.length) return;
  const payloadText = urls.join('\n');

  try {
    await copyUrlsToClipboard(urls).catch(() => {});

    let targetTab = await findDashboardTab();
    if (!targetTab && appState.dashboardUrl.trim()) {
      targetTab = await chrome.tabs.create({ url: appState.dashboardUrl.trim(), active: true });
      await waitForTabComplete(targetTab.id);
    }

    if (!targetTab) {
      setStatus(
        `Copied ${urls.length} URLs. Open your /dashboard tab or save its URL in Settings.`,
        'info',
      );
      return;
    }

    await chrome.tabs.update(targetTab.id, { active: true });
    if (typeof targetTab.windowId === 'number') {
      await chrome.windows.update(targetTab.windowId, { focused: true }).catch(() => {});
    }

    const res = await injectUrlsIntoDashboard(targetTab.id, payloadText);
    if (res.ok) {
      setStatus(`Pasted ${urls.length} photo URLs into Smart File Manager.`, 'success');
    } else {
      setStatus(
        `${res.reason} URLs were copied to clipboard—paste them manually.`,
        'info',
      );
    }
  } catch (error) {
    setStatus(error?.message || 'Unable to paste URLs to Dashboard (copied to clipboard).', 'error');
  }
}

async function restoreSettings() {
  try {
    const stored = await chrome.storage.local.get(Object.values(STORAGE_KEYS));
    if (typeof stored[STORAGE_KEYS.dashboardUrl] === 'string') {
      appState.dashboardUrl = stored[STORAGE_KEYS.dashboardUrl];
      el.dashboardUrlInput.value = appState.dashboardUrl;
    }
    if (typeof stored[STORAGE_KEYS.preset] === 'string') {
      const allowed = ['balanced', 'hd', 'uhd', 'any'];
      appState.preset = allowed.includes(stored[STORAGE_KEYS.preset]) ? stored[STORAGE_KEYS.preset] : 'balanced';
      el.presetSelect.value = appState.preset;
    }
    if (typeof stored[STORAGE_KEYS.aspectFilter] === 'string') {
      const allowed = ['all', 'landscape', 'portrait', 'square'];
      appState.aspectFilter = allowed.includes(stored[STORAGE_KEYS.aspectFilter]) ? stored[STORAGE_KEYS.aspectFilter] : 'all';
      el.aspectSelect.value = appState.aspectFilter;
    }
    if (typeof stored[STORAGE_KEYS.hideUi] === 'boolean') {
      appState.hideUiAndAvatars = stored[STORAGE_KEYS.hideUi];
      el.toggleHideUi.checked = appState.hideUiAndAvatars;
    }
    if (typeof stored[STORAGE_KEYS.hideCrops] === 'boolean') {
      appState.hideGridCrops = stored[STORAGE_KEYS.hideCrops];
      el.toggleHideCrops.checked = appState.hideGridCrops;
    }
    if (typeof stored[STORAGE_KEYS.dedupe] === 'boolean') {
      appState.deduplicate = stored[STORAGE_KEYS.dedupe];
      el.toggleDedupe.checked = appState.deduplicate;
    }
    if (typeof stored[STORAGE_KEYS.autoHd] === 'boolean') {
      appState.autoResolveHd = stored[STORAGE_KEYS.autoHd];
      el.toggleAutoHd.checked = appState.autoResolveHd;
    }
    if (typeof stored[STORAGE_KEYS.zeroDataPreview] === 'boolean') {
      appState.zeroDataPreview = stored[STORAGE_KEYS.zeroDataPreview];
      el.toggleZeroData.checked = appState.zeroDataPreview;
    }
    if (typeof stored[STORAGE_KEYS.allowLightbox] === 'boolean') {
      appState.allowLightbox = stored[STORAGE_KEYS.allowLightbox];
      el.toggleAllowLightbox.checked = appState.allowLightbox;
    }
  } catch {
    // Ignore storage read issues.
  }
}

function wireEvents() {
  el.btnSettings.addEventListener('click', () => {
    el.settingsDrawer.classList.toggle('hidden');
  });

  el.btnCloseSettings.addEventListener('click', () => {
    el.settingsDrawer.classList.add('hidden');
  });

  el.toggleZeroData.addEventListener('change', async (event) => {
    appState.zeroDataPreview = event.target.checked;
    await chrome.storage.local.set({ [STORAGE_KEYS.zeroDataPreview]: appState.zeroDataPreview }).catch(() => {});
    render();
  });

  el.toggleAllowLightbox.addEventListener('change', async (event) => {
    appState.allowLightbox = event.target.checked;
    await chrome.storage.local.set({ [STORAGE_KEYS.allowLightbox]: appState.allowLightbox }).catch(() => {});
  });

  el.btnSaveSettings.addEventListener('click', async () => {
    const raw = el.dashboardUrlInput.value.trim();
    if (raw) {
      try {
        const parsed = new URL(raw);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setStatus('Dashboard URL must start with http:// or https://.', 'error');
          return;
        }
      } catch {
        setStatus('Enter a valid Dashboard URL (e.g. https://site.com/dashboard).', 'error');
        return;
      }
    }
    appState.dashboardUrl = raw;
    await chrome.storage.local.set({ [STORAGE_KEYS.dashboardUrl]: raw });
    el.settingsDrawer.classList.add('hidden');
    setStatus('Settings saved.', 'success');
  });

  el.btnScan.addEventListener('click', handleScanNow);
  el.btnScroll.addEventListener('click', handleToggleAutoScroll);
  el.btnResolveHd.addEventListener('click', () => handleResolveHd(false));
  el.btnRetryHd.addEventListener('click', () => handleResolveHd(true));
  el.btnClear.addEventListener('click', handleClear);

  el.tabReal.addEventListener('click', () => {
    appState.activeViewTab = 'real';
    render();
  });

  el.tabPending.addEventListener('click', () => {
    appState.activeViewTab = 'pending';
    render();
  });

  el.tabAll.addEventListener('click', () => {
    appState.activeViewTab = 'all';
    render();
  });

  el.presetSelect.addEventListener('change', async (event) => {
    appState.preset = event.target.value;
    await chrome.storage.local.set({ [STORAGE_KEYS.preset]: appState.preset }).catch(() => {});
    recomputeEvaluation();
    render();
  });

  el.aspectSelect.addEventListener('change', async (event) => {
    appState.aspectFilter = event.target.value;
    await chrome.storage.local.set({ [STORAGE_KEYS.aspectFilter]: appState.aspectFilter }).catch(() => {});
    recomputeEvaluation();
    render();
  });

  el.toggleHideUi.addEventListener('change', async (event) => {
    appState.hideUiAndAvatars = event.target.checked;
    await chrome.storage.local.set({ [STORAGE_KEYS.hideUi]: appState.hideUiAndAvatars }).catch(() => {});
    recomputeEvaluation();
    render();
  });

  el.toggleHideCrops.addEventListener('change', async (event) => {
    appState.hideGridCrops = event.target.checked;
    await chrome.storage.local.set({ [STORAGE_KEYS.hideCrops]: appState.hideGridCrops }).catch(() => {});
    recomputeEvaluation();
    render();
  });

  el.toggleDedupe.addEventListener('change', async (event) => {
    appState.deduplicate = event.target.checked;
    await chrome.storage.local.set({ [STORAGE_KEYS.dedupe]: appState.deduplicate }).catch(() => {});
    recomputeEvaluation();
    render();
  });

  el.toggleAutoHd.addEventListener('change', async (event) => {
    appState.autoResolveHd = event.target.checked;
    await chrome.storage.local.set({ [STORAGE_KEYS.autoHd]: appState.autoResolveHd }).catch(() => {});
  });

  el.searchInput.addEventListener('input', (event) => {
    appState.searchQuery = event.target.value;
    recomputeEvaluation();
    render();
  });

  el.selectAll.addEventListener('change', (event) => {
    const checked = event.target.checked;
    const visible = getVisibleItems();
    for (const item of visible) {
      if (checked) {
        appState.deselectedRealUrls.delete(item.url);
        if (!item.isReal) appState.forceIncludedUrls.add(item.url);
      } else {
        appState.deselectedRealUrls.add(item.url);
        appState.forceIncludedUrls.delete(item.url);
      }
    }
    recomputeEvaluation();
    render();
  });

  el.viewGrid.addEventListener('click', () => {
    appState.displayMode = 'grid';
    render();
  });

  el.viewUrls.addEventListener('click', () => {
    appState.displayMode = 'urls';
    render();
  });

  el.btnSendDashboard.addEventListener('click', handleSendToDashboard);
  el.btnCopy.addEventListener('click', handleCopyUrls);
  el.btnExportTxt.addEventListener('click', handleExportTxt);
  el.btnExportJson.addEventListener('click', handleExportJson);

  chrome.runtime.onMessage.addListener((message, sender) => {
    if (message?.type !== 'SPE_SCAN_UPDATE') return;
    if (appState.activeTabId && sender.tab?.id && sender.tab.id !== appState.activeTabId) return;
    applyRawScanResult(message, Boolean(message.done));
  });

  chrome.tabs.onActivated.addListener(async ({ tabId }) => {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (isScriptableTab(tab)) {
        updateHostSubtitle(tab.url);
      }
    } catch {
      // Ignore tab lookup failures.
    }
  });
}

async function init() {
  await restoreSettings();
  wireEvents();
  const tab = await getActiveTab();
  if (isScriptableTab(tab)) {
    appState.activeTabId = tab.id;
    updateHostSubtitle(tab.url);
  }
  render();
}

void init();
