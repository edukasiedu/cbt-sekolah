let CBT = {
  idSesi: '', peserta: null, config: null, soal: [],
  answers: {}, ragu: {}, currentIdx: 0, pelanggaran: 0,
  fontSize: 16, timerInterval: null, saveInterval: null, isFinished: false
};

const TIPE_SOAL_LABEL = {
  PG: 'Pilihan Ganda',
  PGK: 'Pilihan Ganda Kompleks',
  BS: 'Benar - Salah',
  JODOH: 'Menjodohkan',
  ISIAN: 'Isian Singkat'
};

function initUjianView(res) {
  document.getElementById('view-ujian').classList.remove('hidden');
  CBT.idSesi = res.idSesi;
  CBT.peserta = res.peserta;

  if (res.alreadyFinished) {
    showSelesaiScreen(res.skor, res.mapel);
    return;
  }

  CBT.config = res.config;
  CBT.soal = res.soal;
  CBT.pelanggaran = res.pelanggaran || 0;

  const localBackup = localStorage.getItem('cbt_ans_' + CBT.idSesi);
  CBT.answers = localBackup ? Object.assign({}, res.savedAnswers, JSON.parse(localBackup)) : (res.savedAnswers || {});

  document.getElementById('u-mapel').textContent = CBT.config.mapel.toUpperCase();
  document.getElementById('u-peserta-info').textContent = `${CBT.peserta.nama} (${CBT.peserta.kelas}) • ${CBT.peserta.ruang}`;
  document.getElementById('u-tab-count').textContent = CBT.pelanggaran;
  document.getElementById('u-tab-max').textContent = CBT.config.batasTab;

  renderNavGrid();
  renderSoal(0);
  startTimer(res.waktuMulai, CBT.config.durasiMenit);
  startAutoSave();
  initAntiCheatTab();
  lucide.createIcons();
}

function toggleDaftarSoal(show) {
  const modal = document.getElementById('modal-daftar-soal');
  modal.classList.toggle('hidden', !show);
  if (show) lucide.createIcons();
}

function setFontSize(delta) {
  if (delta === 0) CBT.fontSize = 16;
  else CBT.fontSize = Math.min(22, Math.max(13, CBT.fontSize + delta * 2));
  document.getElementById('u-pertanyaan').style.fontSize = CBT.fontSize + 'px';
}

function isSoalAnswered(id) {
  const v = CBT.answers[id];
  if (v === undefined || v === null || v === '') return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return true;
}

function renderNavGrid() {
  const grid = document.getElementById('u-nav-grid');
  grid.innerHTML = '';
  let answeredCount = 0;

  CBT.soal.forEach((s, idx) => {
    const isAnswered = isSoalAnswered(s.id);
    if (isAnswered) answeredCount++;
    const btn = document.createElement('button');
    btn.textContent = idx + 1;
    btn.className = 'nav-num-btn' +
      (idx === CBT.currentIdx ? ' active' : (CBT.ragu[s.id] ? ' ragu' : (isAnswered ? ' done' : '')));
    btn.onclick = () => {
      renderSoal(idx);
      toggleDaftarSoal(false);
    };
    grid.appendChild(btn);
  });

  const labelCount = `${answeredCount}/${CBT.soal.length}`;
  document.getElementById('u-answered-count').textContent = labelCount;
  document.getElementById('u-answered-btn').textContent = labelCount;

  // Tombol Kirim Jawaban HANYA muncul jika semua soal telah terjawab
  const kirimWrap = document.getElementById('ujian-kirim-wrap');
  const allAnswered = CBT.soal.length > 0 && answeredCount === CBT.soal.length;
  kirimWrap.classList.toggle('hidden', !allAnswered);
}

