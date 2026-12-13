async function callApi(action, payload = {}) {
  if (!CBT_CONFIG.APPS_SCRIPT_URL || CBT_CONFIG.APPS_SCRIPT_URL.includes('GANTI_DENGAN_ID')) {
    throw new Error('URL Apps Script belum diatur di js/config.js');
  }

  const res = await fetch(CBT_CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ action }, payload))
  });

  if (!res.ok) throw new Error('HTTP Error ' + res.status);
  return await res.json();
}

function showToast(msg) {
  const cont = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  cont.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function switchLoginTab(role, btn) {
  document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('form-peserta').classList.toggle('hidden', role !== 'peserta');
  document.getElementById('form-admin').classList.toggle('hidden', role !== 'admin');
  document.getElementById('login-msg').classList.add('hidden');
}

function showLoginError(msg) {
  const el = document.getElementById('login-msg');
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function handleLoginPeserta() {
  const username = document.getElementById('p-user').value.trim();
  const password = document.getElementById('p-pass').value.trim();
  const token = document.getElementById('p-token').value.trim();
  if (!username || !password || !token) return showLoginError('Lengkapi username, password, dan token.');

  const btn = document.getElementById('btn-login-peserta');
  btn.disabled = true;
  try {
    const res = await callApi('loginPeserta', { username, password, token });
    if (!res.ok) return showLoginError(res.message);
    document.getElementById('view-login').classList.add('hidden');
    initUjianView(res);
  } catch (err) {
    showLoginError(err.message);
  } finally {
    btn.disabled = false;
  }
}

async function handleLoginAdmin() {
  const password = document.getElementById('a-pass').value.trim();
  if (!password) return showLoginError('Masukkan password admin.');

  const btn = document.getElementById('btn-login-admin');
  btn.disabled = true;
  try {
    const res = await callApi('loginAdmin', { password });
    if (!res.ok) return showLoginError(res.message);
    document.getElementById('view-login').classList.add('hidden');
    initAdminView(password, res);
  } catch (err) {
    showLoginError(err.message);
  } finally {
    btn.disabled = false;
  }
}
