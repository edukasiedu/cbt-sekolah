let ADMIN_PASS = '';
let LAST_REKAP = [];

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
  lucide.createIcons();
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function showAdminConfirm({ title, message, btnText = 'Ya, Lanjutkan', btnClass = 'btn-danger', onConfirm }) {
  document.getElementById('ac-title').textContent = title;
  document.getElementById('ac-msg').textContent = message;
  const btn = document.getElementById('ac-confirm-btn');
  btn.textContent = btnText;
  btn.className = 'btn ' + btnClass;
  btn.onclick = () => {
    closeModal('modal-admin-confirm');
    onConfirm();
  };
  openModal('modal-admin-confirm');
}

function initAdminView(pass, res) {
  ADMIN_PASS = pass;
  document.getElementById('view-admin').classList.remove('hidden');
  document.getElementById('adm-token-box').textContent = res.settings.TOKEN_UJIAN;
  document.getElementById('adm-status').value = String(res.settings.STATUS_AKTIF).toUpperCase();

  const ta = res.settings.TAHUN_AJARAN || '-';
  document.getElementById('adm-ta-badge').textContent = 'Tahun Ajaran: ' + ta + ' (Otomatis)';
  document.getElementById('adm-sidebar-ta').textContent = 'TA ' + ta;
  document.getElementById('adm-mob-ta').textContent = 'TA ' + ta;

  updateKelasDropdowns(res.kelasList || []);
  renderMapelList(res.mapelList || []);
  renderSiswaList(res.siswaList || []);
  renderJadwalList(res.jadwalList || []);

  const todayStr = new Date().toISOString().split('T')[0];
  document.getElementById('j-tanggal').value = todayStr;
  document.getElementById('ba-tanggal').value = todayStr;

  admLoadRekap();
  admLoadLog();
  lucide.createIcons();
}

function toggleAdminDrawer(open) {
  const sidebar = document.getElementById('admin-sidebar');
  const backdrop = document.getElementById('admin-drawer-backdrop');
  sidebar.classList.toggle('open', open);
  backdrop.classList.toggle('hidden', !open);
}

function switchAdminTab(tabName, btn) {
  document.querySelectorAll('.adm-nav-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.adm-tab').forEach(sec => sec.classList.add('hidden'));
  document.getElementById('adm-tab-' + tabName).classList.remove('hidden');
  toggleAdminDrawer(false);
}

function updateKelasDropdowns(kelasList) {
  const optHtml = '<option value="SEMUA">Semua Kelas</option>' +
    kelasList.map(k => `<option value="${k}">${k}</option>`).join('');
  document.getElementById('adm-kartu-kelas').innerHTML = optHtml;
  document.getElementById('adm-rekap-kelas').innerHTML = optHtml;
}

function copyToken() {
  const token = document.getElementById('adm-token-box').textContent;
  navigator.clipboard.writeText(token);
  showToast('Token "' + token + '" disalin ke clipboard');
}

function confirmGenerateToken() {
  showAdminConfirm({
    title: 'Acak Token Ujian Baru?',
    message: 'Token lama tidak akan berlaku lagi bagi peserta yang belum masuk. Yakin ingin membuat token baru?',
    btnText: 'Ya, Acak Token',
    btnClass: 'btn-primary',
    onConfirm: admGenerateToken
  });
}

async function admGenerateToken() {
  const res = await callApi('generateNewToken', { adminPass: ADMIN_PASS });
  if (res.ok) {
    document.getElementById('adm-token-box').textContent = res.token;
    showToast('Token baru berhasil dibuat: ' + res.token);
  }
}

async function admToggleStatus() {
  const val = document.getElementById('adm-status').value;
  await callApi('updateSettings', { adminPass: ADMIN_PASS, updates: { STATUS_AKTIF: val } });
  showToast('Status ujian diubah menjadi ' + (val === 'TRUE' ? 'AKTIF' : 'NONAKTIF'));
}

