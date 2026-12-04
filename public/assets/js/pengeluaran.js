/**
 * Modul Pengeluaran Operasional Peternakan (/public/pengeluaran.html).
 * Akses khusus Admin / Kasir.
 */
(function (global) {
  'use strict';

  var state = {
    items: [],
    kategoriList: [],
    editId: null,
    batalTarget: null,
  };

  document.addEventListener('DOMContentLoaded', async function () {
    var API = global.TernakAPI;
    var Layout = global.TernakLayout;
    var esc = API.escapeHtml;

    var ctx = await Layout.init({
      activeMenu: 'pengeluaran',
      pageTitle: 'Pengeluaran Operasional',
      allowedRoles: ['admin_kasir'],
    });
    if (!ctx || ctx.peran !== 'admin_kasir') return;

    document.getElementById('icon-search-slot').innerHTML = Layout.ICONS.search;
    document.getElementById('icon-plus-slot').innerHTML = Layout.ICONS.plus;
    var pgk1 = document.getElementById('pg-kpi-icon-1');
    var pgk2 = document.getElementById('pg-kpi-icon-2');
    var pgk3 = document.getElementById('pg-kpi-icon-3');
    var pgk4 = document.getElementById('pg-kpi-icon-4');
    if (pgk1) pgk1.innerHTML = Layout.ICONS.wallet;
    if (pgk2) pgk2.innerHTML = Layout.ICONS.calendar;
    if (pgk3) pgk3.innerHTML = Layout.ICONS.fileText;
    if (pgk4) pgk4.innerHTML = Layout.ICONS.xCircle;
    document.querySelectorAll('.tp-dialog-close').forEach(function (b) {
      b.innerHTML = Layout.ICONS.x;
    });

    var tbody = document.getElementById('pg-tbody');
    var summaryInfo = document.getElementById('pg-summary-info');

    var filterQ = document.getElementById('filter-q');
    var filterKategori = document.getElementById('filter-kategori');
    var filterStatus = document.getElementById('filter-status');
    var filterMulai = document.getElementById('filter-mulai');
    var filterSelesai = document.getElementById('filter-selesai');

    var formDialog = document.getElementById('pg-form-dialog');
    var batalDialog = document.getElementById('pg-batal-dialog');
    Layout.bindDialog(formDialog);
    Layout.bindDialog(batalDialog);

    var pgForm = document.getElementById('pg-form');
    var pgAlert = document.getElementById('pg-form-alert');
    var pgAlertText = document.getElementById('pg-form-alert-text');
    var pgTanggal = document.getElementById('pg-tanggal');
    var pgKategori = document.getElementById('pg-kategori');
    var pgUraian = document.getElementById('pg-uraian');
    var pgNominal = document.getElementById('pg-nominal');
    var pgMetode = document.getElementById('pg-metode');
    var pgKandang = document.getElementById('pg-kandang');
    var pgLembu = document.getElementById('pg-lembu');
    var pgCatatan = document.getElementById('pg-catatan');
    var btnSimpan = document.getElementById('btn-simpan-pg');

    function todayISO() {
      var d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function setAlert(box, textEl, msg) {
      if (!msg) {
        box.hidden = true;
        textEl.textContent = '';
      } else {
        textEl.textContent = msg;
        box.hidden = false;
      }
    }

    async function muatReferensiKandangDanLembu() {
      var results = await Promise.all([
        API.request('/kandang.php?status=1'),
        API.request('/lembu.php'),
      ]);

      var kandangs = (results[0].data && results[0].data.items) || [];
      var lembus = (results[1].data && results[1].data.items) || [];

      var kHtml = '<option value="">Biaya Umum (Semua Kandang)</option>';
      kandangs.forEach(function (k) {
        kHtml += '<option value="' + esc(k.id) + '">' + esc(k.kode_kandang) + ' - ' + esc(k.nama_kandang) + '</option>';
      });
      pgKandang.innerHTML = kHtml;

      var lHtml = '<option value="">Tidak Spesifik 1 Ekor</option>';
      lembus.forEach(function (l) {
        lHtml += '<option value="' + esc(l.id) + '">' + esc(l.ear_tag) + ' - ' + esc(l.nama_ras) + ' (' + esc(l.nama_kandang) + ')</option>';
      });
      pgLembu.innerHTML = lHtml;
    }

    function isiOpsiKategori(list) {
      state.kategoriList = list || [];
      var curFilter = filterKategori.value;
      var fHtml = '<option value="">Semua Kategori</option>';
      var mHtml = '<option value="">-- Pilih Kategori Biaya --</option>';

      state.kategoriList.forEach(function (k) {
        fHtml += '<option value="' + esc(k.id) + '">' + esc(k.nama_kategori) + '</option>';
        mHtml += '<option value="' + esc(k.id) + '">' + esc(k.kode_kategori) + ' - ' + esc(k.nama_kategori) + '</option>';
      });

      filterKategori.innerHTML = fHtml;
      filterKategori.value = curFilter;
      pgKategori.innerHTML = mHtml;
    }

    function renderRingkasan(r) {
      var sum = r || {};
      document.getElementById('pg-kpi-aktif').textContent = API.formatRupiah(sum.total_aktif || 0);
      document.getElementById('pg-kpi-bulan').textContent = API.formatRupiah(sum.total_bulan_ini || 0);
      document.getElementById('pg-kpi-jml-aktif').textContent = (sum.jml_aktif || 0) + ' Transaksi';
      document.getElementById('pg-kpi-batal').textContent = (sum.jml_dibatalkan || 0) + ' Catatan';
    }

    function renderTabel(items) {
      if (!items.length) {
        summaryInfo.textContent = '0 pengeluaran ditampilkan';
        Layout.renderTableState(tbody, 7, 'empty', 'Belum ada catatan pengeluaran sesuai filter.');
        return;
      }

      summaryInfo.textContent = items.length + ' pengeluaran ditampilkan';

      tbody.innerHTML = items.map(function (pg) {
        var kaitan = [];
        if (pg.nama_kandang) kaitan.push('Kandang: ' + pg.nama_kandang);
        if (pg.ear_tag) kaitan.push('Lembu: ' + pg.ear_tag);
        if (pg.catatan) kaitan.push(pg.catatan);
        if (pg.status === 'dibatalkan' && pg.alasan_batal) {
          kaitan.push('Alasan batal: ' + pg.alasan_batal);
        }

        var statusBadge = pg.status === 'aktif'
          ? '<span class="badge badge-aktif">Aktif</span>'
          : '<span class="badge badge-karantina">Dibatalkan</span>';

        var aksiHtml = pg.status === 'aktif'
          ? (
              '<button type="button" class="btn btn-secondary btn-sm btn-edit-pg" data-id="' + esc(pg.id) + '">' +
                Layout.ICONS.edit + ' <span>Ubah</span>' +
              '</button>' +
              '<button type="button" class="btn btn-danger btn-sm btn-batal-pg" data-id="' + esc(pg.id) + '">' +
                Layout.ICONS.xCircle + ' <span>Batalkan</span>' +
              '</button>'
            )
          : '<span class="td-meta">Terkunci (Audit)</span>';

        return (
          '<tr>' +
            '<td data-label="No. Bukti">' +
              '<div class="cell-code">' + esc(pg.no_bukti) + '</div>' +
              '<div class="td-meta">Petugas: ' + esc(pg.nama_petugas) + '</div>' +
            '</td>' +
            '<td data-label="Tanggal">' + esc(pg.tanggal_pengeluaran) + '</td>' +
            '<td data-label="Kategori"><span class="badge badge-netral">' + esc(pg.nama_kategori) + '</span></td>' +
            '<td data-label="Uraian &amp; Kaitan">' +
              '<div style="font-weight:600;">' + esc(pg.uraian) + '</div>' +
              (kaitan.length ? '<div class="td-meta">' + esc(kaitan.join(' · ')) + '</div>' : '') +
            '</td>' +
            '<td data-label="Metode &amp; Nominal" class="tabular-nums">' +
              '<div><strong>' + esc(API.formatRupiah(pg.nominal)) + '</strong></div>' +
              '<div class="td-meta">' + esc(pg.metode_pembayaran === 'transfer' ? 'Transfer Bank' : 'Tunai') + '</div>' +
            '</td>' +
            '<td data-label="Status">' + statusBadge + '</td>' +
            '<td data-label="Aksi" class="td-actions"><div class="table-actions">' + aksiHtml + '</div></td>' +
          '</tr>'
        );
      }).join('');
    }

    async function muatDaftar() {
      Layout.renderTableState(tbody, 7, 'loading', 'Memuat catatan pengeluaran...');
      var qs = new URLSearchParams();
      if (filterQ.value.trim()) qs.set('q', filterQ.value.trim());
      if (filterKategori.value) qs.set('kategori_id', filterKategori.value);
      if (filterStatus.value) qs.set('status', filterStatus.value);
      if (filterMulai.value) qs.set('tanggal_mulai', filterMulai.value);
      if (filterSelesai.value) qs.set('tanggal_selesai', filterSelesai.value);

      try {
        var res = await API.request('/pengeluaran.php?' + qs.toString());
        state.items = (res.data && res.data.items) || [];
        isiOpsiKategori((res.data && res.data.kategori_list) || []);
        renderRingkasan(res.data && res.data.ringkasan);
        renderTabel(state.items);
      } catch (err) {
        Layout.renderTableState(tbody, 7, 'error', err.message || 'Gagal memuat daftar pengeluaran.');
      }
    }

    async function bukaForm(pg) {
      setAlert(pgAlert, pgAlertText, '');
      try {
        await muatReferensiKandangDanLembu();
      } catch (err) {
        API.showToast(err.message || 'Gagal memuat daftar kandang/lembu.', 'error');
        return;
      }

      if (pg) {
        state.editId = pg.id;
        document.getElementById('pg-form-title').textContent = 'Ubah Pengeluaran ' + pg.no_bukti;
        pgTanggal.value = pg.tanggal_pengeluaran;
        pgKategori.value = String(pg.kategori_id);
        pgUraian.value = pg.uraian;
        pgNominal.value = String(Math.round(pg.nominal));
        pgMetode.value = pg.metode_pembayaran;
        pgKandang.value = pg.kandang_id ? String(pg.kandang_id) : '';
        pgLembu.value = pg.lembu_id ? String(pg.lembu_id) : '';
        pgCatatan.value = pg.catatan || '';
      } else {
        state.editId = null;
        document.getElementById('pg-form-title').textContent = 'Catat Pengeluaran Operasional';
        pgTanggal.value = todayISO();
        pgKategori.value = state.kategoriList[0] ? String(state.kategoriList[0].id) : '';
        pgUraian.value = '';
        pgNominal.value = '';
        pgMetode.value = 'tunai';
        pgKandang.value = '';
        pgLembu.value = '';
        pgCatatan.value = '';
      }

      Layout.openDialog(formDialog, pgUraian);
    }

    var muatDebounced = API.debounce(muatDaftar, 250);
    filterQ.addEventListener('input', muatDebounced);
    filterKategori.addEventListener('change', muatDaftar);
    filterStatus.addEventListener('change', muatDaftar);
    filterMulai.addEventListener('change', muatDaftar);
    filterSelesai.addEventListener('change', muatDaftar);

    document.getElementById('btn-tambah-pg').addEventListener('click', function () {
      bukaForm(null);
    });

    pgForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      setAlert(pgAlert, pgAlertText, '');

      var action = state.editId ? 'ubah' : 'buat';
      var payload = {
        action: action,
        id: state.editId,
        tanggal_pengeluaran: pgTanggal.value,
        kategori_id: Number(pgKategori.value),
        uraian: pgUraian.value.trim(),
        nominal: Number(pgNominal.value),
        metode_pembayaran: pgMetode.value,
        kandang_id: pgKandang.value ? Number(pgKandang.value) : null,
        lembu_id: pgLembu.value ? Number(pgLembu.value) : null,
        catatan: pgCatatan.value.trim(),
      };

      btnSimpan.disabled = true;
      var orig = btnSimpan.textContent;
      btnSimpan.textContent = 'Menyimpan...';

      try {
        var res = await API.request('/pengeluaran.php?action=' + action, {
          method: 'POST',
          body: payload,
        });
        formDialog.close();
        API.showToast(res.message || 'Pengeluaran berhasil disimpan.', 'success');
        await muatDaftar();
      } catch (err) {
        setAlert(pgAlert, pgAlertText, err.message || 'Gagal menyimpan data pengeluaran.');
      } finally {
        btnSimpan.disabled = false;
        btnSimpan.textContent = orig;
      }
    });

    tbody.addEventListener('click', function (e) {
      var btnEdit = e.target.closest('.btn-edit-pg');
      if (btnEdit) {
        var idEdit = Number(btnEdit.getAttribute('data-id'));
        var rowEdit = state.items.find(function (x) { return Number(x.id) === idEdit; });
        if (rowEdit) bukaForm(rowEdit);
        return;
      }

      var btnBatal = e.target.closest('.btn-batal-pg');
      if (btnBatal) {
        var idBatal = Number(btnBatal.getAttribute('data-id'));
        var rowBatal = state.items.find(function (x) { return Number(x.id) === idBatal; });
        if (!rowBatal) return;
        state.batalTarget = rowBatal;
        setAlert(document.getElementById('pg-batal-alert'), document.getElementById('pg-batal-alert-text'), '');
        document.getElementById('pg-batal-label').textContent = rowBatal.no_bukti + ' (' + API.formatRupiah(rowBatal.nominal) + ')';
        var inp = document.getElementById('pg-batal-alasan');
        inp.value = '';
        Layout.openDialog(batalDialog, inp);
      }
    });

    document.getElementById('pg-batal-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!state.batalTarget) return;
      var bAlert = document.getElementById('pg-batal-alert');
      var bAlertText = document.getElementById('pg-batal-alert-text');
      setAlert(bAlert, bAlertText, '');

      var btnConfirm = document.getElementById('btn-konfirmasi-batal-pg');
      btnConfirm.disabled = true;
      var orig = btnConfirm.textContent;
      btnConfirm.textContent = 'Membatalkan...';

      try {
        var res = await API.request('/pengeluaran.php?action=batalkan', {
          method: 'POST',
          body: {
            action: 'batalkan',
            id: state.batalTarget.id,
            alasan_batal: document.getElementById('pg-batal-alasan').value.trim(),
          },
        });
        batalDialog.close();
        API.showToast(res.message || 'Pengeluaran berhasil dibatalkan.', 'success');
        await muatDaftar();
      } catch (err) {
        setAlert(bAlert, bAlertText, err.message || 'Gagal membatalkan pengeluaran.');
      } finally {
        btnConfirm.disabled = false;
        btnConfirm.textContent = orig;
      }
    });

    muatDaftar();
  });
}(window));
