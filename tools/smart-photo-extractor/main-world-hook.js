/**
 * Page-world (MAIN) passive network & Relay JSON interceptor for Smart Photo Extractor.
 * Captures Facebook GraphQL photo metadata and Relay SSR JSON payloads with zero
 * extra image binary downloads, and optionally executes lightweight GraphQL queries
 * for unresolved album fbids.
 */
(() => {
  if (window.__speMainHookInstalled) {
    return;
  }
  window.__speMainHookInstalled = true;

  const isFacebook = /(?:^|\.)facebook\.com$/i.test(window.location.hostname);

  const FB_PREVIEW_STP =
    /[?&]stp=[^&]*(?:s417x417|p480x480|s320x320|p320x320|s552x414|p552x414|s600x600|p600x600|s370x247|p206x206|c\d+\.\d+\.\d+\.\d+)/i;

  const store = {
    byFbid: new Map(), // fbid -> { url, width, height, alt, priority, isPreview }
    docIds: new Map(), // friendlyName -> { docId, variablesSample }
    tokens: { fb_dtsg: '', lsd: '', userId: '', rev: '', jazoest: '' },
    lastHref: window.location.href,
  };

  function resetOnUrlChange() {
    if (window.location.href !== store.lastHref) {
      store.lastHref = window.location.href;
      store.byFbid.clear();
    }
  }

  function isValidFbPhotoUrl(url) {
    if (!url || typeof url !== 'string') return false;
    if (!url.includes('fbcdn.net')) return false;
    if (url.includes('t39.30808-1') || url.includes('t1.30497-1')) return false;
    if (/\/(?:p|s)(?:40|50|60|80|100|120|160|200|240|320|417)x/i.test(url)) return false;
    return true;
  }

  function isPreviewUrl(url, width, height) {
    if (FB_PREVIEW_STP.test(url)) return true;
    const match = url.match(/(?:^|[/_?&=-])(?:p|s)(\d{2,4})x(\d{2,4})(?:[/_&.-]|$)/i);
    if (match) {
      const w = Number.parseInt(match[1], 10);
      const h = Number.parseInt(match[2], 10);
      if (Math.max(w, h) <= 600) return true;
    }
    if (width > 0 && height > 0 && Math.max(width, height) <= 560) return true;
    return false;
  }

  function recordCandidate(fbid, candidate) {
    if (!fbid || !candidate || !isValidFbPhotoUrl(candidate.url)) return;
    const width = Number(candidate.width) || 0;
    const height = Number(candidate.height) || 0;
    const preview = isPreviewUrl(candidate.url, width, height);
    const area = width * height;
    const priority = Number(candidate.priority) || 1;

    const prev = store.byFbid.get(fbid);
    if (!prev) {
      store.byFbid.set(fbid, {
        url: candidate.url,
        width,
        height,
        alt: candidate.alt || '',
        priority,
        isPreview: preview,
      });
      return;
    }

    // Prefer non-preview over preview, then larger area, then higher priority.
    const prevBetter =
      (!prev.isPreview && preview) ||
      (prev.isPreview === preview && (prev.width * prev.height) > area) ||
      (prev.isPreview === preview && (prev.width * prev.height) === area && prev.priority > priority);

    if (!prevBetter) {
      store.byFbid.set(fbid, {
        url: candidate.url,
        width: width || prev.width,
        height: height || prev.height,
        alt: candidate.alt || prev.alt || '',
        priority,
        isPreview: preview,
      });
    } else if (!prev.alt && candidate.alt) {
      prev.alt = candidate.alt;
    }
  }

  function ingestRelayJson(root, inheritedFbid = '') {
    if (!root || typeof root !== 'object') return;
    const stack = [{ node: root, fbid: inheritedFbid, depth: 0 }];
    const seen = new WeakSet();

    while (stack.length > 0) {
      const { node, fbid, depth } = stack.pop();
      if (!node || typeof node !== 'object' || depth > 42) continue;
      if (seen.has(node)) continue;
      seen.add(node);

      if (Array.isArray(node)) {
        for (let i = node.length - 1; i >= 0; i -= 1) {
          const item = node[i];
          if (item && typeof item === 'object') {
            stack.push({ node: item, fbid, depth: depth + 1 });
          }
        }
        continue;
      }

      let currentFbid = fbid;
      const rawId = typeof node.id === 'string' ? node.id : typeof node.fbid === 'string' ? node.fbid : '';
      if (/^\d{8,}$/.test(rawId)) {
        if (
          node.__typename === 'Photo' ||
          node.viewer_image ||
          node.full_image ||
          node.photo_image ||
          node.currMedia ||
          node.image
        ) {
          currentFbid = rawId;
        }
      }

      const alt =
        (typeof node.accessibility_caption === 'string' && node.accessibility_caption) ||
        '';

      const imageFields = [
        ['viewer_image', 6],
        ['full_image', 6],
        ['photo_image', 5],
        ['image', 3],
      ];

      for (const [key, priority] of imageFields) {
        const imgObj = node[key];
        if (imgObj && typeof imgObj === 'object' && typeof imgObj.uri === 'string') {
          if (currentFbid) {
            recordCandidate(currentFbid, {
              url: imgObj.uri,
              width: imgObj.width || 0,
              height: imgObj.height || 0,
              alt,
              priority,
            });
          }
        }
      }

      for (const key of Object.keys(node)) {
        const child = node[key];
        if (child && typeof child === 'object') {
          stack.push({ node: child, fbid: currentFbid, depth: depth + 1 });
        }
      }
    }
  }

  function extractTokensFromDom() {
    try {
      const req = typeof window.require === 'function' ? window.require : null;
      if (req) {
        try {
          const dtsg = req('DTSGInitialData') || req('DTSGInitData');
          if (dtsg?.token) store.tokens.fb_dtsg = dtsg.token;
        } catch { /* ignore */ }
        try {
          const lsd = req('LSD');
          if (lsd?.token) store.tokens.lsd = lsd.token;
        } catch { /* ignore */ }
        try {
          const user = req('CurrentUserInitialData');
          if (user?.USER_ID) store.tokens.userId = String(user.USER_ID);
        } catch { /* ignore */ }
        try {
          const site = req('SiteData');
          if (site?.client_revision) store.tokens.rev = String(site.client_revision);
        } catch { /* ignore */ }
        try {
          const photoParams =
            req('CometPhotoRootContentQuery$Parameters') ||
            req('CometPhotoRootContentQuery_facebookRelayOperation');
          const id = photoParams?.params?.id || photoParams?.id || (typeof photoParams === 'string' ? photoParams : '');
          if (id && /^\d+$/.test(String(id))) {
            store.docIds.set('CometPhotoRootContentQuery', { docId: String(id), variablesSample: null });
          }
        } catch { /* ignore */ }
      }

      const dtsgInput = document.querySelector('input[name="fb_dtsg"]');
      if (dtsgInput?.value && !store.tokens.fb_dtsg) store.tokens.fb_dtsg = dtsgInput.value;
      const lsdInput = document.querySelector('input[name="lsd"]');
      if (lsdInput?.value && !store.tokens.lsd) store.tokens.lsd = lsdInput.value;
      if (!store.tokens.userId) {
        const userMatch = document.cookie.match(/(?:^|;\s*)c_user=(\d+)/);
        if (userMatch) store.tokens.userId = userMatch[1];
      }
    } catch {
      // Ignore token lookup issues.
    }
  }

  function scanDocumentRelayScripts() {
    if (!isFacebook) return;
    extractTokensFromDom();

    const scripts = document.querySelectorAll('script[type="application/json"]');
    for (const script of scripts) {
      if (script.dataset.speParsed === '1') continue;
      const text = script.textContent || '';
      if (!text || text.length < 20) continue;

      if (text.includes('fbcdn.net') || text.includes('viewer_image') || text.includes('Photo')) {
        try {
          const parsed = JSON.parse(text);
          ingestRelayJson(parsed);
          script.dataset.speParsed = '1';
        } catch {
          // Ignore malformed JSON script tags.
        }
      }

      if (!store.tokens.fb_dtsg) {
        const m = text.match(/"DTSGInitialData"\s*,\s*\[\]\s*,\s*\{\s*"token"\s*:\s*"([^"]+)"/);
        if (m) store.tokens.fb_dtsg = m[1];
      }
      if (!store.tokens.lsd) {
        const m = text.match(/"LSD"\s*,\s*\[\]\s*,\s*\{\s*"token"\s*:\s*"([^"]+)"/);
        if (m) store.tokens.lsd = m[1];
      }
    }
  }

  function captureGraphqlRequestMeta(body) {
    if (!body) return;
    try {
      let params = null;
      if (typeof body === 'string') {
        params = new URLSearchParams(body);
      } else if (body instanceof URLSearchParams) {
        params = body;
      } else if (typeof FormData !== 'undefined' && body instanceof FormData) {
        params = new URLSearchParams();
        for (const [k, v] of body.entries()) {
          if (typeof v === 'string') params.append(k, v);
        }
      }
      if (!params) return;

      const fbDtsg = params.get('fb_dtsg');
      if (fbDtsg) store.tokens.fb_dtsg = fbDtsg;
      const lsd = params.get('lsd');
      if (lsd) store.tokens.lsd = lsd;
      const jazoest = params.get('jazoest');
      if (jazoest) store.tokens.jazoest = jazoest;
      const rev = params.get('__rev');
      if (rev) store.tokens.rev = rev;

      const friendly = params.get('fb_api_req_friendly_name') || '';
      const docId = params.get('doc_id') || '';
      const varsRaw = params.get('variables') || '';
      if (friendly && docId && /photo/i.test(friendly)) {
        let variablesSample = null;
        try {
          variablesSample = JSON.parse(varsRaw);
        } catch { /* ignore */ }
        store.docIds.set(friendly, { docId, variablesSample });
      }
    } catch {
      // Ignore request metadata capture failures.
    }
  }

  function parseGraphqlText(text) {
    if (!text || (!text.includes('fbcdn.net') && !text.includes('viewer_image'))) return;
    const lines = text.split('\n');
    for (const line of lines) {
      const clean = line.trim().replace(/^for\s*\(\s*;\s*;\s*\)\s*;\s*/, '');
      if (!clean.startsWith('{')) continue;
      try {
        ingestRelayJson(JSON.parse(clean));
      } catch {
        // Ignore partial chunk lines.
      }
    }
  }

  if (isFacebook) {
    const origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      window.fetch = async function speWrappedFetch(input, init) {
        const url = typeof input === 'string' ? input : input?.url || '';
        if (url.includes('/api/graphql')) {
          captureGraphqlRequestMeta(init?.body);
        }
        const response = await origFetch.apply(this, arguments);
        if (url.includes('/api/graphql')) {
          try {
            response
              .clone()
              .text()
              .then(parseGraphqlText)
              .catch(() => {});
          } catch {
            // Ignore clone errors.
          }
        }
        return response;
      };
    }

    const OrigXhrOpen = XMLHttpRequest.prototype.open;
    const OrigXhrSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function speWrappedOpen(method, url) {
      this.__speUrl = typeof url === 'string' ? url : '';
      return OrigXhrOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function speWrappedSend(body) {
      if (this.__speUrl && this.__speUrl.includes('/api/graphql')) {
        captureGraphqlRequestMeta(body);
        this.addEventListener('load', () => {
          try {
            if (typeof this.responseText === 'string') {
              parseGraphqlText(this.responseText);
            }
          } catch {
            // Ignore responseText read errors.
          }
        });
      }
      return OrigXhrSend.apply(this, arguments);
    };

    scanDocumentRelayScripts();
  }

  function getPhotoQueryConfig() {
    extractTokensFromDom();
    const preferred =
      store.docIds.get('CometPhotoRootContentQuery') ||
      Array.from(store.docIds.entries()).find(([name]) => /photo.*root|photoviewer/i.test(name))?.[1] ||
      null;
    return preferred;
  }

  async function queryPhotoHdViaGraphql(fbid, mediasetToken) {
    resetOnUrlChange();
    const existing = store.byFbid.get(fbid);
    if (existing && !existing.isPreview) {
      return existing;
    }

    const queryCfg = getPhotoQueryConfig();
    if (!queryCfg?.docId || !store.tokens.fb_dtsg) {
      return null;
    }

    const variables = {
      ...(queryCfg.variablesSample || {}),
      nodeID: String(fbid),
      scale: 2,
    };
    if (mediasetToken) {
      variables.mediasetToken = mediasetToken;
    }

    const params = new URLSearchParams();
    params.set('av', store.tokens.userId || '0');
    params.set('__user', store.tokens.userId || '0');
    params.set('__a', '1');
    params.set('fb_dtsg', store.tokens.fb_dtsg);
    if (store.tokens.lsd) params.set('lsd', store.tokens.lsd);
    if (store.tokens.jazoest) params.set('jazoest', store.tokens.jazoest);
    if (store.tokens.rev) params.set('__rev', store.tokens.rev);
    params.set('fb_api_caller_class', 'RelayModern');
    params.set('fb_api_req_friendly_name', 'CometPhotoRootContentQuery');
    params.set('variables', JSON.stringify(variables));
    params.set('doc_id', queryCfg.docId);

    try {
      const res = await fetch('/api/graphql/', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-FB-Friendly-Name': 'CometPhotoRootContentQuery',
        },
        body: params.toString(),
      });
      if (!res.ok) return null;
      const text = await res.text();
      parseGraphqlText(text);
      const resolved = store.byFbid.get(fbid);
      if (resolved && !resolved.isPreview) {
        return resolved;
      }
    } catch {
      return null;
    }
    return null;
  }

  window.addEventListener('message', async (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.__speBridge !== 'to-main') return;

    let result = null;
    try {
      if (msg.action === 'getStatus') {
        resetOnUrlChange();
        scanDocumentRelayScripts();
        const cfg = getPhotoQueryConfig();
        const entries = {};
        for (const [k, v] of store.byFbid.entries()) {
          if (!v.isPreview) entries[k] = v;
        }
        result = {
          byFbid: entries,
          hasGraphqlConfig: Boolean(cfg?.docId && store.tokens.fb_dtsg),
          cachedCount: Object.keys(entries).length,
        };
      } else if (msg.action === 'queryPhotoHd') {
        const candidate = await queryPhotoHdViaGraphql(msg.payload?.fbid, msg.payload?.mediasetToken);
        result = { candidate };
      }
    } catch {
      result = null;
    }

    window.postMessage(
      {
        __speBridge: 'to-isolated',
        id: msg.id,
        result,
      },
      window.location.origin,
    );
  });
})();
