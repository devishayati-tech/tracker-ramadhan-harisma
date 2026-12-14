/**
 * Backend Tracker Ramadhan 1448 H HARISMA (v2: kode per peran)
 * Terpasang di Apps Script spreadsheet LIST DONATUR. Jalankan setup() sekali setelah update,
 * lalu Deploy > Manage deployments > Edit > New version.
 *
 * Kode panitia per peran disimpan di Project Settings > Script properties:
 *   KODE_KETUA, KODE_WAKIL, KODE_SEKRETARIS, KODE_BENDAHARA,
 *   KODE_FIKRAH, KODE_ATHA, KODE_QUDWAH, KODE_WIDAD, KODE_KHIDMAH
 * setup() membuat kode acak untuk peran yang belum punya. Jalankan lihatKode() untuk melihatnya di log.
 */

const SH = {
  state: ['Tracker', ['key', 'value', 'diubah', 'oleh']],
  task: ['Tugas Tambahan', ['id', 'kegiatan', 'tugas', 'selesai', 'dibuat', 'diubah', 'oleh']],
  don: ['Donatur Tracker', ['id', 'nama', 'tim', 'jenis', 'keterangan', 'status', 'nominal', 'diubah', 'oleh']],
  fin: ['Keuangan', ['id', 'jenis', 'kegiatan', 'uraian', 'nominal', 'tanggal', 'dicatat', 'oleh']],
  ann: ['Pengumuman', ['id', 'judul', 'tanggal', 'waktu', 'tempat', 'isi', 'dibuat', 'oleh']],
  not: ['Notulensi', ['id', 'tanggal', 'judul', 'hadir', 'izin', 'isi', 'dibuat', 'oleh']]
};
const STATUS = ['Belum dihubungi', 'Proposal diserahkan', 'Menunggu jawaban', 'Diterima', 'Ditolak'];
const ROLES = {
  ketua: { label: 'Ketua Pelaksana', lv: 'pimpinan' },
  wakil: { label: 'Wakil Ketua', lv: 'pimpinan' },
  sekretaris: { label: 'Sekretaris', lv: 'sekretaris' },
  bendahara: { label: 'Bendahara', lv: 'bendahara' },
  fikrah: { label: 'Ketua Divisi Fikrah', lv: 'divisi', team: 'fikrah' },
  atha: { label: 'Ketua Divisi Atha', lv: 'divisi', team: 'atha' },
  qudwah: { label: 'Ketua Divisi Qudwah', lv: 'divisi', team: 'qudwah' },
  widad: { label: 'Ketua Divisi Widad', lv: 'divisi', team: 'widad' },
  khidmah: { label: 'Ketua Divisi Khidmah', lv: 'divisi', team: 'khidmah' }
};
// kegiatan -> tim penanggung jawab (sama dengan daftar P di index.html)
const PROG_TEAM = {
  kajian: 'qudwah', lomba: 'fikrah', kulsub: 'fikrah', takjil: 'atha', berbagi: 'atha',
  tarawih: 'qudwah', mabit: 'widad', bukber: 'widad', kreatif: 'khidmah', logistik: 'khidmah', tarling: 'bph'
};
const FIN_KEG = Object.keys(PROG_TEAM).concat(['umum']);
const FIN_JENIS = ['anggaran', 'pengeluaran', 'pemasukan'];
const TIM_LABELS = ['Top Man (Imarah)', 'Fikrah', 'Atha', 'Qudwah', 'Widad', 'Khidmah'];
const TEAM_OF_LABEL = { 'Fikrah': 'fikrah', 'Atha': 'atha', 'Qudwah': 'qudwah', 'Widad': 'widad', 'Khidmah': 'khidmah' };
const NOPE = 'Kode kamu tidak punya akses untuk ini';

/* ---------- setup & kode ---------- */

