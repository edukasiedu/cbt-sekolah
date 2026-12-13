let PENDING_LOGIN = null;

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
  const nomorPeserta = document.getElementById('p-nomor').value.trim();
  const token = document.getElementById('p-token').value.trim();
  if (!nomorPeserta || !token) return showLoginError('Masukkan Nomor Peserta dan Token Ujian.');

  const btn = document.getElementById('btn-login-peserta');
  btn.disabled = true;
  try {
    const res = await callApi('loginPeserta', { nomorPeserta, token });
    if (!res.ok) return showLoginError(res.message);

    document.getElementById('view-login').classList.add('hidden');
    if (res.alreadyFinished) {
      initUjianView(res);
      return;
    }

    PENDING_LOGIN = { nomorPeserta, token };
    showKonfirmasiView(res);
  } catch (err) {
    showLoginError(err.message);
  } finally {
    btn.disabled = false;
  }
}

function showKonfirmasiView(res) {
  const p = res.peserta;
  const c = res.config;
  document.getElementById('konf-app-title').textContent = c.namaAplikasi || 'CBT UJIAN BERBASIS KOMPUTER';
  document.getElementById('k-id').textContent = p.id;
  document.getElementById('k-nisn').textContent = p.nisn;
  document.getElementById('k-nama').textContent = p.nama;
  document.getElementById('k-kelas').textContent = p.kelas;
  document.getElementById('k-ruang').textContent = `${p.ruang} / ${p.sesi}`;
  document.getElementById('k-ta').textContent = c.tahunAjaran || '-';
  document.getElementById('k-mapel').textContent = c.mapel;
  document.getElementById('k-jadwal').textContent = c.jadwalInfo || 'Sesuai Jadwal Aktif';
  document.getElementById('k-jumlah').textContent = `${c.jumlahSoal} Soal`;
  document.getElementById('k-durasi').textContent = `${c.durasiMenit} Menit`;
  document.getElementById('k-batas').textContent = `Layar Penuh (Maksimal ${c.batasTab}x pelanggaran)`;
  document.getElementById('k-resume-note').classList.toggle('hidden', !res.sedangMengerjakan);
  document.getElementById('view-konfirmasi').classList.remove('hidden');
  lucide.createIcons();
}

function batalKonfirmasi() {
  PENDING_LOGIN = null;
  document.getElementById('view-konfirmasi').classList.add('hidden');
  document.getElementById('view-login').classList.remove('hidden');
}

async function handleMulaiUjian() {
  if (!PENDING_LOGIN) return;
  const btn = document.getElementById('btn-mulai-ujian');
  btn.disabled = true;

  // Masuk mode layar penuh saat tombol mulai ditekan
  try {
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
  } catch (e) {}

  try {
    const res = await callApi('mulaiUjian', PENDING_LOGIN);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    document.getElementById('view-konfirmasi').classList.add('hidden');
    initUjianView(res);
  } catch (err) {
    showToast('Gagal memulai ujian: ' + err.message);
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