/* ==================== MATA PELAJARAN ==================== */
function renderMapelList(rows) {
  const opts = rows.map(m => `<option value="${m.nama}">${m.nama}</option>`).join('') ||
    '<option value="Informatika & Literasi Digital">Informatika & Literasi Digital</option>';
  document.getElementById('j-mapel').innerHTML = opts;
  document.getElementById('ba-mapel').innerHTML = opts;

  document.getElementById('adm-mapel-body').innerHTML = rows.map(m => `<tr>
    <td><b>${m.nama}</b></td>
    <td>${m.kkm}</td>
    <td><span class="pill pill-ok">${m.status}</span></td>
    <td><button class="btn btn-outline btn-sm" onclick="confirmDeleteMapel('${m.id}', '${m.nama.replace(/'/g, '')}')">Hapus</button></td>
  </tr>`).join('') || '<tr><td colspan="4" class="muted-text">Belum ada mata pelajaran.</td></tr>';
}

async function admSaveMapel() {
  const nama = document.getElementById('m-nama').value.trim();
  const kkm = Number(document.getElementById('m-kkm').value || 75);
  if (!nama) return showToast('Masukkan nama mata pelajaran.');
  const res = await callApi('saveMapel', { adminPass: ADMIN_PASS, data: { nama, kkm } });
  if (res.ok) {
    document.getElementById('m-nama').value = '';
    renderMapelList(res.rows);
    closeModal('modal-form-mapel');
    showToast('Mata pelajaran ditambahkan.');
  }
}

function confirmDeleteMapel(id, nama) {
  showAdminConfirm({
    title: 'Hapus Mata Pelajaran?',
    message: `Apakah Anda yakin ingin menghapus mata pelajaran "${nama}"? Data yang dihapus tidak dapat dikembalikan.`,
    btnText: 'Ya, Hapus',
    onConfirm: async () => {
      const res = await callApi('deleteMapel', { adminPass: ADMIN_PASS, id });
      if (res.ok) {
        const listRes = await callApi('getMapelList', { adminPass: ADMIN_PASS });
        if (listRes.ok) renderMapelList(listRes.rows);
        showToast('Mata pelajaran dihapus.');
      }
    }
  });
}

/* ==================== JADWAL & SESI ==================== */
function renderJadwalList(rows) {
  document.getElementById('adm-jadwal-body').innerHTML = rows.map(j => `<tr>
    <td><b>${j.idUjian}</b></td>
    <td>${j.mapel}</td>
    <td><span class="pill pill-ok">${j.kelas || 'SEMUA'}</span></td>
    <td><span class="pill pill-info">${j.sesi}</span></td>
    <td>${j.tanggal}</td>
    <td>${j.jamMulai} - ${j.jamSelesai}</td>
    <td>${j.durasi} mnt</td>
    <td><button class="btn btn-outline btn-sm" onclick="confirmDeleteJadwal('${j.id}', '${j.mapel.replace(/'/g, '')}')">Hapus</button></td>
  </tr>`).join('') || '<tr><td colspan="8" class="muted-text">Belum ada jadwal ujian.</td></tr>';
}

async function admSaveJadwal() {
  const data = {
    idUjian: document.getElementById('j-id-ujian').value.trim(),
    mapel: document.getElementById('j-mapel').value,
    kelas: document.getElementById('j-kelas').value.trim() || 'SEMUA',
    sesi: document.getElementById('j-sesi').value,
    tanggal: document.getElementById('j-tanggal').value,
    jamMulai: document.getElementById('j-mulai').value,
    jamSelesai: document.getElementById('j-selesai').value,
    durasi: Number(document.getElementById('j-durasi').value || 60)
  };
  if (!data.idUjian || !data.mapel || !data.tanggal) return showToast('Lengkapi ID Ujian, Mapel, dan Tanggal.');
  const res = await callApi('saveJadwal', { adminPass: ADMIN_PASS, data });
  if (res.ok) {
    renderJadwalList(res.rows);
    closeModal('modal-form-jadwal');
    showToast('Jadwal ujian berhasil disimpan.');
  }
}