function setup() {
  Object.keys(SH).forEach(k => header_(sheet_(SH[k]), SH[k][1]));
  const don = sheet_(SH.don);
  if (don.getLastRow() < 2 && typeof seedDonatur === 'function') seedDonatur(don);
  don.getRange('F2:F').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build());
  don.getRange('G2:G').setNumberFormat('#,##0');
  const fin = sheet_(SH.fin);
  fin.getRange('B2:B').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(FIN_JENIS, true).build());
  fin.getRange('E2:E').setNumberFormat('#,##0');
  fin.getRange('F2:F').setNumberFormat('@');
  sheet_(SH.ann).getRange('C2:D').setNumberFormat('@');
  const nt = sheet_(SH.not);
  nt.getRange('B2:B').setNumberFormat('@');
  if (nt.getLastRow() < 2 && typeof seedNotulensi === 'function') seedNotulensi(nt);
  buatKode_();
  lihatKode();
}

function buatKode_() {
  const props = PropertiesService.getScriptProperties();
  Object.keys(ROLES).forEach(r => {
    const k = 'KODE_' + r.toUpperCase();
    if (!props.getProperty(k)) props.setProperty(k, 'nawa-' + r + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5));
  });
  props.deleteProperty('KODE'); // kode bersama versi lama tidak dipakai lagi
}

function lihatKode() {
  const p = PropertiesService.getScriptProperties().getProperties();
  Logger.log(Object.keys(ROLES).map(r => ROLES[r].label + ': ' + (p['KODE_' + r.toUpperCase()] || '(belum ada)')).join('\n'));
}

/* ---------- web app ---------- */

