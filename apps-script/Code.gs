/**
 * Backend Tracker Ramadhan 1448 H HARISMA
 * Tempel file ini di Apps Script yang terhubung ke spreadsheet panitia
 * (Ekstensi > Apps Script), jalankan setup() sekali, lalu Deploy sebagai Web App.
 *
 * Tab yang dibuat otomatis:
 *  - Tracker          : status checklist kegiatan & timeline rapat (key/value)
 *  - Tugas Tambahan   : tugas yang ditambahkan panitia dari halaman web
 *  - Donatur Tracker  : daftar donatur, status, dan nominal (bisa juga diedit langsung di Sheets)
 *
 * Kode panitia disimpan di Project Settings > Script properties dengan nama KODE.
 */

const SH_STATE = ['Tracker', ['key', 'value', 'diubah']];
const SH_TASK = ['Tugas Tambahan', ['id', 'kegiatan', 'tugas', 'selesai', 'dibuat', 'diubah']];
const SH_DON = ['Donatur Tracker', ['id', 'nama', 'tim', 'jenis', 'keterangan', 'status', 'nominal', 'diubah']];
const STATUS = ['Belum dihubungi', 'Proposal diserahkan', 'Menunggu jawaban', 'Diterima', 'Ditolak'];

function setup() {
  sheet_(SH_STATE);
  sheet_(SH_TASK);
  const don = sheet_(SH_DON);
  if (don.getLastRow() < 2 && typeof seedDonatur === 'function') seedDonatur(don);
  don.getRange('F2:F').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build());
  don.getRange('G2:G').setNumberFormat('#,##0');
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KODE')) props.setProperty('KODE', 'ganti-kode-ini');
  Logger.log('Setup selesai. Ganti KODE di Project Settings > Script properties.');
}

function doGet(e) {
  const key = (e && e.parameter && e.parameter.key) || '';
  return json_(payload_(authed_(key)));
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Data tidak valid' }); }
  if (!authed_(b.key)) return json_({ ok: false, error: 'Kode panitia salah' });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const now = new Date();
    switch (b.action) {
      case 'set':
        if (!/^[\w-]{1,60}$/.test(String(b.k))) throw new Error('Key tidak valid');
        upsert_(sheet_(SH_STATE), b.k, [b.k, JSON.stringify(b.v), now]);
        break;
      case 'addTask':
        upsert_(sheet_(SH_TASK), clean_(b.id, 40), [clean_(b.id, 40), clean_(b.p, 30), clean_(b.t, 120), false, now, now]);
        break;
      case 'task': {
        const s = sheet_(SH_TASK), r = findRow_(s, b.id);
        if (r) s.getRange(r, 4, 1, 3).setValues([[!!b.done, s.getRange(r, 5).getValue(), now]]);
        break;
      }
      case 'delTask': {
        const s = sheet_(SH_TASK), r = findRow_(s, b.id);
        if (r) s.deleteRow(r);
        break;
      }
      case 'donor': {
        const s = sheet_(SH_DON), r = findRow_(s, b.id);
        if (!r) throw new Error('Donatur tidak ditemukan');
        const st = STATUS.indexOf(b.status) >= 0 ? b.status : STATUS[0];
        s.getRange(r, 6, 1, 3).setValues([[st, Math.max(0, Number(b.nominal) || 0), now]]);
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
  return json_(payload_(true));
}

/* ---------- helpers ---------- */

function payload_(auth) {
  const state = {};
  rows_(sheet_(SH_STATE)).forEach(r => {
    if (!r[0]) return;
    try { state[r[0]] = JSON.parse(r[1]); } catch (e) { state[r[0]] = r[1]; }
  });
  const tasks = rows_(sheet_(SH_TASK)).filter(r => r[0]).map(r => ({
    id: String(r[0]), p: String(r[1]), t: String(r[2]), done: r[3] === true || r[3] === 'TRUE',
    at: r[4] instanceof Date ? r[4].getTime() : 0
  }));
  const donors = rows_(sheet_(SH_DON)).filter(r => r[0]).map(r => ({
    id: String(r[0]), nama: String(r[1]), tim: String(r[2]), jenis: String(r[3]),
    keterangan: String(r[4] || ''), status: String(r[5] || STATUS[0]), nominal: Number(r[6]) || 0
  }));
  // Ringkasan angka saja untuk pengunjung tanpa kode (tanpa nama/alamat donatur)
  const summary = {
    count: donors.length,
    reached: donors.filter(d => d.status !== STATUS[0]).length,
    received: donors.filter(d => d.status === 'Diterima').reduce((s, d) => s + d.nominal, 0)
  };
  const out = { ok: true, auth: auth, state: state, tasks: tasks, summary: summary };
  if (auth) out.donors = donors;
  return out;
}

function authed_(key) {
  const kode = PropertiesService.getScriptProperties().getProperty('KODE');
  return !!kode && kode !== 'ganti-kode-ini' && String(key || '') === kode;
}

function sheet_(def) {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(def[0]);
  if (!s) {
    s = ss.insertSheet(def[0]);
    s.appendRow(def[1]);
    s.setFrozenRows(1);
    s.getRange(1, 1, 1, def[1].length).setFontWeight('bold');
  }
  return s;
}

function rows_(s) {
  const n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, s.getLastColumn()).getValues();
}

function findRow_(s, id) {
  const n = s.getLastRow();
  if (n < 2) return 0;
  const ids = s.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return 0;
}

function upsert_(s, id, row) {
  const r = findRow_(s, id);
  if (r) s.getRange(r, 1, 1, row.length).setValues([row]);
  else s.appendRow(row);
}

function clean_(v, max) {
  return String(v == null ? '' : v).slice(0, max);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