function confirmDeleteJadwal(id, mapel) {
  showAdminConfirm({
    title: 'Hapus Jadwal Ujian?',
    message: `Apakah Anda yakin ingin menghapus jadwal ujian "${mapel}"?`,
    btnText: 'Ya, Hapus',
    onConfirm: async () => {
      const res = await callApi('deleteJadwal', { adminPass: ADMIN_PASS, id });
      if (res.ok) {
        const listRes = await callApi('getJadwalList', { adminPass: ADMIN_PASS });
        if (listRes.ok) renderJadwalList(listRes.rows);
        showToast('Jadwal dihapus.');
      }
    }
  });
}

/* ==================== DATA SISWA ==================== */
function renderSiswaList(rows) {
  document.getElementById('adm-siswa-body').innerHTML = rows.map(s => `<tr>
    <td><b>${s.id}</b></td>
    <td>${s.nisn}</td>
    <td>${s.nama}</td>
    <td>${s.kelas}</td>
    <td>${s.ruang}</td>
    <td><span class="pill pill-info">${s.sesi}</span></td>
    <td><button class="btn btn-outline btn-sm" onclick="confirmDeleteSiswa('${s.id}', '${s.nama.replace(/'/g, '')}')">Hapus</button></td>
  </tr>`).join('') || '<tr><td colspan="7" class="muted-text">Belum ada data siswa.</td></tr>';
}

async function admSaveSiswa() {
  const data = {
    id: document.getElementById('s-id').value.trim(),
    nisn: document.getElementById('s-nisn').value.trim(),
    nama: document.getElementById('s-nama').value.trim(),
    kelas: document.getElementById('s-kelas').value.trim(),
    ruang: document.getElementById('s-ruang').value.trim(),
    sesi: document.getElementById('s-sesi').value
  };
  if (!data.nama || !data.kelas) return showToast('Nama dan Kelas wajib diisi.');
  const res = await callApi('saveSiswa', { adminPass: ADMIN_PASS, data });
  if (res.ok) {
    ['s-id', 's-nisn', 's-nama', 's-kelas'].forEach(i => document.getElementById(i).value = '');
    renderSiswaList(res.rows);
    updateKelasDropdowns(res.kelasList || []);
    closeModal('modal-form-siswa');
    showToast('Data siswa berhasil ditambahkan.');
  }
}

function confirmDeleteSiswa(id, nama) {
  showAdminConfirm({
    title: 'Hapus Data Siswa?',
    message: `Apakah Anda yakin ingin menghapus peserta "${nama}" (${id}) dari daftar?`,
    btnText: 'Ya, Hapus',
    onConfirm: async () => {
      const res = await callApi('deleteSiswa', { adminPass: ADMIN_PASS, id });
      if (res.ok) {
        const listRes = await callApi('getSiswaList', { adminPass: ADMIN_PASS });
        if (listRes.ok) renderSiswaList(listRes.rows);
        showToast('Data siswa dihapus.');
      }
    }
  });
}