function doGet(e) {
  return json_(payload_(roleOf_(e && e.parameter && e.parameter.key)));
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Data tidak valid' }); }
  const role = roleOf_(b.key);
  if (!role) return json_({ ok: false, error: 'Kode panitia salah' });
  const R = ROLES[role], who = R.label, now = new Date();

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    switch (b.action) {
      case 'set': {
        const k = String(b.k || '');
        let m, ok = false;
        if ((m = k.match(/^t_([a-z]+)_\d+$/))) ok = canTask_(role, m[1]);
        else if ((m = k.match(/^x_t_([a-z]+)_\d+$/))) ok = canTask_(role, m[1]);
        else if (/^m\d+$/.test(k)) ok = canMeet_(role);
        if (!ok) throw new Error(NOPE);
        upsert_(sheet_(SH.state), k, [k, JSON.stringify(!!b.v), now, who]);
        break;
      }
      case 'addTask': {
        if (!canTask_(role, b.p)) throw new Error(NOPE);
        const id = clean_(b.id, 40).replace(/[^\w-]/g, '');
        if (!id || !clean_(b.t, 120).trim()) throw new Error('Tugas kosong');
        upsert_(sheet_(SH.task), id, [id, clean_(b.p, 30), clean_(b.t, 120), false, now, now, who]);
        break;
      }
      case 'task': {
        const s = sheet_(SH.task), r = findRow_(s, b.id);
        if (!r) break;
        if (!canTask_(role, String(s.getRange(r, 2).getValue()))) throw new Error(NOPE);
        s.getRange(r, 4).setValue(!!b.done);
        s.getRange(r, 6, 1, 2).setValues([[now, who]]);
        break;
      }
      case 'delTask': {
        const s = sheet_(SH.task), r = findRow_(s, b.id);
        if (!r) break;
        if (!canTask_(role, String(s.getRange(r, 2).getValue()))) throw new Error(NOPE);
        s.deleteRow(r);
        break;
      }
      case 'donor': {
        const s = sheet_(SH.don), r = findRow_(s, b.id);
        if (!r) throw new Error('Donatur tidak ditemukan');
        const row = s.getRange(r, 1, 1, 7).getValues()[0];
        const cur = String(row[5] || STATUS[0]);
        const st = STATUS.indexOf(b.status) >= 0 ? b.status : cur;
        if (R.lv === 'bendahara') {
          s.getRange(r, 6, 1, 4).setValues([[st, Math.max(0, Number(b.nominal) || 0), now, who]]);
        } else {
          if (!canDonor_(role, String(row[2]))) throw new Error(NOPE);
          if (st === 'Diterima' || cur === 'Diterima') throw new Error('Status "Diterima" hanya bisa diubah bendahara');
          s.getRange(r, 6).setValue(st);
          s.getRange(r, 8, 1, 2).setValues([[now, who]]);
        }
        break;
      }
      case 'addDonor': {
        const tim = String(b.tim || '');
        if (TIM_LABELS.indexOf(tim) < 0) throw new Error('Tim tidak valid');
        if (!canDonor_(role, tim)) throw new Error(NOPE);
        const nama = clean_(b.nama, 120).trim();
        if (!nama) throw new Error('Nama donatur kosong');
        const s = sheet_(SH.don);
        const dup = rows_(s).some(r => String(r[1]).trim().toLowerCase() === nama.toLowerCase() && String(r[2]) === tim);
        if (dup) throw new Error('Donatur "' + nama + '" sudah ada di tim ' + tim);
        s.appendRow(['d_' + newId_(), nama, tim, b.jenis === 'Perusahaan' ? 'Perusahaan' : 'Warga', clean_(b.keterangan, 150), STATUS[0], 0, now, who]);
        break;
      }
      case 'delDonor': {
        if (R.lv === 'divisi') throw new Error(NOPE);
        const s = sheet_(SH.don), r = findRow_(s, b.id);
        if (!r) break;
        if (String(s.getRange(r, 6).getValue()) === 'Diterima' && R.lv !== 'bendahara') throw new Error('Donatur berstatus "Diterima" hanya bisa dihapus bendahara');
        s.deleteRow(r);
        break;
      }
      case 'addFin': {
        if (R.lv !== 'bendahara') throw new Error(NOPE);
        const jenis = String(b.jenis), keg = String(b.kegiatan), n = Math.round(Number(b.nominal) || 0);
        if (FIN_JENIS.indexOf(jenis) < 0 || FIN_KEG.indexOf(keg) < 0) throw new Error('Jenis atau kegiatan tidak valid');
        if (n <= 0) throw new Error('Nominal harus lebih dari 0');
        sheet_(SH.fin).appendRow([newId_(), jenis, keg, clean_(b.uraian, 200), n, date_(b.tanggal), now, who]);
        break;
      }
      case 'delFin': {
        if (R.lv !== 'bendahara') throw new Error(NOPE);
        delRow_(sheet_(SH.fin), b.id);
        break;
      }
      case 'saveAnn': {
        if (!canMeet_(role)) throw new Error(NOPE);
        if (!clean_(b.judul, 150).trim()) throw new Error('Judul pengumuman kosong');
        const id = b.id ? clean_(b.id, 40) : newId_();
        upsert_(sheet_(SH.ann), id, [id, clean_(b.judul, 150), date_(b.tanggal), clean_(b.waktu, 60), clean_(b.tempat, 120), clean_(b.isi, 3000), now, who]);
        break;
      }
      case 'delAnn': {
        if (!canMeet_(role)) throw new Error(NOPE);
        delRow_(sheet_(SH.ann), b.id);
        break;
      }
      case 'saveNot': {
        if (!canMeet_(role)) throw new Error(NOPE);
        if (!clean_(b.isi, 20000).trim()) throw new Error('Isi notulensi kosong');
        const id = b.id ? clean_(b.id, 40) : newId_();
        upsert_(sheet_(SH.not), id, [id, date_(b.tanggal), clean_(b.judul, 150), Math.max(0, Number(b.hadir) || 0), Math.max(0, Number(b.izin) || 0), clean_(b.isi, 20000), now, who]);
        break;
      }
      case 'delNot': {
        if (!canMeet_(role)) throw new Error(NOPE);
        delRow_(sheet_(SH.not), b.id);
        break;
      }
      default:
        throw new Error('Aksi tidak dikenal');
    }
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
  return json_(payload_(role));
}

/* ---------- hak akses ---------- */

