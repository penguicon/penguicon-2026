// Staff access gate for staff-facing Airtable pages.
(function(window, document){
  'use strict';

  const VALID_CODE = /^\S{1,20}$/;
  let currentCode = null;
  let initialized = false;
  let resolveReady;
  const readyPromise = new Promise((resolve) => { resolveReady = resolve; });

  function byId(id){ return document.getElementById(id); }

  function setLoading(isLoading, els){
    if (els.button) {
      els.button.disabled = isLoading;
      els.button.classList.toggle('loading', isLoading);
    }
    if (els.loading) {
      els.loading.classList.toggle('show', isLoading);
    }
  }

  function showAlert(message, els){
    if (!els.alert) return;
    els.alert.textContent = message || '';
    if (message) {
      els.alert.className = 'form-alert show';
    } else {
      els.alert.className = 'form-alert';
    }
  }

  async function validateCode(code){
    const url = `/.netlify/functions/validateStaffAccess?code=${encodeURIComponent(code)}`;
    const resp = await fetch(url, { headers: { 'Accept': 'application/json' } });
    let payload = null;
    try { payload = await resp.json(); } catch (_) { payload = null; }
    if (!resp.ok || (payload && payload.ok === false)) {
      const msg = payload?.error || `Request failed (${resp.status})`;
      throw new Error(msg);
    }
    return true;
  }

  function unlock(code, els){
    if (currentCode) return;
    currentCode = code;
    if (els.login) els.login.style.display = 'none';
    if (els.secure) els.secure.style.display = '';
    if (resolveReady) resolveReady(code);
    try {
      document.dispatchEvent(new CustomEvent('staff-access-granted', { detail: { code } }));
    } catch (_) {
      // Ignore if CustomEvent is unavailable.
    }
  }

  async function handleSubmit(els){
    const raw = els.input ? els.input.value : '';
    const code = String(raw || '').trim();
    if (!code) {
      showAlert('Access code is required.', els);
      return;
    }
    if (!VALID_CODE.test(code)) {
      showAlert('Access code must be 1-20 characters with no spaces.', els);
      return;
    }
    showAlert('', els);
    setLoading(true, els);
    try {
      await validateCode(code);
      unlock(code, els);
    } catch (err) {
      showAlert(err?.message || 'Invalid access code.', els);
    } finally {
      setLoading(false, els);
    }
  }

  function init(){
    if (initialized) return;
    initialized = true;
    const els = {
      login: byId('staff-access-login'),
      input: byId('staff-access-code'),
      button: byId('staff-access-btn'),
      alert: byId('staff-access-alert'),
      loading: byId('staff-access-loading'),
      secure: byId('staff-access-secure')
    };

    if (!els.login || !els.input || !els.button) {
      if (resolveReady) resolveReady(null);
      return;
    }

    els.button.addEventListener('click', () => handleSubmit(els));
    els.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        handleSubmit(els);
      }
    });
  }

  window.StaffAccessGate = {
    init,
    ready: readyPromise,
    getCode: () => currentCode,
    isReady: () => Boolean(currentCode)
  };

  document.addEventListener('DOMContentLoaded', init);
})(window, document);