function renderSoal(idx) {
  CBT.currentIdx = idx;
  const s = CBT.soal[idx];
  document.getElementById('u-no-badge').textContent = idx + 1;
  document.getElementById('u-tipe-badge').textContent = TIPE_SOAL_LABEL[s.tipe] || s.tipe;
  const qEl = document.getElementById('u-pertanyaan');
  qEl.innerHTML = s.pertanyaan;
  qEl.style.fontSize = CBT.fontSize + 'px';

  const btnRagu = document.getElementById('btn-ragu');
  btnRagu.classList.toggle('active', !!CBT.ragu[s.id]);

  const imgBox = document.getElementById('u-gambar-box');
  if (s.gambarUrl) {
    document.getElementById('u-gambar-img').src = s.gambarUrl;
    imgBox.classList.remove('hidden');
  } else {
    imgBox.classList.add('hidden');
  }

  const cont = document.getElementById('u-opsi-container');
  cont.innerHTML = '';
  const curAns = CBT.answers[s.id];

  if (s.tipe === 'PG') {
    (s.opsi || []).forEach((op, i) => {
      const huruf = String.fromCharCode(65 + i);
      const isSel = curAns === op.origKey;
      cont.innerHTML += `<label class="opsi-card ${isSel ? 'selected' : ''}">
        <input type="radio" name="pg_${s.id}" value="${op.origKey}" ${isSel ? 'checked' : ''} onchange="setAns('${s.id}', this.value); renderSoal(${idx})">
        <span class="opsi-letter">${huruf}</span>
        <span>${op.text}</span>
      </label>`;
    });
  } else if (s.tipe === 'PGK') {
    const arr = Array.isArray(curAns) ? curAns : [];
    (s.opsi || []).forEach((op, i) => {
      const huruf = String.fromCharCode(65 + i);
      const isSel = arr.includes(op.origKey);
      cont.innerHTML += `<label class="opsi-card ${isSel ? 'selected' : ''}">
        <input type="checkbox" value="${op.origKey}" ${isSel ? 'checked' : ''} onchange="togglePgk('${s.id}', this.value, this.checked); renderSoal(${idx})">
        <span class="opsi-letter square">${huruf}</span>
        <span>${op.text}</span>
      </label>`;
    });
  } else if (s.tipe === 'BS') {
    const arr = Array.isArray(curAns) ? curAns : [];
    let html = `<table class="data-table"><thead><tr><th>Pernyataan</th><th style="text-align:center;">Benar</th><th style="text-align:center;">Salah</th></tr></thead><tbody>`;
    (s.opsi || []).forEach((pernyataan, i) => {
      html += `<tr>
        <td>${pernyataan}</td>
        <td style="text-align:center;"><input type="radio" name="bs_${s.id}_${i}" ${arr[i]==='B'?'checked':''} onchange="setBs('${s.id}', ${i}, 'B')" style="width:auto;"></td>
        <td style="text-align:center;"><input type="radio" name="bs_${s.id}_${i}" ${arr[i]==='S'?'checked':''} onchange="setBs('${s.id}', ${i}, 'S')" style="width:auto;"></td>
      </tr>`;
    });
    cont.innerHTML = html + `</tbody></table>`;
  } else if (s.tipe === 'JODOH') {
    const obj = (curAns && typeof curAns === 'object') ? curAns : {};
    const kiri = s.opsi.kiri || [];
    const kanan = s.opsi.kanan || [];
    kiri.forEach((item, i) => {
      const idxKiri = String(i + 1);
      let opts = `<option value="">-- Pilih Pasangan --</option>`;
      kanan.forEach((kItem, j) => {
        const code = String.fromCharCode(65 + j);
        opts += `<option value="${code}" ${obj[idxKiri]===code?'selected':''}>${code}. ${kItem}</option>`;
      });
      cont.innerHTML += `<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; align-items:center; margin-bottom:10px;">
        <div style="padding:10px 14px; background:#f8fafc; border-radius:8px; border:1px solid var(--border); font-weight:600;">${idxKiri}. ${item}</div>
        <select onchange="setJodoh('${s.id}', '${idxKiri}', this.value)">${opts}</select>
      </div>`;
    });
  } else if (s.tipe === 'ISIAN') {
    cont.innerHTML = `<input type="text" placeholder="Ketik jawaban singkat Anda di sini..." value="${curAns || ''}" oninput="setAns('${s.id}', this.value)">`;
  }

  document.getElementById('btn-prev-soal').disabled = (idx === 0);
  document.getElementById('btn-next-soal').disabled = (idx === CBT.soal.length - 1);
  renderNavGrid();
}