function roleOf_(key) {
  key = String(key || '');
  if (!key) return null;
  const p = PropertiesService.getScriptProperties().getProperties();
  for (const r in ROLES) if (p['KODE_' + r.toUpperCase()] === key) return r;
  return null;
}
function canTask_(role, prog) {
  const R = ROLES[role];
  if (!R || !PROG_TEAM[prog]) return false;
  if (R.lv === 'pimpinan' || R.lv === 'sekretaris') return true;
  return R.lv === 'divisi' && PROG_TEAM[prog] === R.team;
}
function canMeet_(role) {
  const R = ROLES[role];
  return !!R && (R.lv === 'pimpinan' || R.lv === 'sekretaris');
}
function canDonor_(role, timLabel) {
  const R = ROLES[role];
  if (!R) return false;
  return R.lv !== 'divisi' || TEAM_OF_LABEL[timLabel] === R.team;
}

/* ---------- data ---------- */

function payload_(role) {
  const state = {};
  rows_(sheet_(SH.state)).forEach(r => {
    if (!r[0]) return;
    try { state[r[0]] = JSON.parse(r[1]); } catch (e) { state[r[0]] = r[1]; }
  });
  const tasks = rows_(sheet_(SH.task)).filter(r => r[0]).map(r => ({
    id: String(r[0]), p: String(r[1]), t: String(r[2]), done: r[3] === true || r[3] === 'TRUE',
    at: r[4] instanceof Date ? r[4].getTime() : 0
  }));
  const donors = rows_(sheet_(SH.don)).filter(r => r[0]).map(r => ({
    id: String(r[0]), nama: String(r[1]), tim: String(r[2]), jenis: String(r[3]),
    keterangan: String(r[4] || ''), status: String(r[5] || STATUS[0]), nominal: Number(r[6]) || 0
  }));
  const keuangan = rows_(sheet_(SH.fin)).filter(r => r[0]).map(r => ({
    id: String(r[0]), jenis: String(r[1]), kegiatan: String(r[2]), uraian: String(r[3] || ''),
    nominal: Number(r[4]) || 0, tanggal: dstr_(r[5])
  }));
  const pengumuman = rows_(sheet_(SH.ann)).filter(r => r[0]).map(r => ({
    id: String(r[0]), judul: String(r[1] || ''), tanggal: dstr_(r[2]), waktu: tstr_(r[3]),
    tempat: String(r[4] || ''), isi: String(r[5] || '')
  }));
  const notulensi = rows_(sheet_(SH.not)).filter(r => r[0]).map(r => ({
    id: String(r[0]), tanggal: dstr_(r[1]), judul: String(r[2] || ''), hadir: Number(r[3]) || 0,
    izin: Number(r[4]) || 0, isi: String(r[5] || '')
  }));
  // Pengunjung tanpa kode hanya menerima angka ringkasan donatur, tanpa nama/alamat
  const summary = {
    count: donors.length,
    reached: donors.filter(d => d.status !== STATUS[0]).length,
    received: donors.filter(d => d.status === 'Diterima').reduce((s, d) => s + d.nominal, 0)
  };
  const out = {
    ok: true, role: role ? Object.assign({ id: role }, ROLES[role]) : null,
    state: state, tasks: tasks, keuangan: keuangan, pengumuman: pengumuman, notulensi: notulensi, summary: summary
  };
  if (role) out.donors = donors;
  return out;
}

/* ---------- helpers ---------- */

function sheet_(def) {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(def[0]);
  if (!s) {
    s = ss.insertSheet(def[0]);
    s.appendRow(def[1]);
    s.setFrozenRows(1);
  }
  return s;
}
function header_(s, cols) {
  s.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
  s.setFrozenRows(1);
}
function rows_(s) {
  const n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, s.getLastColumn()).getValues();
}
function findRow_(s, id) {
  const n = s.getLastRow();
  if (n < 2 || !id) return 0;
  const ids = s.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return 0;
}
function upsert_(s, id, row) {
  const r = findRow_(s, id);
  if (r) s.getRange(r, 1, 1, row.length).setValues([row]);
  else s.appendRow(row);
}
function delRow_(s, id) {
  const r = findRow_(s, id);
  if (r) s.deleteRow(r);
}
function newId_() {
  return 'r' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}
function clean_(v, max) {
  return String(v == null ? '' : v).slice(0, max);
}
function date_(v) {
  v = String(v || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
}
function dstr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v || '');
}
function tstr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'HH.mm');
  return String(v || '');
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
