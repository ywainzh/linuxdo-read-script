// ==UserScript==
// @name         LinuxDo 便捷脚本
// @namespace    https://linux.do/
// @version      2.0.12
// @license      MIT
// @description  在 LINUX DO 与 IDC Flare 提供 Base64 选中解码、帖子链接复制与 Obsidian 首帖快照保存功能。
// @author       Fashion
// @match        https://linux.do/*
// @match        https://idcflare.com/*
// @icon         https://cdn3.ldstatic.com/optimized/4X/6/a/6/6a6affc7b1ce8140279e959d32671304db06d5ab_2_180x180.png
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.setClipboard
// @grant        GM.xmlHttpRequest
// @connect      127.0.0.1
// @connect      localhost
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const BASE = location.origin;
  const RETRY_MAX_ATTEMPTS = 3; // 429 最多重试次数（不含首次请求）
  const RETRY_BASE_DELAY = 500; // 无 Retry-After 时的指数退避基础延迟(ms)

  /* ============ 1. 样式 ============ */
  const style = document.createElement('style');
  style.textContent = `
    /* Obsidian 快照操作沿用论坛主题，保持工具按钮视觉一致 */
    .ldp-obsidian-actions{display:inline-flex;align-items:center;gap:6px;flex:none;}
    .ldp-obsidian-save,.ldp-obsidian-copy,.ldp-obsidian-settings{display:inline-flex;align-items:center;
      justify-content:center;width:32px;height:32px;padding:0;border:1px solid var(--primary-low,#e5e7eb);
      border-radius:7px;cursor:pointer;color:var(--primary-medium,#667085);
      background:var(--primary-very-low,#f7f7f8);
      font:600 13px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
      transition:background-color .16s ease,border-color .16s ease,color .16s ease,opacity .16s ease;}
    .ldp-obsidian-save svg,.ldp-obsidian-copy svg,.ldp-obsidian-settings svg{width:16px;height:16px;fill:currentColor;flex:none;}
    .ldp-obsidian-label{display:none;}
    .ldp-obsidian-save:hover,.ldp-obsidian-copy:hover,.ldp-obsidian-settings:hover{color:var(--primary,#1f2937);
      border-color:var(--primary-medium,#9ca3af);background:var(--primary-low,#e9e9e9);}
    .ldp-obsidian-save:disabled,.ldp-obsidian-copy:disabled,.ldp-obsidian-settings:disabled{cursor:wait;opacity:.62;}
    .ldp-obsidian-save:focus-visible,.ldp-obsidian-copy:focus-visible,.ldp-obsidian-settings:focus-visible,
    .ldp-obsidian-dialog button:focus-visible,.ldp-obsidian-dialog input:focus-visible,
    .ldp-obsidian-dialog select:focus-visible{outline:2px solid #2f855a;outline-offset:2px;}
    .ldp-obsidian-page-actions{width:max-content;margin:8px 0 8px auto;}
    .ldp-obsidian-dialog-overlay{position:fixed;inset:0;z-index:2147483640;display:grid;
      place-items:center;padding:20px;background:rgba(10,12,18,.58);backdrop-filter:blur(3px);}
    .ldp-obsidian-dialog{width:min(540px,100%);max-height:calc(100vh - 40px);overflow:auto;
      box-sizing:border-box;padding:22px;border:1px solid var(--primary-low,#e5e7eb);
      border-radius:13px;color:var(--primary,#1f2937);background:var(--secondary,#fff);
      box-shadow:0 22px 70px rgba(0,0,0,.34);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}
    .ldp-obsidian-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;
      gap:16px;margin-bottom:16px;}
    .ldp-obsidian-dialog h2{margin:0;font-size:20px;line-height:1.3;}
    .ldp-obsidian-dialog-subtitle{margin:4px 0 0;color:var(--primary-medium,#667085);font-size:12px;}
    .ldp-obsidian-dialog-close{border:0;background:transparent;color:inherit;cursor:pointer;
      padding:0 4px;font-size:24px;line-height:1;}
    .ldp-obsidian-dialog label{display:block;margin:13px 0 5px;font-weight:650;}
    .ldp-obsidian-dialog input,.ldp-obsidian-dialog select{width:100%;box-sizing:border-box;
      padding:9px 10px;border:1px solid var(--primary-low-mid,#cfd4dc);border-radius:7px;
      color:var(--primary,#1f2937);background:var(--secondary,#fff);font:inherit;}
    .ldp-obsidian-dialog-help{margin:5px 0 0;color:var(--primary-medium,#667085);font-size:12px;}
    .ldp-obsidian-dialog-note{margin:0 0 14px;padding:10px 12px;border-left:3px solid #2f855a;
      border-radius:0 7px 7px 0;background:rgba(47,133,90,.08);font-size:12px;}
    .ldp-obsidian-dialog-status{min-height:21px;margin-top:12px;color:var(--primary-medium,#667085);
      font-size:13px;}
    .ldp-obsidian-dialog-status[data-type="error"]{color:var(--danger,#b42318);}
    .ldp-obsidian-dialog-status[data-type="success"]{color:#15803d;}
    .ldp-obsidian-confirm-icon{display:grid;width:42px;height:42px;margin-bottom:14px;
      place-items:center;border-radius:11px;color:#26734d;background:rgba(47,133,90,.11);
      font-size:24px;font-weight:700;}
    .ldp-obsidian-confirm-copy{margin:8px 0 0;color:var(--primary-medium,#667085);}
    .ldp-obsidian-confirm-path{display:block;margin-top:14px;padding:9px 10px;overflow-wrap:anywhere;
      border:1px solid var(--primary-low,#e5e7eb);border-radius:7px;
      color:var(--primary,#1f2937);background:var(--primary-very-low,#f7f7f8);font-size:12px;}
    .ldp-obsidian-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px;}
    .ldp-obsidian-dialog-actions button,.ldp-obsidian-test{border:0;border-radius:7px;
      padding:8px 12px;cursor:pointer;font:inherit;font-size:13px;font-weight:600;line-height:1.2;}
    .ldp-obsidian-dialog button:disabled{cursor:wait;opacity:.62;}
    .ldp-obsidian-primary{color:#fff;background:#2f855a;}
    .ldp-obsidian-primary:hover{background:#26734d;}
    .ldp-obsidian-secondary,.ldp-obsidian-test{color:var(--primary,#1f2937);
      background:var(--primary-low,#e9eaec);}
    .ldp-obsidian-test{margin-top:10px;}
    .ldp-obsidian-toast{position:fixed;right:20px;bottom:20px;z-index:2147483641;
      max-width:min(460px,calc(100vw - 40px));padding:11px 14px;border-radius:9px;
      color:#fff;background:#24262d;box-shadow:0 10px 32px rgba(0,0,0,.28);
      font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}
    .ldp-obsidian-toast[data-type="success"]{background:#166534;}
    .ldp-obsidian-toast[data-type="error"]{background:#b42318;}
    @media (prefers-reduced-motion:reduce){
      .ldp-obsidian-save,.ldp-obsidian-copy,.ldp-obsidian-settings{transition:none;}
    }
    @media (max-width: 760px){
      .ldp-obsidian-label{display:none;}
      .ldp-obsidian-save{width:32px;padding:0;}
      .ldp-obsidian-page-actions{margin-top:6px;}
      .ldp-obsidian-dialog-overlay{padding:10px;}
      .ldp-obsidian-dialog{max-height:calc(100vh - 20px);padding:18px;}
    }

    /* Base64 解码 */
    .ldp-base64-result{position:relative;margin:8px 0;min-height:42px;
      overflow:hidden;border:none;border-radius:4px;
      background:var(--primary-very-low,#f6f6f6);color:var(--primary,#222);}
    .ldp-base64-result pre{box-sizing:border-box;max-height:420px;min-height:42px;
      margin:0;padding:11px 78px 11px 14px;overflow:auto;border:none;
      border-radius:inherit;background:transparent;color:inherit;
      font-size:13px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere;}
    .ldp-base64-result code{font-family:ui-monospace,SFMono-Regular,Consolas,
      "Liberation Mono",monospace;}
    .ldp-base64-toolbar{position:absolute;top:50%;right:7px;z-index:1;
      display:flex;gap:2px;transform:translateY(-50%);}
    .ldp-base64-toolbar button{display:grid;min-width:28px;width:28px;height:28px;
      place-items:center;padding:5px;border:none;border-radius:4px;cursor:pointer;
      background:transparent;color:var(--primary-medium,#777);
      font:inherit;font-size:18px;line-height:1;box-shadow:none;}
    .ldp-base64-toolbar button:hover{color:var(--primary,#222);
      background:var(--primary-low,#e9e9e9);}
    .ldp-base64-toolbar button:focus-visible{outline:2px solid var(--tertiary,#08c);
      outline-offset:1px;}
    .ldp-base64-toolbar button:disabled{cursor:default;opacity:.65;}
    .ldp-base64-toolbar button.ldp-base64-copy.copied{width:auto;padding-inline:7px;
      font-size:12px;white-space:nowrap;}
    .ldp-base64-toolbar svg{display:block;width:16px;height:16px;fill:currentColor;}
  `;
  document.head.appendChild(style);

  /* 图标 */
  const ICONS = {
    // 下载到 Obsidian
    download: '<path d="M11 3h2v10.17l3.59-3.58L18 11l-6 6-6-6 1.41-1.41L11 13.17V3ZM5 19h14v2H5v-2Z"/>',
    // 设置
    settings: '<path d="M19.4 13a7.8 7.8 0 0 0 .1-1 7.8 7.8 0 0 0-.1-1l2.1-1.6-2-3.4-2.5 1a7.7 7.7 0 0 0-1.7-1L15 3.3h-4L10.6 6a7.7 7.7 0 0 0-1.7 1L6.4 6l-2 3.4L6.5 11a7.8 7.8 0 0 0-.1 1 7.8 7.8 0 0 0 .1 1l-2.1 1.6 2 3.4 2.5-1a7.7 7.7 0 0 0 1.7 1l.4 2.7h4l.4-2.7a7.7 7.7 0 0 0 1.7-1l2.5 1 2-3.4L19.4 13ZM13 15.5A3.5 3.5 0 1 1 13 8a3.5 3.5 0 0 1 0 7.5Z"/>',
    // 复制
    copy: '<path d="M16 1H4a2 2 0 0 0-2 2v12h2V3h12V1Zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H8V7h11v14Z"/>',
  };

  /* ============ 2. 工具 ============ */
  function isElement(node) {
    return node && node.nodeType === Node.ELEMENT_NODE;
  }

  function sleep(ms) {
    if (!(ms > 0)) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function parseRetryAfter(value) {
    if (!value) return null;
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
    const date = Date.parse(value);
    return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
  }

  async function fetchJSON(url, options) {
    const opts = options || {};
    const headers = Object.assign({ 'Accept': 'application/json' }, opts.headers || {});
    const fetchOptions = Object.assign({}, opts, {
      method: 'GET',
      credentials: 'include',
      headers,
    });

    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, fetchOptions);
      if (res.ok) return res.json();
      if (res.status === 429 && attempt < RETRY_MAX_ATTEMPTS) {
        const retryAfter = parseRetryAfter(res.headers.get('Retry-After'));
        const delay = retryAfter === null ? RETRY_BASE_DELAY * Math.pow(2, attempt) : retryAfter;
        await sleep(delay);
        continue;
      }
      const error = new Error('HTTP ' + res.status);
      error.status = res.status;
      error.url = String(url);
      throw error;
    }
  }

  function parseTopicHref(href) {
    if (!href) return null;
    let pathname;
    try { pathname = new URL(href, location.origin).pathname; }
    catch (err) { return null; }
    const parts = pathname.split('/').filter(Boolean);
    if (parts[0] !== 't' || !parts[1]) return null;
    const hasSlug = !/^\d+$/.test(parts[1]);
    const topicPart = hasSlug ? parts[2] : parts[1];
    const postPart = hasSlug ? parts[3] : parts[2];
    if (!topicPart || !/^\d+$/.test(topicPart)) return null;
    return {
      topicId: topicPart,
      targetPostNumber: postPart && /^\d+$/.test(postPart) ? Number(postPart) : null,
    };
  }

  function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      Object.assign(textarea.style, {
        position: 'fixed', left: '-9999px', top: '0', opacity: '0',
      });
      document.body.appendChild(textarea);
      textarea.select();
      try {
        if (!document.execCommand('copy')) throw new Error('copy failed');
        resolve();
      } catch (e) {
        reject(e);
      } finally {
        textarea.remove();
      }
    });
  }

  /* ============ 3. 保存首帖快照到 Obsidian ============ */
  // Markdown 转换与写入流程移植并改编自 zsq 的 MIT 脚本：
  // https://greasyfork.org/zh-CN/scripts/587200-linux-do-%E5%B8%96%E5%AD%90%E4%BF%9D%E5%AD%98%E5%88%B0-obsidian
  const OBSIDIAN_SETTINGS_KEY = 'ldp-obsidian-settings-v1';
  const OBSIDIAN_TOPIC_PATHS_KEY = 'ldp-obsidian-topic-paths-v2';
  const OBSIDIAN_DEFAULT_SETTINGS = {
    mode: 'rest',
    apiUrl: 'http://127.0.0.1:27123',
    apiKey: '',
    vaultName: '',
    baseFolder: '论坛收藏',
  };
  let OBSIDIAN_SAVING = false;
  let OBSIDIAN_SAVE_TEXT = '保存到 Obsidian';
  let CURRENT_OBSIDIAN_DIALOG_CLOSE = null;
  let OBSIDIAN_PAGE_ACTIONS_RAF = 0;
  let CATEGORY_SITE_CACHE = null;

  function getGMMethod(name) {
    if (typeof GM !== 'undefined' && GM && typeof GM[name] === 'function') {
      return GM[name].bind(GM);
    }
    throw new Error('当前脚本管理器不支持所需的 GM.' + name + ' 接口');
  }

  async function loadObsidianSettings() {
    const stored = await getGMMethod('getValue')(OBSIDIAN_SETTINGS_KEY, {});
    const value = stored && typeof stored === 'object' ? stored : {};
    const settings = Object.assign({}, OBSIDIAN_DEFAULT_SETTINGS, value);
    if (settings.mode !== 'rest' && settings.mode !== 'uri') settings.mode = 'rest';
    return settings;
  }

  async function persistObsidianSettings(settings) {
    await getGMMethod('setValue')(OBSIDIAN_SETTINGS_KEY, settings);
  }

  function obsidianErrorMessage(error) {
    if (error && error.name === 'AbortError') return '操作已取消';
    return error instanceof Error ? error.message : String(error || '未知错误');
  }

  function showObsidianToast(message, type, duration) {
    document.querySelectorAll('.ldp-obsidian-toast').forEach((node) => node.remove());
    const toast = document.createElement('div');
    toast.className = 'ldp-obsidian-toast';
    toast.dataset.type = type || 'info';
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), duration || (type === 'error' ? 8000 : 5500));
  }

  function setObsidianSaveState(text, busy) {
    OBSIDIAN_SAVE_TEXT = text;
    OBSIDIAN_SAVING = !!busy;
    document.querySelectorAll('[data-ldp-obsidian-save]').forEach((button) => {
      const label = button.querySelector('.ldp-obsidian-label');
      if (label) label.textContent = text;
      button.disabled = !!busy;
      button.setAttribute('aria-busy', busy ? 'true' : 'false');
    });
    document.querySelectorAll('[data-ldp-obsidian-settings]').forEach((button) => {
      button.disabled = !!busy;
    });
  }

  async function copyTopicUrl(topicId) {
    const topicUrl = `${BASE}/t/${encodeURIComponent(String(topicId))}`;
    try {
      await copyText(topicUrl);
      showObsidianToast('帖子链接已复制', 'success');
    } catch (error) {
      showObsidianToast('复制失败，请检查浏览器剪贴板权限', 'error');
    }
  }

  function createObsidianActionGroup(topicId, extraClass) {
    const group = document.createElement('div');
    group.className = 'ldp-obsidian-actions' + (extraClass ? ` ${extraClass}` : '');
    group.dataset.topicId = String(topicId);
    group.innerHTML = `
      <button type="button" class="ldp-obsidian-save" data-ldp-obsidian-save
        title="将楼主首帖保存为新的 Obsidian 快照" aria-label="保存到 Obsidian">
        <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.download}</svg>
        <span class="ldp-obsidian-label"></span>
      </button>
      <button type="button" class="ldp-obsidian-copy" data-ldp-obsidian-copy
        title="复制帖子链接" aria-label="复制帖子链接">
        <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.copy}</svg>
      </button>
      <button type="button" class="ldp-obsidian-settings" data-ldp-obsidian-settings
        title="设置 Obsidian 连接" aria-label="设置 Obsidian 连接">
        <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.settings}</svg>
      </button>`;
    const saveButton = group.querySelector('[data-ldp-obsidian-save]');
    const copyButton = group.querySelector('[data-ldp-obsidian-copy]');
    const settingsButton = group.querySelector('[data-ldp-obsidian-settings]');
    saveButton.querySelector('.ldp-obsidian-label').textContent = OBSIDIAN_SAVE_TEXT;
    saveButton.disabled = OBSIDIAN_SAVING;
    saveButton.setAttribute('aria-busy', OBSIDIAN_SAVING ? 'true' : 'false');
    settingsButton.disabled = OBSIDIAN_SAVING;
    saveButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      saveTopicToObsidian(topicId);
    });
    copyButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      copyTopicUrl(topicId);
    });
    settingsButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      showObsidianSettings();
    });
    return group;
  }

  function validateObsidianApiUrl(value) {
    let url;
    try { url = new URL(String(value || '').trim()); }
    catch (error) { throw new Error('REST API 地址格式不正确'); }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('REST API 只支持 HTTP 或 HTTPS');
    }
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
      throw new Error('为保护 API Key，REST API 地址只允许 localhost 或 127.0.0.1');
    }
    if (url.username || url.password || url.search || url.hash) {
      throw new Error('REST API 地址不能包含账号、查询参数或锚点');
    }
    return url.origin;
  }

  function obsidianGMRequest(options) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (handler) => (value) => {
        if (settled) return;
        settled = true;
        handler(value);
      };
      const onResolve = finish(resolve);
      const onReject = finish(reject);
      const requestOptions = Object.assign({}, options, {
        timeout: 20000,
        onload: onResolve,
        onerror: () => onReject(new Error('无法连接 Obsidian Local REST API')),
        ontimeout: () => onReject(new Error('连接 Obsidian Local REST API 超时')),
        onabort: () => onReject(new Error('Obsidian 请求已取消')),
      });
      try {
        const request = getGMMethod('xmlHttpRequest')(requestOptions);
        if (request && typeof request.then === 'function') request.then(onResolve, onReject);
      } catch (error) {
        onReject(error);
      }
    });
  }

  async function testObsidianRest(apiUrl, apiKey) {
    const origin = validateObsidianApiUrl(apiUrl);
    if (!String(apiKey || '').trim()) throw new Error('请先填写 Local REST API Key');
    const response = await obsidianGMRequest({
      method: 'GET',
      url: origin + '/',
      headers: { Authorization: `Bearer ${String(apiKey).trim()}` },
    });
    if (response.status < 200 || response.status >= 300) {
      throw new Error('服务响应异常：HTTP ' + response.status);
    }
  }

  async function saveObsidianWithRest(markdown, vaultPath, settings) {
    const origin = validateObsidianApiUrl(settings.apiUrl);
    const apiKey = String(settings.apiKey || '').trim();
    if (!apiKey) throw new Error('请先填写 Local REST API Key');
    const encodedPath = vaultPath.split('/').map(encodeURIComponent).join('/');
    const response = await obsidianGMRequest({
      method: 'PUT',
      url: `${origin}/vault/${encodedPath}`,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'text/markdown; charset=utf-8',
      },
      data: markdown,
    });
    if (response.status < 200 || response.status >= 300) {
      throw new Error('Obsidian 写入失败：HTTP ' + response.status);
    }
  }

  async function inspectObsidianRestPath(settings, vaultPath, topicId) {
    const origin = validateObsidianApiUrl(settings.apiUrl);
    const apiKey = String(settings.apiKey || '').trim();
    if (!apiKey) throw new Error('请先填写 Local REST API Key');
    const encodedPath = vaultPath.split('/').map(encodeURIComponent).join('/');
    const response = await obsidianGMRequest({
      method: 'GET',
      url: `${origin}/vault/${encodedPath}`,
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (response.status === 404) return 'available';
    if (response.status < 200 || response.status >= 300) {
      throw new Error('检查 Obsidian 笔记失败：HTTP ' + response.status);
    }
    const content = String(response.responseText || '');
    const escapedTopicId = String(topicId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isSameTopic = new RegExp(`(?:\\*\\*帖子 ID\\*\\*：|topic_id:\\s*)${escapedTopicId}(?:\\s|$)`).test(content);
    return isSameTopic ? 'same-topic' : 'occupied';
  }

  async function saveObsidianWithUri(markdown, vaultPath, settings, overwrite) {
    await getGMMethod('setClipboard')(markdown, 'text');
    const params = new URLSearchParams();
    const vaultName = String(settings.vaultName || '').trim();
    if (vaultName) params.set('vault', vaultName);
    params.set('file', vaultPath);
    params.set('clipboard', 'true');
    if (overwrite) params.set('overwrite', 'true');
    const link = document.createElement('a');
    link.href = `obsidian://new?${params.toString()}`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function showObsidianSettings() {
    if (CURRENT_OBSIDIAN_DIALOG_CLOSE) CURRENT_OBSIDIAN_DIALOG_CLOSE(false);
    const settings = await loadObsidianSettings();
    const returnFocus = document.activeElement;
    return new Promise((resolve) => {
      let closed = false;
      const overlay = document.createElement('div');
      overlay.className = 'ldp-obsidian-dialog-overlay';
      overlay.innerHTML = `
        <form class="ldp-obsidian-dialog" role="dialog" aria-modal="true" aria-labelledby="ldp-obsidian-dialog-title">
          <div class="ldp-obsidian-dialog-head">
            <div>
              <h2 id="ldp-obsidian-dialog-title">保存到 Obsidian</h2>
              <p class="ldp-obsidian-dialog-subtitle">同一帖子再次保存时更新原笔记，不创建重复文件</p>
            </div>
            <button type="button" class="ldp-obsidian-dialog-close" title="关闭" aria-label="关闭设置">×</button>
          </div>
          <p class="ldp-obsidian-dialog-note">REST 模式不会切换窗口，但需要 Obsidian 正在运行并启用 Local REST API；URI 模式无需插件，会打开 Obsidian 并使用剪贴板。</p>
          <label for="ldp-obsidian-mode">写入方式</label>
          <select id="ldp-obsidian-mode">
            <option value="rest">直接写入 Vault（推荐）</option>
            <option value="uri">Obsidian URI（会打开 Obsidian）</option>
          </select>
          <div data-ldp-rest-fields>
            <label for="ldp-obsidian-api-url">Local REST API 地址</label>
            <input id="ldp-obsidian-api-url" type="url" inputmode="url" autocomplete="off">
            <label for="ldp-obsidian-api-key">API Key</label>
            <input id="ldp-obsidian-api-key" type="password" autocomplete="off">
            <p class="ldp-obsidian-dialog-help">Key 只保存在油猴私有存储，并且只能发送到本机地址。</p>
            <button type="button" class="ldp-obsidian-test">测试连接</button>
          </div>
          <div data-ldp-uri-fields>
            <label for="ldp-obsidian-vault">Vault 名称</label>
            <input id="ldp-obsidian-vault" type="text" placeholder="留空则使用当前 Vault">
            <p class="ldp-obsidian-dialog-help">保存时会复制 Markdown，并调用 obsidian://new。</p>
          </div>
          <label for="ldp-obsidian-folder">基础目录</label>
          <input id="ldp-obsidian-folder" type="text" placeholder="论坛收藏">
          <p class="ldp-obsidian-dialog-help">实际路径会自动追加站点和帖子标题；同一帖子始终复用原路径。</p>
          <div class="ldp-obsidian-dialog-status" aria-live="polite"></div>
          <div class="ldp-obsidian-dialog-actions">
            <button type="button" class="ldp-obsidian-secondary" data-action="cancel">取消</button>
            <button type="submit" class="ldp-obsidian-primary">保存设置</button>
          </div>
        </form>`;
      document.body.appendChild(overlay);
      const form = overlay.querySelector('form');
      const modeInput = overlay.querySelector('#ldp-obsidian-mode');
      const apiUrlInput = overlay.querySelector('#ldp-obsidian-api-url');
      const apiKeyInput = overlay.querySelector('#ldp-obsidian-api-key');
      const vaultInput = overlay.querySelector('#ldp-obsidian-vault');
      const folderInput = overlay.querySelector('#ldp-obsidian-folder');
      const restFields = overlay.querySelector('[data-ldp-rest-fields]');
      const uriFields = overlay.querySelector('[data-ldp-uri-fields]');
      const status = overlay.querySelector('.ldp-obsidian-dialog-status');
      const testButton = overlay.querySelector('.ldp-obsidian-test');
      modeInput.value = settings.mode;
      apiUrlInput.value = settings.apiUrl;
      apiKeyInput.value = settings.apiKey;
      vaultInput.value = settings.vaultName;
      folderInput.value = settings.baseFolder;

      function updateModeFields() {
        restFields.hidden = modeInput.value !== 'rest';
        uriFields.hidden = modeInput.value !== 'uri';
      }
      function setStatus(message, type) {
        status.textContent = message || '';
        status.dataset.type = type || 'info';
      }
      function close(result) {
        if (closed) return;
        closed = true;
        overlay.remove();
        document.removeEventListener('keydown', onKeyDown, true);
        if (CURRENT_OBSIDIAN_DIALOG_CLOSE === close) CURRENT_OBSIDIAN_DIALOG_CLOSE = null;
        if (returnFocus && returnFocus.isConnected && typeof returnFocus.focus === 'function') {
          returnFocus.focus({ preventScroll: true });
        }
        resolve(result);
      }
      function onKeyDown(event) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        close(false);
      }
      CURRENT_OBSIDIAN_DIALOG_CLOSE = close;
      modeInput.addEventListener('change', updateModeFields);
      updateModeFields();
      overlay.querySelector('.ldp-obsidian-dialog-close').addEventListener('click', () => close(false));
      overlay.querySelector('[data-action="cancel"]').addEventListener('click', () => close(false));
      overlay.addEventListener('click', (event) => { if (event.target === overlay) close(false); });
      document.addEventListener('keydown', onKeyDown, true);
      testButton.addEventListener('click', async () => {
        testButton.disabled = true;
        setStatus('正在测试连接…');
        try {
          await testObsidianRest(apiUrlInput.value, apiKeyInput.value);
          setStatus('服务连接成功。', 'success');
        } catch (error) {
          setStatus(obsidianErrorMessage(error), 'error');
        } finally {
          testButton.disabled = false;
        }
      });
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
          const nextSettings = {
            mode: modeInput.value,
            apiUrl: apiUrlInput.value.trim(),
            apiKey: apiKeyInput.value.trim(),
            vaultName: vaultInput.value.trim(),
            baseFolder: folderInput.value.trim() || OBSIDIAN_DEFAULT_SETTINGS.baseFolder,
          };
          if (nextSettings.mode === 'rest') {
            nextSettings.apiUrl = validateObsidianApiUrl(nextSettings.apiUrl);
            if (!nextSettings.apiKey) throw new Error('请填写 Local REST API Key');
          }
          await persistObsidianSettings(nextSettings);
          close(true);
        } catch (error) {
          setStatus(obsidianErrorMessage(error), 'error');
        }
      });
      modeInput.focus({ preventScroll: true });
    });
  }

  function confirmObsidianUpdate(vaultPath) {
    if (CURRENT_OBSIDIAN_DIALOG_CLOSE) CURRENT_OBSIDIAN_DIALOG_CLOSE(false);
    const returnFocus = document.activeElement;
    return new Promise((resolve) => {
      let closed = false;
      const overlay = document.createElement('div');
      overlay.className = 'ldp-obsidian-dialog-overlay';
      overlay.innerHTML = `
        <div class="ldp-obsidian-dialog ldp-obsidian-confirm" role="dialog" aria-modal="true"
          aria-labelledby="ldp-obsidian-confirm-title">
          <div class="ldp-obsidian-confirm-icon" aria-hidden="true">↻</div>
          <h2 id="ldp-obsidian-confirm-title">检测到已保存的帖子</h2>
          <p class="ldp-obsidian-confirm-copy">此帖子已经保存到 Obsidian。继续后会更新原笔记，不会创建重复文件。</p>
          <code class="ldp-obsidian-confirm-path"></code>
          <div class="ldp-obsidian-dialog-actions">
            <button type="button" class="ldp-obsidian-secondary" data-action="cancel">取消</button>
            <button type="button" class="ldp-obsidian-primary" data-action="update">更新原笔记</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      overlay.querySelector('.ldp-obsidian-confirm-path').textContent = vaultPath;
      const updateButton = overlay.querySelector('[data-action="update"]');

      function close(result) {
        if (closed) return;
        closed = true;
        overlay.remove();
        document.removeEventListener('keydown', onKeyDown, true);
        if (CURRENT_OBSIDIAN_DIALOG_CLOSE === close) CURRENT_OBSIDIAN_DIALOG_CLOSE = null;
        if (returnFocus && returnFocus.isConnected && typeof returnFocus.focus === 'function') {
          returnFocus.focus({ preventScroll: true });
        }
        resolve(result);
      }
      function onKeyDown(event) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        close(false);
      }
      CURRENT_OBSIDIAN_DIALOG_CLOSE = close;
      overlay.querySelector('[data-action="cancel"]').addEventListener('click', () => close(false));
      updateButton.addEventListener('click', () => close(true));
      overlay.addEventListener('click', (event) => { if (event.target === overlay) close(false); });
      document.addEventListener('keydown', onKeyDown, true);
      updateButton.focus({ preventScroll: true });
    });
  }

  function makeObsidianAbsoluteUrl(value) {
    if (!value || /^(?:#|data:|mailto:|obsidian:)/i.test(value)) return value;
    try { return new URL(value, BASE + '/').href; }
    catch (error) { return value; }
  }

  function normalizeObsidianCodeLanguage(language, value) {
    const normalized = String(language || '').toLowerCase();
    if (normalized && normalized !== 'auto') return normalized;
    if (/\b(?:irm|invoke-restmethod)\b|\|\s*iex\b|\$env:/i.test(value)) return 'powershell';
    if (/^\s*(?:#!.*\b(?:bash|sh)|(?:sudo\s+)?(?:bash|sh|curl|wget)\b)/im.test(value)) return 'bash';
    const trimmed = String(value || '').trim();
    if (trimmed && /^[\[{]/.test(trimmed)) {
      try { JSON.parse(trimmed); return 'json'; }
      catch (error) { /* 继续按纯文本处理 */ }
    }
    return 'text';
  }

  function quoteObsidianMarkdown(markdown, prefix) {
    const actualPrefix = prefix || '> ';
    return String(markdown || '').split('\n')
        .map((line) => line ? actualPrefix + line : actualPrefix.trimEnd()).join('\n');
  }

  function cookedHtmlToObsidianMarkdown(cooked) {
    const container = document.createElement('div');
    container.innerHTML = cooked || '';
    container.querySelectorAll('script,style,iframe,object,embed,form,button,.lightbox-wrapper .meta')
        .forEach((node) => node.remove());
    container.querySelectorAll('img.emoji').forEach((image) => {
      image.replaceWith(document.createTextNode(image.getAttribute('alt') || ''));
    });
    container.querySelectorAll('a.anchor').forEach((anchor) => anchor.remove());
    const codeBlocks = new Map();
    let codeBlockIndex = 0;

    function renderChildren(element) {
      return Array.from(element.childNodes).map((node) => renderNode(node)).join('');
    }
    function renderList(element, ordered) {
      const items = Array.from(element.children).filter((child) => child.tagName === 'LI');
      return items.map((item, index) => {
        const nestedLists = Array.from(item.children).filter((child) => child.tagName === 'UL' || child.tagName === 'OL');
        const body = Array.from(item.childNodes).filter((node) => !nestedLists.includes(node))
            .map((node) => renderNode(node)).join('').trim().replace(/\n{2,}/g, '\n');
        const marker = ordered ? `${index + 1}. ` : '- ';
        const renderedBody = body.split('\n')
            .map((line, lineIndex) => lineIndex === 0 ? marker + line : '  ' + line).join('\n');
        const renderedNested = nestedLists.map((nested) => renderNode(nested).trim()).filter(Boolean)
            .map((nested) => nested.split('\n').map((line) => '  ' + line).join('\n')).join('\n');
        return [renderedBody, renderedNested].filter(Boolean).join('\n');
      }).join('\n') + '\n\n';
    }
    function renderTable(element) {
      const rows = Array.from(element.rows || []);
      if (!rows.length) return '';
      const values = rows.map((row) => Array.from(row.cells).map((cell) => renderChildren(cell)
          .trim().replace(/\|/g, '\\|').replace(/\s*\n+\s*/g, ' / ')));
      const width = Math.max(...values.map((row) => row.length));
      const normalized = values.map((row) => row.concat(Array.from({ length: width - row.length }, () => '')));
      return [
        `| ${normalized[0].join(' | ')} |`,
        `| ${Array.from({ length: width }, () => '---').join(' | ')} |`,
        ...normalized.slice(1).map((row) => `| ${row.join(' | ')} |`),
        '',
      ].join('\n');
    }
    function renderNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return String(node.nodeValue || '').replace(/[\t\r\n ]+/g, ' ');
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const element = node;
      const tag = element.tagName;
      const body = () => renderChildren(element).trim();
      if (tag === 'BR') return '\n';
      if (/^H[1-6]$/.test(tag)) return `${'#'.repeat(Math.min(Number(tag.slice(1)) + 2, 6))} ${body()}\n\n`;
      if (['P', 'DIV', 'SECTION', 'ARTICLE', 'FIGURE', 'FIGCAPTION'].includes(tag)) {
        const content = body();
        return content ? content + '\n\n' : '';
      }
      if (tag === 'STRONG' || tag === 'B') return `**${body()}**`;
      if (tag === 'EM' || tag === 'I') return `*${body()}*`;
      if (tag === 'DEL' || tag === 'S' || tag === 'STRIKE') return `~~${body()}~~`;
      if (tag === 'MARK') return `==${body()}==`;
      if (tag === 'A') {
        const href = makeObsidianAbsoluteUrl(element.getAttribute('href') || '');
        const label = body() || href;
        return href ? `[${label}](${href})` : label;
      }
      if (tag === 'IMG') {
        const source = element.getAttribute('data-orig-src') || element.getAttribute('data-large-uri')
            || element.getAttribute('data-src') || element.getAttribute('src');
        if (!source) return element.getAttribute('alt') || '';
        const alt = String(element.getAttribute('alt') || '图片').replace(/[\[\]]/g, '');
        return `![${alt}](<${makeObsidianAbsoluteUrl(source)}>)`;
      }
      if (tag === 'PRE') {
        const code = element.querySelector('code');
        const value = String((code && code.textContent) || element.textContent || '').replace(/^\n|\n$/g, '');
        const className = (code && code.className) || element.className || '';
        const match = className.match(/(?:lang(?:uage)?-)([\w+-]+)/i);
        const language = match && match[1];
        const runs = Array.from(value.matchAll(/`+/g), (item) => item[0].length + 1);
        const fence = '`'.repeat(Math.max(3, ...runs));
        const token = `LDP_OBSIDIAN_CODE_${codeBlockIndex}_PLACEHOLDER`;
        codeBlockIndex += 1;
        codeBlocks.set(token, `${fence}${normalizeObsidianCodeLanguage(language, value)}\n${value}\n${fence}`);
        return `\n\n${token}\n\n`;
      }
      if (tag === 'CODE') {
        const value = element.textContent || '';
        const runs = Array.from(value.matchAll(/`+/g), (item) => item[0].length + 1);
        const fence = '`'.repeat(Math.max(1, ...runs));
        return `${fence}${value}${fence}`;
      }
      if (tag === 'ASIDE' && element.classList.contains('quote')) {
        const titleElement = element.querySelector('.quote-title__text-content a')
            || element.querySelector('.title a') || element.querySelector('.title');
        const title = String((titleElement && titleElement.textContent) || '引用').replace(/\s+/g, ' ').trim();
        const quoted = element.querySelector('blockquote');
        const content = quoted ? renderChildren(quoted).trim() : body();
        return [`> [!quote] ${title}`, quoteObsidianMarkdown(content), ''].join('\n') + '\n';
      }
      if (tag === 'BLOCKQUOTE') return quoteObsidianMarkdown(body()) + '\n\n';
      if (tag === 'UL') return renderList(element, false);
      if (tag === 'OL') return renderList(element, true);
      if (tag === 'TABLE') return renderTable(element);
      if (tag === 'HR') return '\n---\n\n';
      if (tag === 'KBD') return `\`${element.textContent || ''}\``;
      return renderChildren(element);
    }

    let markdown = renderChildren(container).replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n')
        .replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    for (const [token, codeBlock] of codeBlocks) markdown = markdown.replace(token, codeBlock);
    return markdown;
  }

  function formatObsidianDateTime(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return String(value || '');
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      second: '2-digit', hour12: false,
    }).format(date).replaceAll('/', '-');
  }

  function sanitizeObsidianPathSegment(value, fallback) {
    const sanitized = String(value || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
        .replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').replace(/[. ]+$/g, '').trim();
    return (sanitized || fallback || '').slice(0, 90);
  }

  function obsidianSiteInfo() {
    if (location.hostname === 'idcflare.com') {
      return { directory: 'IDC Flare', source: 'idcflare.com', tag: 'idc-flare' };
    }
    return { directory: 'LINUX DO', source: 'linux.do', tag: 'linux-do' };
  }

  async function getObsidianCategoryName(topic) {
    const direct = String((topic.category && topic.category.name) || topic.category_name || '').trim();
    if (direct) return direct;
    if (!topic.category_id) return '未分类';
    try {
      if (!CATEGORY_SITE_CACHE) {
        CATEGORY_SITE_CACHE = await fetchJSON(`${BASE}/site.json`, { cache: 'force-cache' });
      }
      const categories = CATEGORY_SITE_CACHE.categories || [];
      const category = categories.find((item) => Number(item.id) === Number(topic.category_id));
      return String((category && category.name) || '').trim() || '未分类';
    } catch (error) {
      return '未分类';
    }
  }

  async function loadObsidianTopic(topicId) {
    const topic = await fetchJSON(`${BASE}/t/${topicId}.json`, { cache: 'no-store' });
    let firstPost = ((topic.post_stream && topic.post_stream.posts) || [])
        .find((post) => Number(post.post_number) === 1);
    if (!firstPost) {
      const anchor = await fetchJSON(`${BASE}/t/${topicId}.json?post_number=1`, { cache: 'no-store' });
      firstPost = ((anchor.post_stream && anchor.post_stream.posts) || [])
          .find((post) => Number(post.post_number) === 1);
    }
    if (!firstPost || !firstPost.cooked) throw new Error('没有读取到楼主首帖，可能是帖子权限不足');
    topic._obsidianFirstPost = firstPost;
    topic._obsidianCategoryName = await getObsidianCategoryName(topic);
    return topic;
  }

  function buildObsidianVaultPath(settings, topic, duplicateIndex) {
    const baseSegments = String(settings.baseFolder || OBSIDIAN_DEFAULT_SETTINGS.baseFolder).split('/')
        .map((segment) => sanitizeObsidianPathSegment(segment, '')).filter(Boolean);
    const site = obsidianSiteInfo();
    const title = sanitizeObsidianPathSegment(topic.title, '未命名主题');
    const suffix = duplicateIndex > 1 ? `-${duplicateIndex}` : '';
    const filename = `${title}${suffix}.md`;
    return baseSegments.concat(site.directory, filename).join('/');
  }

  async function resolveObsidianVaultTarget(settings, topic) {
    const stored = await getGMMethod('getValue')(OBSIDIAN_TOPIC_PATHS_KEY, {});
    const topicPaths = stored && typeof stored === 'object' ? stored : {};
    const baseFolderKey = String(settings.baseFolder || OBSIDIAN_DEFAULT_SETTINGS.baseFolder).split('/')
        .map((segment) => sanitizeObsidianPathSegment(segment, '')).filter(Boolean).join('/');
    const site = obsidianSiteInfo();
    const key = `${site.source}|${baseFolderKey}|${topic.id}`;
    if (typeof topicPaths[key] === 'string' && topicPaths[key]) {
      return { key, path: topicPaths[key], topicPaths, isUpdate: true, shouldRemember: false };
    }

    const occupiedPaths = new Set(Object.values(topicPaths).filter((value) => typeof value === 'string'));
    let duplicateIndex = 1;
    let path = buildObsidianVaultPath(settings, topic, duplicateIndex);
    while (true) {
      if (!occupiedPaths.has(path) && settings.mode === 'rest') {
        const pathState = await inspectObsidianRestPath(settings, path, topic.id);
        if (pathState === 'same-topic') {
          return { key, path, topicPaths, isUpdate: true, shouldRemember: true };
        }
        if (pathState === 'available') break;
      } else if (!occupiedPaths.has(path)) {
        break;
      }
      duplicateIndex += 1;
      path = buildObsidianVaultPath(settings, topic, duplicateIndex);
    }
    return { key, path, topicPaths, isUpdate: false, shouldRemember: true };
  }

  async function rememberObsidianVaultTarget(target) {
    if (!target.shouldRemember) return;
    target.topicPaths[target.key] = target.path;
    await getGMMethod('setValue')(OBSIDIAN_TOPIC_PATHS_KEY, target.topicPaths);
  }

  function buildObsidianMarkdown(topic, snapshotDate) {
    const firstPost = topic._obsidianFirstPost;
    const site = obsidianSiteInfo();
    const sourceUrl = `${BASE}/t/${topic.slug || 'topic'}/${topic.id}`;
    const sourceTags = Array.isArray(topic.tags)
      ? topic.tags.map((tag) => typeof tag === 'string' ? tag : tag && tag.name).filter(Boolean)
      : [];
    const tags = Array.from(new Set([site.tag].concat(sourceTags)));
    const author = firstPost.username || firstPost.display_username || 'unknown';
    const tagLine = tags.map((tag) => {
      const normalized = String(tag || '').trim().replace(/^#+/, '').replace(/\s+/g, '-');
      return normalized ? `#${normalized}` : '';
    }).filter(Boolean).join(' ');
    const body = cookedHtmlToObsidianMarkdown(firstPost.cooked);
    const information = [
      '> [!info] 帖子信息',
      `> - **原帖链接**：[打开原帖](${sourceUrl})`,
      `> - **站点**：${site.directory}`,
      `> - **帖子 ID**：${topic.id}`,
      `> - **分类**：${topic._obsidianCategoryName || '未分类'}`,
      `> - **楼主**：@${author}`,
      `> - **发布时间**：${formatObsidianDateTime(firstPost.created_at || topic.created_at)}`,
      `> - **更新时间**：${formatObsidianDateTime(firstPost.updated_at || firstPost.created_at)}`,
      `> - **保存时间**：${formatObsidianDateTime(snapshotDate.toISOString())}`,
    ].join('\n');
    return [information, '', `**标签**： ${tagLine}`, '', '## 主帖', '', body, '',
      `— [返回原帖](${sourceUrl})`, ''].join('\n');
  }

  async function saveTopicToObsidian(topicId) {
    if (OBSIDIAN_SAVING) return;
    setObsidianSaveState('准备中…', true);
    try {
      let settings = await loadObsidianSettings();
      if (settings.mode === 'rest' && !String(settings.apiKey || '').trim()) {
        setObsidianSaveState('等待配置…', true);
        const configured = await showObsidianSettings();
        if (!configured) return;
        settings = await loadObsidianSettings();
      }
      setObsidianSaveState('读取首帖…', true);
      const topic = await loadObsidianTopic(topicId);
      setObsidianSaveState('转换 Markdown…', true);
      const snapshotDate = new Date();
      const markdown = buildObsidianMarkdown(topic, snapshotDate);
      const vaultTarget = await resolveObsidianVaultTarget(settings, topic);
      const vaultPath = vaultTarget.path;
      if (vaultTarget.isUpdate) {
        setObsidianSaveState('等待确认…', true);
        const shouldUpdate = await confirmObsidianUpdate(vaultPath);
        if (!shouldUpdate) {
          showObsidianToast('已取消更新 Obsidian 笔记', 'info');
          return;
        }
      }
      if (settings.mode === 'rest') {
        setObsidianSaveState('写入 Obsidian…', true);
        await saveObsidianWithRest(markdown, vaultPath, settings);
        await rememberObsidianVaultTarget(vaultTarget);
        showObsidianToast(`${vaultTarget.isUpdate ? '已更新' : '已保存'} Obsidian 笔记：${vaultPath}`, 'success');
      } else {
        setObsidianSaveState('打开 Obsidian…', true);
        await saveObsidianWithUri(markdown, vaultPath, settings, vaultTarget.isUpdate);
        await rememberObsidianVaultTarget(vaultTarget);
        showObsidianToast(`Markdown 已复制，正在${vaultTarget.isUpdate ? '更新' : '创建'} Obsidian 笔记：${vaultPath}`, 'success');
      }
    } catch (error) {
      showObsidianToast(obsidianErrorMessage(error), 'error');
    } finally {
      setObsidianSaveState('保存到 Obsidian', false);
    }
  }

  function syncObsidianPageActions() {
    const parsed = parseTopicHref(location.href);
    const existing = document.querySelector('.ldp-obsidian-page-actions');
    if (!parsed) {
      if (existing) existing.remove();
      return;
    }
    const title = document.querySelector('#topic-title h1, #topic-title .fancy-title, .topic-title h1');
    if (!title) return;
    const host = title.closest('.title-wrapper') || title.parentElement;
    if (!host) return;
    if (existing && existing.parentElement === host && existing.dataset.topicId === String(parsed.topicId)) return;
    if (existing) existing.remove();
    host.appendChild(createObsidianActionGroup(parsed.topicId, 'ldp-obsidian-page-actions'));
  }

  function scheduleObsidianPageActions() {
    if (OBSIDIAN_PAGE_ACTIONS_RAF) return;
    OBSIDIAN_PAGE_ACTIONS_RAF = requestAnimationFrame(() => {
      OBSIDIAN_PAGE_ACTIONS_RAF = 0;
      syncObsidianPageActions();
    });
  }

  function startObsidianPageActions() {
    scheduleObsidianPageActions();
    const observer = new MutationObserver(scheduleObsidianPageActions);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('popstate', scheduleObsidianPageActions);
    window.addEventListener('hashchange', scheduleObsidianPageActions);
  }

  /* ============ 4. Base64 解码 ============ */
  function decodeBase64ToUnicode(raw) {
    const normalized = String(raw || '').trim().replace(/\s+/g, '');
    if (!normalized) return null;
    try {
      const binary = atob(normalized);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    } catch (e) {
      return null;
    }
  }

  function createDecodedBlock(decodedText) {
    const wrapper = document.createElement('div');
    wrapper.className = 'md-codeblock ldp-base64-result';
    wrapper.setAttribute('data-base64-decoded', 'true');

    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = decodedText;
    pre.appendChild(code);

    const toolbar = document.createElement('div');
    toolbar.className = 'codeblock-button-wrapper ldp-base64-toolbar';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn nohighlight btn-flat ldp-base64-copy';
    const copyIcon = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.copy}</svg>`;
    copyBtn.innerHTML = copyIcon;
    copyBtn.title = '复制解码文本';
    copyBtn.setAttribute('aria-label', '复制解码文本');
    copyBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      copyBtn.disabled = true;
      try {
        await copyText(decodedText);
        copyBtn.textContent = '已复制';
        copyBtn.classList.add('copied');
        copyBtn.title = '已复制';
        setTimeout(() => {
          if (!copyBtn.isConnected) return;
          copyBtn.innerHTML = copyIcon;
          copyBtn.classList.remove('copied');
          copyBtn.title = '复制解码文本';
          copyBtn.disabled = false;
        }, 2000);
      } catch (err) {
        copyBtn.disabled = false;
        alert('复制失败，请手动复制');
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn nohighlight btn-flat ldp-base64-close';
    closeBtn.textContent = '×';
    closeBtn.title = '关闭';
    closeBtn.setAttribute('aria-label', '关闭解码结果');
    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      wrapper.remove();
    });

    toolbar.append(copyBtn, closeBtn);
    wrapper.append(pre, toolbar);
    return wrapper;
  }

  function insertDecodedBlock(decodedText, range) {
    if (!range || !range.commonAncestorContainer || !range.commonAncestorContainer.isConnected) return null;
    const wrapper = createDecodedBlock(decodedText);
    const endEl = isElement(range.endContainer) ? range.endContainer : range.endContainer.parentElement;
    const contentRoot = endEl && endEl.closest('.topic-post .cooked, article .cooked');
    const block = endEl && endEl.closest('p, pre, blockquote');

    if (contentRoot && block && contentRoot.contains(block)) {
      block.insertAdjacentElement('afterend', wrapper);
    } else if (contentRoot) {
      let anchor = endEl;
      while (anchor && anchor.parentElement && anchor.parentElement !== contentRoot) {
        anchor = anchor.parentElement;
      }
      if (anchor && anchor.parentElement === contentRoot) {
        if (anchor.tagName === 'LI') anchor.appendChild(wrapper);
        else anchor.insertAdjacentElement('afterend', wrapper);
      } else {
        contentRoot.appendChild(wrapper);
      }
    } else {
      const insertionRange = range.cloneRange();
      insertionRange.collapse(false);
      insertionRange.insertNode(wrapper);
    }

    const selection = window.getSelection();
    if (selection) selection.removeAllRanges();
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return wrapper;
  }

  function getSelectionSnapshot() {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || selection.isCollapsed) return null;
    const raw = selection.toString().trim();
    if (!raw) return null;
    const range = selection.getRangeAt(0);
    return { raw, range: range.cloneRange() };
  }

  function decodeSelectionSnapshot(snapshot) {
    if (!snapshot) {
      alert('请先选中一段 Base64 文本');
      return false;
    }
    const decoded = decodeBase64ToUnicode(snapshot.raw);
    if (decoded === null) {
      alert('解码失败，请确认内容是有效的 Base64 编码');
      return false;
    }
    return !!insertDecodedBlock(decoded, snapshot.range);
  }

  function addBase64DecodeButton(menu) {
    if (!menu) return;
    const existingButton = Array.from(menu.querySelectorAll('button')).find((button) =>
      button.classList.contains('ldp-base64-decode-btn') ||
      button.title === 'Base64 解码' ||
      (button.querySelector('.d-button-label') || {}).textContent === 'Base64解码'
    );
    if (existingButton) {
      menu.dataset.base64DecodeAdded = 'true';
      return;
    }
    const buttons = menu.querySelector('.quote-button .buttons') || menu.querySelector('.buttons');
    if (!buttons) return;

    menu.dataset.base64DecodeAdded = 'true';
    const decodeBtn = document.createElement('button');
    decodeBtn.type = 'button';
    decodeBtn.className = 'btn btn-icon-text btn-flat ldp-base64-decode-btn';
    decodeBtn.title = 'Base64 解码';
    decodeBtn.innerHTML = '<span class="fa d-icon" aria-hidden="true">🔓</span><span class="d-button-label">Base64解码</span>';

    let snapshot = null;
    decodeBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      snapshot = getSelectionSnapshot();
    });
    decodeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      decodeSelectionSnapshot(snapshot || getSelectionSnapshot());
      snapshot = null;
    });
    buttons.appendChild(decodeBtn);
  }

  function startBase64MenuObserver() {
    const portal = document.getElementById('d-menu-portals');
    if (!portal) {
      setTimeout(startBase64MenuObserver, 500);
      return;
    }

    portal.querySelectorAll('div.fk-d-menu').forEach(addBase64DecodeButton);
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (!isElement(node)) return;
          const parentMenu = node.matches('div.fk-d-menu') ? node : node.closest('div.fk-d-menu');
          if (parentMenu) addBase64DecodeButton(parentMenu);
          node.querySelectorAll('div.fk-d-menu').forEach(addBase64DecodeButton);
        });
      });
    });
    observer.observe(portal, { childList: true, subtree: true });
  }

  /* ============ 5. 启动 ============ */
  startBase64MenuObserver();
  startObsidianPageActions();
})();
