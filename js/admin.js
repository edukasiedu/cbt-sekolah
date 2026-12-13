let ADMIN_PASS = '';
let LAST_REKAP = [];

function initAdminView(pass, res) {
  ADMIN_PASS = pass;
  document.getElementById('view-admin').classList.remove('hidden');
  document.getElementById('adm-token-box').textContent = res.settings.TOKEN_UJIAN;
  document.getElementById('adm-status').value = String(res.settings.STATUS_AKTIF).toUpperCase();

  const optHtml = '<option value="SEMUA">Semua Kelas</option>' +
    (res.kelasList || []).map(k => `<option value="${k}">${k}</option>`).join('');
  document.getElementById('adm-kartu-kelas').innerHTML = optHtml;
  document.getElementById('adm-rekap-kelas').innerHTML = optHtml;

  admLoadRekap();
  admLoadLog();
  lucide.createIcons();
}

function switchAdminTab(tabName, btn) {
  document.querySelectorAll('.adm-nav-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.adm-tab').forEach(sec => sec.classList.add('hidden'));
  document.getElementById('adm-tab-' + tabName).classList.remove('hidden');
}

function copyToken() {
  const token = document.getElementById('adm-token-box').textContent;
  navigator.clipboard.writeText(token);
  showToast('Token "' + token + '" disalin ke clipboard');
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

async function admLoadRekap() {
  const kelas = document.getElementById('adm-rekap-kelas').value;
  const res = await callApi('getRekapNilaiPerKelas', { adminPass: ADMIN_PASS, filterKelas: kelas });
  if (!res.ok) return;
  LAST_REKAP = res.rows;

  // Update KPI Cards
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