/* ==================== BANK SOAL & MEDIA ==================== */
function admDownloadTemplateExcel() {
  const sampleRows = [
    {
      ID_Soal: 'S101', ID_Ujian: 'UAS-2026', Tipe: 'PG',
      Pertanyaan: 'Ibu kota negara Indonesia saat ini adalah...',
      Opsi_A: 'Bandung', Opsi_B: 'Jakarta', Opsi_C: 'Surabaya', Opsi_D: 'Medan', Opsi_E: '',
      Opsi_JSON: '', Kunci: 'B', Bobot: 20, Gambar_ID: ''
    },
    {
      ID_Soal: 'S102', ID_Ujian: 'UAS-2026', Tipe: 'PGK',
      Pertanyaan: 'Pilih dua bahasa pemrograman web di bawah ini:',
      Opsi_A: 'JavaScript', Opsi_B: 'Photoshop', Opsi_C: 'PHP', Opsi_D: 'CorelDraw', Opsi_E: '',
      Opsi_JSON: '', Kunci: 'A,C', Bobot: 20, Gambar_ID: ''
    },
    {
      ID_Soal: 'S103', ID_Ujian: 'UAS-2026', Tipe: 'BS',
      Pertanyaan: 'Tentukan Benar (B) atau Salah (S) pernyataan berikut:',
      Opsi_A: '', Opsi_B: '', Opsi_C: '', Opsi_D: '', Opsi_E: '',
      Opsi_JSON: JSON.stringify(['Air mendidih pada 100 derajat Celcius.', 'Matahari terbit dari sebelah barat.']),
      Kunci: 'B,S', Bobot: 20, Gambar_ID: ''
    },
    {
      ID_Soal: 'S104', ID_Ujian: 'UAS-2026', Tipe: 'JODOH',
      Pertanyaan: 'Jodohkan negara berikut dengan mata uangnya:',
      Opsi_A: '', Opsi_B: '', Opsi_C: '', Opsi_D: '', Opsi_E: '',
      Opsi_JSON: JSON.stringify({ kiri: ['Indonesia', 'Jepang'], kanan: ['Yen', 'Rupiah'] }),
      Kunci: '1:B,2:A', Bobot: 20, Gambar_ID: ''
    },
    {
      ID_Soal: 'S105', ID_Ujian: 'UAS-2026', Tipe: 'ISIAN',
      Pertanyaan: 'Hasil dari 12 x 12 adalah...',
      Opsi_A: '', Opsi_B: '', Opsi_C: '', Opsi_D: '', Opsi_E: '',
      Opsi_JSON: '', Kunci: '144|seratus empat puluh empat', Bobot: 20, Gambar_ID: ''
    }
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Soal');
  XLSX.writeFile(wb, 'Template_Soal_CBT.xlsx');
  showToast('Template Excel berhasil diunduh.');
}

function admImportExcel() {
  const file = document.getElementById('adm-excel-file').files[0];
  if (!file) return showToast('Pilih file Excel terlebih dahulu.');
  const status = document.getElementById('adm-excel-status');
  status.textContent = 'Membaca & mengimpor file Excel...';

  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      const res = await callApi('importSoalDariExcel', { adminPass: ADMIN_PASS, rows });
      status.innerHTML = res.ok
        ? `<span class="pill pill-ok">Berhasil mengimport ${res.count} soal!</span>`
        : `<span class="text-danger">${res.message}</span>`;
    } catch (err) {
      status.innerHTML = `<span class="text-danger">Error: ${err.message}</span>`;
    }
  };
  reader.readAsArrayBuffer(file);
}

function admUploadGambar() {
  const file = document.getElementById('adm-img-file').files[0];
  if (!file) return;
  const resBox = document.getElementById('adm-img-result');
  resBox.textContent = 'Mengunggah gambar ke Google Drive...';
  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      const res = await callApi('uploadGambarSoal', {
        adminPass: ADMIN_PASS, base64Data: e.target.result, fileName: file.name, mimeType: file.type
      });
      if (res.ok) {
        resBox.innerHTML = `
          <div style="margin-top:8px; padding:10px; background:#f8fafc; border-radius:8px; border:1px solid var(--border);">
            <div>ID Gambar: <b id="last-img-id">${res.fileId}</b></div>
            <button class="btn btn-outline btn-sm" style="margin-top:6px;" onclick="navigator.clipboard.writeText('${res.fileId}'); showToast('ID Gambar disalin!')">Salin ID Gambar</button>
          </div>`;
      } else {
        resBox.textContent = res.message;
      }
    } catch (err) {
      resBox.textContent = 'Gagal: ' + err.message;
    }
  };
  reader.readAsDataURL(file);
}