function toggleRagu() {
  const s = CBT.soal[CBT.currentIdx];
  CBT.ragu[s.id] = !CBT.ragu[s.id];
  renderSoal(CBT.currentIdx);
}

function zoomImage(src) {
  document.getElementById('modal-zoom-img').src = src;
  document.getElementById('modal-zoom').classList.remove('hidden');
}

function saveLocal() {
  localStorage.setItem('cbt_ans_' + CBT.idSesi, JSON.stringify(CBT.answers));
  document.getElementById('u-save-status').textContent = 'Menyimpan...';
  renderNavGrid();
}

function setAns(id, val) { CBT.answers[id] = val; saveLocal(); }
function togglePgk(id, val, isChecked) {
  let arr = Array.isArray(CBT.answers[id]) ? CBT.answers[id].slice() : [];
  if (isChecked && !arr.includes(val)) arr.push(val);
  if (!isChecked) arr = arr.filter(x => x !== val);
  CBT.answers[id] = arr;
  saveLocal();
}
function setBs(id, idx, val) {
  let arr = Array.isArray(CBT.answers[id]) ? CBT.answers[id].slice() : [];
  arr[idx] = val;
  CBT.answers[id] = arr;
  saveLocal();
}
function setJodoh(id, kIdx, val) {
  let obj = (CBT.answers[id] && typeof CBT.answers[id] === 'object') ? Object.assign({}, CBT.answers[id]) : {};
  if (val) obj[kIdx] = val; else delete obj[kIdx];
  CBT.answers[id] = obj;
  saveLocal();
}
function navSoal(step) {
  const next = CBT.currentIdx + step;
  if (next >= 0 && next < CBT.soal.length) renderSoal(next);
}

function startAutoSave() {
  CBT.saveInterval = setInterval(async () => {
    if (CBT.isFinished) return;
    try {
      const res = await callApi('autoSaveJawaban', {
        idSesi: CBT.idSesi, answers: CBT.answers, pelanggaran: CBT.pelanggaran
      });
      if (res && res.ok) document.getElementById('u-save-status').textContent = 'Tersimpan ' + res.savedAt;
    } catch (e) {}
  }, 30000);
}