/* ==================== KARTU UJIAN & BERITA ACARA PDF ==================== */
async function admGenerateKartu() {
  const kelas = document.getElementById('adm-kartu-kelas').value;
  const box = document.getElementById('adm-kartu-result');
  box.textContent = 'Membuat PDF kartu ujian beserta QR Code...';
  try {
    const res = await callApi('generateKartuUjianPDF', { adminPass: ADMIN_PASS, filterKelas: kelas });
    box.innerHTML = res.ok
      ? `<a href="${res.url}" target="_blank" class="btn btn-success full-btn" style="text-decoration:none;">Unduh PDF (${res.total} Kartu)</a>`
      : res.message;
  } catch (err) {
    box.textContent = 'Gagal: ' + err.message;
  }
}

async function admGenerateBeritaAcara() {
  const box = document.getElementById('adm-ba-result');
  box.textContent = 'Membuat Berita Acara Pelaksanaan Ujian (PDF)...';
  const data = {
    mapel: document.getElementById('ba-mapel').value,
    tanggal: document.getElementById('ba-tanggal').value,
    sesi: document.getElementById('ba-sesi').value,
    ruang: document.getElementById('ba-ruang').value.trim(),
    proktor: document.getElementById('ba-proktor').value.trim(),
    pengawas: document.getElementById('ba-pengawas').value.trim(),
    catatan: document.getElementById('ba-catatan').value.trim()
  };
  try {
    const res = await callApi('generateBeritaAcaraPDF', { adminPass: ADMIN_PASS, data });
    box.innerHTML = res.ok
      ? `<a href="${res.url}" target="_blank" class="btn btn-success full-btn" style="text-decoration:none;">Unduh PDF Berita Acara</a>`
      : res.message;
  } catch (err) {
    box.textContent = 'Gagal: ' + err.message;
  }
}

/* ==================== REKAP NILAI & LOG ==================== */
async function admLoadRekap() {
  const kelas = document.getElementById('adm-rekap-kelas').value;
  const res = await callApi('getRekapNilaiPerKelas', { adminPass: ADMIN_PASS, filterKelas: kelas });
  if (!res.ok) return;
  LAST_REKAP = res.rows;

  const total = res.rows.length;
  const avg = total ? (res.rows.reduce((a, b) => a + b.skor, 0) / total).toFixed(1) : 0;
  const totalTab = res.rows.reduce((a, b) => a + b.pelanggaran, 0);
  document.getElementById('kpi-total').textContent = total;
  document.getElementById('kpi-avg').textContent = avg;
  document.getElementById('kpi-tab').textContent = totalTab;

  document.getElementById('adm-rekap-body').innerHTML = res.rows.map(r => `<tr>
    <td>${r.idPeserta}</td>
    <td><b>${r.nama}</b></td>
    <td>${r.kelas}</td>
    <td><b>${r.skor}</b></td>
    <td>${r.pelanggaran > 0 ? `<span class="pill pill-err">${r.pelanggaran}x</span>` : '0'}</td>
    <td><span class="pill ${r.status === 'SELESAI' ? 'pill-info' : 'pill-warn'}">${r.status}</span></td>
    <td><span class="pill ${r.tuntas === 'TUNTAS' ? 'pill-ok' : 'pill-warn'}">${r.tuntas}</span></td>
  </tr>`).join('');
}

function admExportRekapExcel() {
  if (!LAST_REKAP.length) return showToast('Belum ada data nilai.');
  const ws = XLSX.utils.json_to_sheet(LAST_REKAP);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Nilai');
  XLSX.writeFile(wb, 'Rekap_Nilai_CBT.xlsx');
}

async function admLoadLog() {
  const res = await callApi('getRiwayatAktivitas', { adminPass: ADMIN_PASS, limit: 50 });
  if (!res.ok) return;
  document.getElementById('adm-log-body').innerHTML = res.rows.map(r => `<tr>
    <td>${r.waktu}</td>
    <td><b>${r.nama}</b></td>
    <td>${r.kelas}</td>
    <td><span class="pill ${r.aksi === 'PINDAH_TAB' ? 'pill-err' : 'pill-info'}">${r.aksi}</span></td>
    <td>${r.keterangan}</td>
  </tr>`).join('');
}