function startTimer(waktuMulaiISO, durasiMenit) {
  const endTime = new Date(waktuMulaiISO).getTime() + durasiMenit * 60000;
  const timerBox = document.querySelector('.gov-timer-box');
  CBT.timerInterval = setInterval(() => {
    const diff = endTime - Date.now();
    if (diff <= 0) {
      clearInterval(CBT.timerInterval);
      submitFinal('Waktu Habis');
      return;
    }
    if (diff < 300000 && timerBox) timerBox.classList.add('timer-warn');
    const m = Math.floor(diff / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    document.getElementById('u-timer').textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }, 1000);
}

let lastWarnTime = 0;
function triggerPelanggaran(reason) {
  if (CBT.isFinished) return;
  const now = Date.now();
  if (now - lastWarnTime < 1500) return; // cegah hitungan ganda sekaligus
  lastWarnTime = now;

  CBT.pelanggaran++;
  document.getElementById('u-tab-count').textContent = CBT.pelanggaran;
  callApi('logPelanggaranTab', {
    idSesi: CBT.idSesi, idPeserta: CBT.peserta.id,
    nama: CBT.peserta.nama, kelas: CBT.peserta.kelas, count: CBT.pelanggaran
  }).catch(() => {});

  if (CBT.pelanggaran >= CBT.config.batasTab) {
    showToast('Batas pelanggaran tercapai, ujian dikumpulkan.');
    submitFinal('Melebihi Batas Pelanggaran Tab');
  } else {
    document.getElementById('warn-text').textContent =
      `${reason} (${CBT.pelanggaran}/${CBT.config.batasTab}). Dilarang membuka tab/aplikasi lain atau keluar layar penuh.`;
    document.getElementById('modal-tab-warn').classList.remove('hidden');
  }
}

function kembaliKeUjian() {
  document.getElementById('modal-tab-warn').classList.add('hidden');
  if (document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
}

function initAntiCheatTab() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !CBT.isFinished) {
      triggerPelanggaran('Anda terdeteksi berpindah tab atau meminimalkan browser');
    }
  });

  window.addEventListener('blur', () => {
    if (!CBT.isFinished) {
      triggerPelanggaran('Fokus layar ujian berpindah ke jendela/aplikasi lain');
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && !CBT.isFinished) {
      triggerPelanggaran('Anda keluar dari mode layar penuh ujian');
    }
  });

  // Blokir klik kanan, copy/paste, dan shortcut tab/devtools
  document.addEventListener('contextmenu', e => { if (!CBT.isFinished) e.preventDefault(); });
  document.addEventListener('copy', e => { if (!CBT.isFinished) e.preventDefault(); });
  document.addEventListener('cut', e => { if (!CBT.isFinished) e.preventDefault(); });
  document.addEventListener('keydown', e => {
    if (CBT.isFinished) return;
    if (e.key === 'F12' || (e.ctrlKey && ['t','n','w','u','c','v','x','p'].includes(e.key.toLowerCase())) ||
       (e.ctrlKey && e.shiftKey && ['i','j','c'].includes(e.key.toLowerCase()))) {
      e.preventDefault();
      showToast('Shortcut dinonaktifkan selama ujian berlangsung.');
    }
  });
}

function confirmSubmitUjian() {
  if (confirm('Yakin ingin mengirim seluruh jawaban dan mengakhiri ujian sekarang?')) {
    submitFinal('Submit Manual');
  }
}

async function submitFinal(alasan) {
  if (CBT.isFinished) return;
  CBT.isFinished = true;
  clearInterval(CBT.timerInterval);
  clearInterval(CBT.saveInterval);
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }

  const res = await callApi('submitUjian', {
    idSesi: CBT.idSesi, answers: CBT.answers, pelanggaran: CBT.pelanggaran, alasan
  });
  localStorage.removeItem('cbt_ans_' + CBT.idSesi);
  showSelesaiScreen(res.skor, CBT.config.mapel);
}

function showSelesaiScreen(skor, mapel) {
  document.getElementById('ujian-workspace').classList.add('hidden');
  document.getElementById('ujian-selesai').classList.remove('hidden');
  document.getElementById('u-mapel').textContent = (mapel || '').toUpperCase();
  document.getElementById('selesai-id').textContent = CBT.peserta ? CBT.peserta.id : '-';
  document.getElementById('selesai-nama').textContent = CBT.peserta ? CBT.peserta.nama : '-';
  document.getElementById('selesai-kelas').textContent = CBT.peserta ? CBT.peserta.kelas : '-';
  document.getElementById('selesai-mapel').textContent = mapel || '-';
  lucide.createIcons();
}

async function downloadHasilPDF() {
  const box = document.getElementById('pdf-link-box');
  box.innerHTML = '<span class="muted-text">Sedang membuat PDF di Google Drive...</span>';
  try {
    const res = await callApi('generateHasilUjianPDF', { idSesi: CBT.idSesi });
    box.innerHTML = `<a href="${res.url}" target="_blank" class="btn btn-success">Unduh File PDF Hasil Ujian</a>`;
  } catch (err) {
    box.innerHTML = `<span class="text-danger">Gagal membuat PDF: ${err.message}</span>`;
  }
}
