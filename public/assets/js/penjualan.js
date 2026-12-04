/**
 * Modul Penjualan & Booking Ternak (/public/penjualan.html).
 * Hak akses penuh: Admin / Kasir (Pemilik dialihkan dengan pesan akses terbatas).
 */
(function (global) {
  'use strict';

  var STATUS_LABEL = {
    booking: 'Booking (DP)',
    lunas_menunggu_ambil: 'Lunas (Siap Ambil)',
    selesai: 'Selesai Diambil',
    dibatalkan: 'Dibatalkan',
  };

  var STATUS_BADGE = {
    booking: 'badge-booking',
    lunas_menunggu_ambil: 'badge-tersedia',
    selesai: 'badge-terjual',
    dibatalkan: 'badge-karantina',
  };

  var TIPE_PELANGGAN_LABEL = {
    perorangan: 'Perorangan',
    pedagang: 'Pedagang',
    pedagang_daging: 'Pedagang Daging',
    panitia_kurban: 'Panitia Kurban',
    konsumen_langsung: 'Konsumen Langsung',
    instansi: 'Instansi',
  };

  var state = {
    daftarPenjualan: [],
    pelangganList: [],
    lembuTersedia: [],
    itemRows: [],
    nextRowId: 1,
    activeBayarTx: null,
    activeBatalTx: null,
    modeTransaksi: 'langsung',
    catatanManual: false,
    bayarCatatanManual: false,
  };

  document.addEventListener('DOMContentLoaded', async function () {
    var API = global.TernakAPI;
    var Layout = global.TernakLayout;
    var esc = API.escapeHtml;

    var ctx = await Layout.init({
      activeMenu: 'penjualan',
      pageTitle: 'Beli Langsung & Booking',
      allowedRoles: ['admin_kasir'],
    });
    if (!ctx || ctx.peran !== 'admin_kasir') return;

    var tbody = document.getElementById('pj-tbody');
    var summaryInfo = document.getElementById('pj-summary-info');

    document.getElementById('icon-search-slot').innerHTML = Layout.ICONS.search;
    document.getElementById('icon-plus-slot').innerHTML = Layout.ICONS.plus;
    var iconPlusBooking = document.getElementById('icon-plus-booking-slot');
    if (iconPlusBooking) iconPlusBooking.innerHTML = Layout.ICONS.plus;
    document.getElementById('icon-plus-item-slot').innerHTML = Layout.ICONS.plus;
    var pjKpi1 = document.getElementById('pj-kpi-icon-1');
    var pjKpi2 = document.getElementById('pj-kpi-icon-2');
    var pjKpi3 = document.getElementById('pj-kpi-icon-3');
    var pjKpi4 = document.getElementById('pj-kpi-icon-4');
    if (pjKpi1) pjKpi1.innerHTML = Layout.ICONS.calendar;
    if (pjKpi2) pjKpi2.innerHTML = Layout.ICONS.checkCircle;
    if (pjKpi3) pjKpi3.innerHTML = Layout.ICONS.truck;
    if (pjKpi4) pjKpi4.innerHTML = Layout.ICONS.wallet;
    document.querySelectorAll('.tp-dialog-close').forEach(function (btnClose) {
      btnClose.innerHTML = Layout.ICONS.x;
    });

    var filterQ = document.getElementById('filter-q');
    var filterStatus = document.getElementById('filter-status');
    var filterSkema = document.getElementById('filter-skema');
    var filterMulai = document.getElementById('filter-mulai');
    var filterSelesai = document.getElementById('filter-selesai');
    var statusTabBtns = document.querySelectorAll('[data-status-tab]');

    var formDialog = document.getElementById('pj-form-dialog');
    var detailDialog = document.getElementById('pj-detail-dialog');
    var bayarDialog = document.getElementById('pj-bayar-dialog');
    var batalDialog = document.getElementById('pj-batal-dialog');
    var successDialog = document.getElementById('pj-success-dialog');

    Layout.bindDialog(formDialog);
    Layout.bindDialog(detailDialog);
    Layout.bindDialog(bayarDialog);
    Layout.bindDialog(batalDialog);
    Layout.bindDialog(successDialog);

    var pjForm = document.getElementById('pj-form');
    var pjFormTitle = document.getElementById('pj-form-title');
    var pjAlert = document.getElementById('pj-form-alert');
    var pjAlertText = document.getElementById('pj-form-alert-text');
    var pjTanggal = document.getElementById('pj-tanggal');
    var pjPelanggan = document.getElementById('pj-pelanggan');
    var pjMetode = document.getElementById('pj-metode');
    var pjDpRow = document.getElementById('pj-dp-row');
    var pjDp = document.getElementById('pj-dp');
    var pjRencanaGroup = document.getElementById('pj-rencana-group');
    var pjRencanaAmbil = document.getElementById('pj-rencana-ambil');
    var pjCatatan = document.getElementById('pj-catatan');
    var pjCatatanBadge = document.getElementById('pj-catatan-badge');
    var btnResetCatatanPj = document.getElementById('btn-reset-catatan-pj');
    var itemsContainer = document.getElementById('pj-items-container');
    var stokKosongAlert = document.getElementById('pj-stok-kosong-alert');
    var liveEkorEl = document.getElementById('pj-live-ekor');
    var liveTotalEl = document.getElementById('pj-live-total');
    var liveSisaEl = document.getElementById('pj-live-sisa');
    var btnSimpanPj = document.getElementById('btn-simpan-pj');
    var modeRadios = document.querySelectorAll('input[name="pj-mode-radio"]');

    var btnTogglePelangganBaru = document.getElementById('btn-toggle-pelanggan-baru');
    var quickPelangganPanel = document.getElementById('pj-quick-pelanggan');
    var btnBatalPelangganBaru = document.getElementById('btn-batal-pelanggan-baru');
    var btnSimpanPelangganBaru = document.getElementById('btn-simpan-pelanggan-baru');
    var qpAlert = document.getElementById('qp-alert');
    var qpAlertText = document.getElementById('qp-alert-text');

    function todayISO() {
      var d = new Date();
      var y = d.getFullYear();
      var m = String(d.getMonth() + 1).padStart(2, '0');
      var day = String(d.getDate()).padStart(2, '0');
      return y + '-' + m + '-' + day;
    }

    function tambahHariLokalISO(jumlahHari) {
      var d = new Date();
      d.setDate(d.getDate() + (jumlahHari || 0));
      var y = d.getFullYear();
      var m = String(d.getMonth() + 1).padStart(2, '0');
      var day = String(d.getDate()).padStart(2, '0');
      return y + '-' + m + '-' + day;
    }

    function setAlert(box, textEl, msg) {
      if (!msg) {
        box.hidden = true;
        textEl.textContent = '';
      } else {
        textEl.textContent = msg;
        box.hidden = false;
        if (typeof box.scrollIntoView === 'function') {
          box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }

    function ambilPelangganTerpilih() {
      var pid = Number(pjPelanggan.value);
      return state.pelangganList.find(function (p) { return Number(p.id) === pid; }) || null;
    }

    function perbaruiStatusBadgeCatatan(badgeEl, statusJenis) {
      if (!badgeEl) return;
      badgeEl.classList.remove('is-warning');
      if (statusJenis === 'mismatch') {
        badgeEl.textContent = 'Mode berubah, klik Isi Ulang';
        badgeEl.classList.add('is-warning');
      } else if (statusJenis === true || statusJenis === 'manual') {
        badgeEl.textContent = 'Diedit manual';
      } else {
        badgeEl.textContent = 'Otomatis terisi';
      }
    }

    function susunCatatanOtomatisPenjualan() {
      var pel = ambilPelangganTerpilih();
      var namaPel = pel ? pel.nama_pelanggan : 'Pembeli';
      var metodeLbl = pjMetode.value === 'transfer' ? 'Transfer Bank' : 'Tunai';
      var totalHarga = state.itemRows.reduce(function (sum, row) {
        return sum + (Number(row.harga_jual) > 0 ? Number(row.harga_jual) : 0);
      }, 0);
      var rincianSapi = state.itemRows.map(function (row) {
        var l = row.lembu_id ? cariLembuById(row.lembu_id) : null;
        return l ? (l.ear_tag + ' ' + l.nama_ras) : '';
      }).filter(Boolean);

      var sapiTxt = rincianSapi.length
        ? (state.itemRows.length + ' ekor (' + rincianSapi.join(', ') + ')')
        : (state.itemRows.length + ' ekor');

      if (state.modeTransaksi === 'booking') {
        var dpVal = Number(pjDp.value) > 0 ? Number(pjDp.value) : 0;
        var sisaVal = Math.max(0, totalHarga - dpVal);
        var dpPrefix = dpVal > 0 ? ('Booking DP ' + API.formatRupiah(dpVal)) : 'Booking DP';
        return dpPrefix + ' (' + metodeLbl + ') dari total ' + API.formatRupiah(totalHarga) +
          ', sisa ' + API.formatRupiah(sisaVal) + ' untuk ' + sapiTxt + ' a.n. ' + namaPel +
          (pjRencanaAmbil.value ? '. Rencana ambil: ' + pjRencanaAmbil.value + '.' : '.');
      }

      if (state.modeTransaksi === 'titip') {
        return 'Lunas titip kandang ' + API.formatRupiah(totalHarga) + ' (' + metodeLbl + ') untuk ' +
          sapiTxt + ' a.n. ' + namaPel +
          (pjRencanaAmbil.value ? '. Rencana ambil: ' + pjRencanaAmbil.value + '.' : '.');
      }

      return 'Beli langsung lunas ' + API.formatRupiah(totalHarga) + ' (' + metodeLbl + ') untuk ' +
        sapiTxt + ' a.n. ' + namaPel + ', langsung diambil pada ' + (pjTanggal.value || todayISO()) + '.';
    }

    function segarkanCatatanOtomatisPenjualan() {
      if (state.catatanManual) return;
      pjCatatan.value = susunCatatanOtomatisPenjualan();
      perbaruiStatusBadgeCatatan(pjCatatanBadge, false);
    }

    function setModeTransaksi(mode) {
      if (mode !== 'booking' && mode !== 'titip') {
        mode = 'langsung';
      }
      state.modeTransaksi = mode;
      modeRadios.forEach(function (radio) {
        var checked = radio.value === mode;
        radio.checked = checked;
        var card = radio.closest('.tx-mode-card');
        if (card) card.classList.toggle('is-selected', checked);
      });

      var isDp = mode === 'booking';
      var butuhRencana = mode === 'booking' || mode === 'titip';

      pjDpRow.hidden = !isDp;
      pjDp.required = isDp;
      if (!isDp) {
        pjDp.value = '';
      }

      pjRencanaGroup.hidden = !butuhRencana;
      pjRencanaAmbil.required = butuhRencana;
      if (butuhRencana && !pjRencanaAmbil.value) {
        pjRencanaAmbil.value = tambahHariLokalISO(3);
      }

      if (mode === 'booking') {
        pjFormTitle.textContent = 'Catat Booking (DP)';
        btnSimpanPj.textContent = 'Simpan Booking (DP)';
      } else if (mode === 'titip') {
        pjFormTitle.textContent = 'Catat Lunas Titip Kandang';
        btnSimpanPj.textContent = 'Simpan Lunas Titip Kandang';
      } else {
        pjFormTitle.textContent = 'Catat Beli Langsung (Lunas)';
        btnSimpanPj.textContent = 'Simpan Beli Langsung';
      }

      if (state.catatanManual) {
        var curNote = pjCatatan.value.trim();
        var isAutoPrefixed = curNote.indexOf('Beli langsung lunas') === 0 ||
          curNote.indexOf('Lunas titip kandang') === 0 ||
          curNote.indexOf('Booking DP') === 0;
        if (isAutoPrefixed || curNote === '') {
          state.catatanManual = false;
        } else {
          perbaruiStatusBadgeCatatan(pjCatatanBadge, 'mismatch');
        }
      }

      hitungRingkasanForm();
    }

    function hitungRingkasanForm() {
      var totalHarga = state.itemRows.reduce(function (sum, row) {
        return sum + (Number(row.harga_jual) > 0 ? Number(row.harga_jual) : 0);
      }, 0);

      liveEkorEl.textContent = 'Total: ' + state.itemRows.length + ' Ekor';
      liveTotalEl.textContent = 'Total Harga: ' + API.formatRupiah(totalHarga);

      if (state.modeTransaksi === 'booking') {
        var dpVal = Number(pjDp.value) > 0 ? Number(pjDp.value) : 0;
        var sisa = Math.max(0, totalHarga - dpVal);
        liveSisaEl.textContent = 'Sisa Tagihan setelah DP: ' + API.formatRupiah(sisa);
        liveSisaEl.hidden = false;
      } else {
        liveSisaEl.hidden = true;
      }

      segarkanCatatanOtomatisPenjualan();
    }

    function cariLembuById(id) {
      var target = Number(id);
      return state.lembuTersedia.find(function (l) {
        return Number(l.id) === target;
      }) || null;
    }

    function ambilIdLembuTerpakai(kecualiRowId) {
      var used = {};
      state.itemRows.forEach(function (r) {
        if (r.rowId !== kecualiRowId && r.lembu_id) {
          used[String(r.lembu_id)] = true;
        }
      });
      return used;
    }

    function buatOpsiLembuHtml(selectedId, rowId) {
      var used = ambilIdLembuTerpakai(rowId);
      var opts = '<option value="">-- Pilih Ear Tag Lembu Tersedia --</option>';
      state.lembuTersedia.forEach(function (l) {
        var idStr = String(l.id);
        var isCurrent = String(selectedId) === idStr;
        if (used[idStr] && !isCurrent) return;
        var label = l.ear_tag + ' - ' + l.nama_ras + ' (' + API.formatAngka(l.bobot_terkini_kg) + ' kg, ' + l.nama_kandang + ')' + (Number(l.untuk_kurban) === 1 ? ' [Tersedia Kurban]' : '');
        opts += '<option value="' + esc(idStr) + '"' + (isCurrent ? ' selected' : '') + '>' + esc(label) + '</option>';
      });
      return opts;
    }

    function buatRowState() {
      var used = ambilIdLembuTerpakai(-1);
      var kandidat = state.lembuTersedia.find(function (l) {
        return !used[String(l.id)];
      });
      return {
        rowId: state.nextRowId++,
        lembu_id: kandidat ? String(kandidat.id) : '',
        harga_jual: kandidat ? String(Math.round(Number(kandidat.estimasi_nilai_pasar || kandidat.harga_beli || 0))) : '',
      };
    }

    function renderItemRows() {
      if (!state.lembuTersedia.length) {
        stokKosongAlert.hidden = false;
        itemsContainer.innerHTML = '';
        btnSimpanPj.disabled = true;
        hitungRingkasanForm();
        return;
      }

      stokKosongAlert.hidden = true;
      btnSimpanPj.disabled = false;

      if (!state.itemRows.length) {
        state.itemRows.push(buatRowState());
      }

      itemsContainer.innerHTML = state.itemRows.map(function (row, idx) {
        var lembuObj = row.lembu_id ? cariLembuById(row.lembu_id) : null;
        var acuanHtml = lembuObj
          ? 'Acuan pasar: ' + esc(API.formatRupiah(lembuObj.estimasi_nilai_pasar)) + ' (Beli: ' + esc(API.formatRupiah(lembuObj.harga_beli)) + ')'
          : 'Pilih lembu untuk melihat acuan harga pasar.';

        var thumbHtml = lembuObj
          ? '<img class="breed-thumb" src="' + esc(API.getFotoRas(lembuObj.kode_ras, lembuObj.nama_ras)) + '" alt="' + esc(lembuObj.nama_ras) + '">'
          : '';

        return (
          '<div class="tx-item-card" data-row-id="' + row.rowId + '">' +
            '<div class="tx-item-header">' +
              '<div class="breed-cell">' +
                thumbHtml +
                '<span class="tx-item-title">Lembu #' + (idx + 1) + (lembuObj ? ' · ' + esc(lembuObj.ear_tag) + ' (' + esc(lembuObj.nama_ras) + ')' : '') + '</span>' +
                (lembuObj && Number(lembuObj.untuk_kurban) === 1 ? '<span class="badge badge-kurban">Tersedia untuk Kurban</span>' : '') +
              '</div>' +
              '<div style="display:flex; align-items:center; gap:var(--space-2);">' +
                '<span class="tx-item-subtotal tabular-nums" data-row-subtotal>' + esc(API.formatRupiah(Number(row.harga_jual) || 0)) + '</span>' +
                (state.itemRows.length > 1
                  ? '<button type="button" class="btn btn-secondary btn-sm btn-hapus-baris-pj" data-row-id="' + row.rowId + '">Hapus</button>'
                  : '') +
              '</div>' +
            '</div>' +
            '<div class="tx-item-grid">' +
              '<div class="form-group tx-item-col-2">' +
                '<label class="form-label" for="pj-lembu-' + row.rowId + '">Pilih Lembu (Stok Tersedia)</label>' +
                '<select id="pj-lembu-' + row.rowId + '" class="form-control pj-lembu-select" data-row-id="' + row.rowId + '" required>' +
                  buatOpsiLembuHtml(row.lembu_id, row.rowId) +
                '</select>' +
                '<span class="form-hint">' + acuanHtml + '</span>' +
              '</div>' +
              '<div class="form-group tx-item-col-2">' +
                '<label class="form-label" for="pj-harga-' + row.rowId + '">Harga Jual Disepakati (Rp)</label>' +
                '<input type="number" id="pj-harga-' + row.rowId + '" class="form-control pj-harga-input" data-row-id="' + row.rowId + '" min="1" step="1000" value="' + esc(row.harga_jual) + '" required>' +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      hitungRingkasanForm();
    }

    function isiDropdownPelanggan(selectedId) {
      var optHtml = '<option value="">-- Pilih Pembeli / Pelanggan --</option>';
      state.pelangganList.forEach(function (p) {
        var tipe = TIPE_PELANGGAN_LABEL[p.tipe_pelanggan] || p.tipe_pelanggan;
        optHtml += '<option value="' + esc(p.id) + '">' + esc(p.nama_pelanggan) + ' (' + esc(tipe) + ' - ' + esc(p.kontak) + ')</option>';
      });
      pjPelanggan.innerHTML = optHtml;
      if (selectedId) {
        pjPelanggan.value = String(selectedId);
      }
    }

    async function muatOpsiMaster() {
      var results = await Promise.all([
        API.request('/pelanggan.php?status=1'),
        API.request('/lembu.php?status=tersedia'),
      ]);

      state.pelangganList = (results[0].data && results[0].data.items) || [];
      state.lembuTersedia = (results[1].data && results[1].data.items) || [];
      isiDropdownPelanggan();
    }

    function renderRingkasan(ringkasan) {
      var r = ringkasan || {};
      var jmlBooking = Number(r.jml_booking || 0);
      var jmlSiap = Number(r.jml_siap_ambil || 0);
      var jmlSelesai = Number(r.jml_selesai || 0);
      var jmlBatal = Number(r.jml_dibatalkan || 0);

      document.getElementById('pj-kpi-booking').textContent = jmlBooking + ' Transaksi';
      document.getElementById('pj-kpi-piutang').textContent = 'Sisa tagihan: ' + API.formatRupiah(r.total_piutang_booking || 0);
      document.getElementById('pj-kpi-siap-ambil').textContent = jmlSiap + ' Transaksi';
      document.getElementById('pj-kpi-selesai').textContent = jmlSelesai + ' Transaksi';
      document.getElementById('pj-kpi-uang-masuk').textContent = API.formatRupiah(r.total_uang_masuk || 0);

      var allEl = document.getElementById('tab-count-all');
      if (allEl) allEl.textContent = String(jmlBooking + jmlSiap + jmlSelesai + jmlBatal);
      var bEl = document.getElementById('tab-count-booking');
      if (bEl) bEl.textContent = String(jmlBooking);
      var sEl = document.getElementById('tab-count-siap');
      if (sEl) sEl.textContent = String(jmlSiap);
      var slEl = document.getElementById('tab-count-selesai');
      if (slEl) slEl.textContent = String(jmlSelesai);
      var btEl = document.getElementById('tab-count-batal');
      if (btEl) btEl.textContent = String(jmlBatal);
    }

    function sinkronTabStatus() {
      var cur = filterStatus.value || '';
      statusTabBtns.forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn.getAttribute('data-status-tab') === cur ? 'true' : 'false');
      });
    }

    function renderTabel(items) {
      if (!items.length) {
        summaryInfo.textContent = '0 transaksi ditampilkan';
        Layout.renderTableState(tbody, 7, 'empty', 'Belum ada transaksi penjualan atau booking sesuai filter.');
        return;
      }

      summaryInfo.textContent = items.length + ' transaksi ditampilkan';

      tbody.innerHTML = items.map(function (tx) {
        var badgeCls = STATUS_BADGE[tx.status_transaksi] || 'badge-netral';
        var statusTxt = STATUS_LABEL[tx.status_transaksi] || tx.status_transaksi;
        var skemaTxt = tx.skema_pembayaran === 'dp_booking' ? 'DP / Booking' : 'Langsung Lunas';

        var subInfoTanggal = '';
        if (tx.status_transaksi === 'selesai' && tx.tanggal_diambil) {
          subInfoTanggal = '<div class="td-meta">Diambil: ' + esc(String(tx.tanggal_diambil).slice(0, 10)) + '</div>';
        } else if (tx.tanggal_rencana_ambil && tx.status_transaksi !== 'dibatalkan') {
          subInfoTanggal = '<div class="td-meta">Rencana ambil: ' + esc(tx.tanggal_rencana_ambil) + '</div>';
        }

        var infoBayar =
          '<div><strong>' + esc(API.formatRupiah(tx.total_harga)) + '</strong></div>' +
          '<div class="td-meta">Masuk: ' + esc(API.formatRupiah(tx.total_dibayar)) + '</div>';
        if (tx.sisa_pembayaran > 0 && tx.status_transaksi !== 'dibatalkan') {
          infoBayar += '<div class="td-meta" style="color:var(--color-danger-text); font-weight:600;">Sisa: ' + esc(API.formatRupiah(tx.sisa_pembayaran)) + '</div>';
        }

        var tombolAksi = '';

        if (tx.status_transaksi === 'booking') {
          tombolAksi +=
            '<button type="button" class="btn btn-primary btn-sm btn-bayar-pj" data-id="' + esc(tx.id) + '">' +
              Layout.ICONS.currency + ' <span>Bayar / Lunasi</span>' +
            '</button>';
        } else if (tx.status_transaksi === 'lunas_menunggu_ambil') {
          tombolAksi +=
            '<button type="button" class="btn btn-primary btn-sm btn-serahkan-pj" data-id="' + esc(tx.id) + '">' +
              Layout.ICONS.checkCircle + ' <span>Serahkan</span>' +
            '</button>';
        } else if (tx.status_transaksi === 'selesai' && tx.no_surat_jalan) {
          tombolAksi +=
            '<a class="btn btn-tonal btn-sm" href="cetak/surat-jalan.html?id=' + esc(tx.id) + '" target="_blank" rel="noopener">' +
              Layout.ICONS.printer + ' <span>Surat Jalan</span>' +
            '</a>';
        }

        tombolAksi +=
          '<button type="button" class="btn btn-secondary btn-sm btn-detail-pj" data-id="' + esc(tx.id) + '">' +
            Layout.ICONS.eye + ' <span>Detail &amp; Cetak</span>' +
          '</button>';

        if (tx.status_transaksi === 'booking' || tx.status_transaksi === 'lunas_menunggu_ambil') {
          tombolAksi +=
            '<button type="button" class="btn btn-ghost btn-sm btn-batal-pj" data-id="' + esc(tx.id) + '" title="Batalkan booking">' +
              Layout.ICONS.xCircle + ' <span>Batal</span>' +
            '</button>';
        }

        return (
          '<tr>' +
            '<td data-label="No. Faktur &amp; SJ">' +
              '<div class="cell-code">' + esc(tx.no_faktur) + '</div>' +
              '<div class="td-meta">' + esc(skemaTxt) + (tx.no_surat_jalan ? ' · ' + esc(tx.no_surat_jalan) : '') + '</div>' +
            '</td>' +
            '<td data-label="Tanggal">' +
              '<div>' + esc(tx.tanggal_penjualan) + '</div>' +
              subInfoTanggal +
            '</td>' +
            '<td data-label="Pelanggan">' +
              '<div style="font-weight:600;">' + esc(tx.nama_pelanggan) + '</div>' +
              '<div class="td-meta">' + esc(TIPE_PELANGGAN_LABEL[tx.tipe_pelanggan] || tx.tipe_pelanggan) + ' · ' + esc(tx.kontak_pelanggan) + '</div>' +
              (tx.catatan ? '<div class="trx-note-preview">' + esc(tx.catatan) + '</div>' : '') +
            '</td>' +
            '<td data-label="Ekor" class="tabular-nums">' + esc(tx.total_ekor) + ' ekor</td>' +
            '<td data-label="Nilai &amp; Pembayaran" class="tabular-nums">' + infoBayar + '</td>' +
            '<td data-label="Status"><span class="badge ' + badgeCls + '">' + esc(statusTxt) + '</span></td>' +
            '<td data-label="Aksi" class="td-actions"><div class="table-actions">' + tombolAksi + '</div></td>' +
          '</tr>'
        );
      }).join('');
    }

    async function muatDaftarPenjualan() {
      Layout.renderTableState(tbody, 7, 'loading', 'Memuat data penjualan dan booking...');
      var qs = new URLSearchParams();
      if (filterQ.value.trim()) qs.set('q', filterQ.value.trim());
      if (filterStatus.value) qs.set('status', filterStatus.value);
      if (filterSkema.value) qs.set('skema_pembayaran', filterSkema.value);
      if (filterMulai.value) qs.set('tanggal_mulai', filterMulai.value);
      if (filterSelesai.value) qs.set('tanggal_selesai', filterSelesai.value);

      try {
        var res = await API.request('/penjualan.php?' + qs.toString());
        state.daftarPenjualan = (res.data && res.data.items) || [];
        renderRingkasan(res.data && res.data.ringkasan);
        renderTabel(state.daftarPenjualan);
      } catch (err) {
        Layout.renderTableState(tbody, 7, 'error', err.message || 'Gagal memuat transaksi penjualan.');
      }
    }

    async function bukaFormTambah(opsi) {
      var cfg = opsi || {};
      var modeAwal = cfg.mode || 'langsung';
      var lembuIdAwal = cfg.lembuId ? Number(cfg.lembuId) : null;

      setAlert(pjAlert, pjAlertText, '');
      setAlert(qpAlert, qpAlertText, '');
      quickPelangganPanel.hidden = true;
      btnTogglePelangganBaru.setAttribute('aria-expanded', 'false');

      pjTanggal.value = todayISO();
      pjMetode.value = 'tunai';
      pjCatatan.value = '';
      pjDp.value = '';
      pjRencanaAmbil.value = '';
      state.catatanManual = false;
      state.itemRows = [];

      try {
        await muatOpsiMaster();
      } catch (err) {
        API.showToast(err.message || 'Gagal memuat pelanggan atau sapi tersedia.', 'error');
        return;
      }

      if (lembuIdAwal) {
        var lObj = cariLembuById(lembuIdAwal);
        if (lObj) {
          state.itemRows.push({
            rowId: state.nextRowId++,
            lembu_id: String(lObj.id),
            harga_jual: String(Math.round(Number(lObj.estimasi_nilai_pasar || lObj.harga_beli || 0))),
          });
        } else {
          API.showToast('Sapi yang dipilih sedang tidak berstatus Tersedia.', 'warning');
        }
      }

      renderItemRows();
      setModeTransaksi(modeAwal);
      Layout.openDialog(formDialog, pjPelanggan);
    }

    async function bukaDetail(id) {
      var loadingEl = document.getElementById('pj-detail-loading');
      var alertEl = document.getElementById('pj-detail-alert');
      var alertText = document.getElementById('pj-detail-alert-text');
      var contentEl = document.getElementById('pj-detail-content');
      var gridEl = document.getElementById('pj-detail-grid');
      var itemsTbody = document.getElementById('pj-detail-items-tbody');
      var payTbody = document.getElementById('pj-detail-pay-tbody');
        var batalBox = document.getElementById('pj-detail-batal-box');
        var batalText = document.getElementById('pj-detail-batal-text');
        var catatanBox = document.getElementById('pj-detail-catatan-box');
        var catatanText = document.getElementById('pj-detail-catatan-text');
        var btnFaktur = document.getElementById('btn-cetak-faktur-detail');
        var btnSj = document.getElementById('btn-cetak-sj-detail');

        loadingEl.hidden = false;
        alertEl.hidden = true;
        contentEl.hidden = true;
        batalBox.hidden = true;
        if (catatanBox) catatanBox.hidden = true;
        btnSj.hidden = true;
        Layout.openDialog(detailDialog);

      try {
        var res = await API.request('/penjualan.php?id=' + encodeURIComponent(id));
        var pj = res.data.penjualan;
        var items = res.data.items || [];
        var payments = res.data.pembayaran || [];

        document.getElementById('pj-detail-title').textContent = 'Rincian ' + pj.no_faktur;
        btnFaktur.href = 'cetak/faktur-penjualan.html?id=' + encodeURIComponent(pj.id);
        if (pj.status_transaksi === 'selesai' && pj.no_surat_jalan) {
          btnSj.href = 'cetak/surat-jalan.html?id=' + encodeURIComponent(pj.id);
          btnSj.hidden = false;
        }

        gridEl.innerHTML =
          '<div class="detail-item"><span class="detail-item-label">No. Faktur &amp; SJ</span><span class="detail-item-val">' + esc(pj.no_faktur) + (pj.no_surat_jalan ? ' / ' + esc(pj.no_surat_jalan) : '') + '</span></div>' +
          '<div class="detail-item"><span class="detail-item-label">Status &amp; Skema</span><span class="detail-item-val">' + esc(STATUS_LABEL[pj.status_transaksi] || pj.status_transaksi) + ' (' + esc(pj.skema_pembayaran === 'dp_booking' ? 'DP/Booking' : 'Langsung Lunas') + ')</span></div>' +
          '<div class="detail-item"><span class="detail-item-label">Pelanggan</span><span class="detail-item-val">' + esc(pj.nama_pelanggan) + ' (' + esc(pj.kontak_pelanggan) + ')</span></div>' +
          '<div class="detail-item"><span class="detail-item-label">Tanggal Transaksi</span><span class="detail-item-val">' + esc(pj.tanggal_penjualan) + '</span></div>' +
          '<div class="detail-item"><span class="detail-item-label">Rencana / Pengambilan</span><span class="detail-item-val">' + esc(pj.tanggal_diambil || pj.tanggal_rencana_ambil || '-') + '</span></div>' +
          '<div class="detail-item"><span class="detail-item-label">Total / Masuk / Sisa</span><span class="detail-item-val tabular-nums">' + esc(API.formatRupiah(pj.total_harga)) + ' / ' + esc(API.formatRupiah(pj.total_dibayar)) + ' / ' + esc(API.formatRupiah(pj.sisa_pembayaran)) + '</span></div>';

        if (pj.status_transaksi === 'dibatalkan' && pj.alasan_batal) {
          batalText.textContent = 'Transaksi dibatalkan (' + (pj.dibatalkan_at || '-') + '): ' + pj.alasan_batal;
          batalBox.hidden = false;
        }
        if (catatanBox && catatanText && pj.catatan) {
          catatanText.textContent = 'Catatan Transaksi: ' + pj.catatan;
          catatanBox.hidden = false;
        }

        itemsTbody.innerHTML = items.map(function (it) {
          var jk = it.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
          var kunciBadge = it.is_aktif === 1
            ? '<span class="badge badge-booking">Terkunci di Faktur</span>'
            : '<span class="badge badge-nonaktif">Kunci Dilepas</span>';
          return (
            '<tr>' +
              '<td data-label="Ear Tag" class="cell-code">' + esc(it.ear_tag) + '</td>' +
              '<td data-label="Ras &amp; Profil">' + esc(it.nama_ras) + ' (' + esc(jk) + ', ' + esc(it.umur_bulan) + ' bln)</td>' +
              '<td data-label="Bobot Jual" class="tabular-nums">' + esc(API.formatAngka(it.bobot_saat_jual_kg)) + ' kg</td>' +
              '<td data-label="Kandang">' + esc(it.nama_kandang) + '</td>' +
              '<td data-label="Harga Jual" class="tabular-nums">' + esc(API.formatRupiah(it.harga_jual)) + '</td>' +
              '<td data-label="Status Kunci">' + kunciBadge + '</td>' +
            '</tr>'
          );
        }).join('');

        payTbody.innerHTML = payments.map(function (pb) {
          return (
            '<tr>' +
              '<td data-label="No. Kwitansi" class="cell-code">' + esc(pb.no_kwitansi) + '</td>' +
              '<td data-label="Tanggal">' + esc(pb.tanggal_bayar) + '</td>' +
              '<td data-label="Jenis &amp; Metode">' + esc(String(pb.jenis_pembayaran).toUpperCase()) + ' (' + esc(pb.metode_pembayaran) + ')</td>' +
              '<td data-label="Nominal" class="tabular-nums">' + esc(API.formatRupiah(pb.jumlah_bayar)) + '</td>' +
              '<td data-label="Petugas">' + esc(pb.nama_petugas) + '</td>' +
              '<td data-label="Cetak" class="td-actions"><a class="btn btn-tonal btn-sm" href="cetak/kwitansi.html?pembayaran_id=' + esc(pb.id) + '" target="_blank" rel="noopener">Cetak Kwitansi</a></td>' +
            '</tr>'
          );
        }).join('');

        contentEl.hidden = false;
      } catch (err) {
        alertText.textContent = err.message || 'Gagal memuat detail penjualan.';
        alertEl.hidden = false;
      } finally {
        loadingEl.hidden = true;
      }
    }

    function bukaDialogBayar(tx) {
      state.activeBayarTx = tx;
      var bayarAlert = document.getElementById('pj-bayar-alert');
      var bayarAlertText = document.getElementById('pj-bayar-alert-text');
      setAlert(bayarAlert, bayarAlertText, '');

      document.getElementById('pj-bayar-info').innerHTML =
        '<div class="detail-item"><span class="detail-item-label">No. Faktur</span><span class="detail-item-val">' + esc(tx.no_faktur) + '</span></div>' +
        '<div class="detail-item"><span class="detail-item-label">Pelanggan</span><span class="detail-item-val">' + esc(tx.nama_pelanggan) + '</span></div>' +
        '<div class="detail-item"><span class="detail-item-label">Sudah Dibayar</span><span class="detail-item-val tabular-nums">' + esc(API.formatRupiah(tx.total_dibayar)) + '</span></div>' +
        '<div class="detail-item"><span class="detail-item-label">Sisa Tagihan</span><span class="detail-item-val tabular-nums" style="color:var(--color-danger-text);">' + esc(API.formatRupiah(tx.sisa_pembayaran)) + '</span></div>';

      var inputJumlah = document.getElementById('bayar-jumlah');
      inputJumlah.max = String(tx.sisa_pembayaran);
      inputJumlah.value = String(Math.round(tx.sisa_pembayaran));
      document.getElementById('bayar-maks-hint').textContent = 'Maksimal sebesar sisa tagihan (' + API.formatRupiah(tx.sisa_pembayaran) + ').';
      document.getElementById('bayar-metode').value = 'tunai';
      state.bayarCatatanManual = false;
      var chkAmbil = document.getElementById('bayar-langsung-ambil');
      chkAmbil.checked = true;
      syncAmbilCheckboxBayar();

      Layout.openDialog(bayarDialog, inputJumlah);
    }

    function susunCatatanOtomatisBayar() {
      if (!state.activeBayarTx) return '';
      var tx = state.activeBayarTx;
      var nominal = Number(document.getElementById('bayar-jumlah').value) || 0;
      var metode = document.getElementById('bayar-metode').value === 'transfer' ? 'Transfer Bank' : 'Tunai';
      var sisaTotal = Number(tx.sisa_pembayaran) || 0;
      var isLunas = Math.abs(nominal - sisaTotal) < 1 || nominal >= sisaTotal;
      var langsungAmbil = document.getElementById('bayar-langsung-ambil').checked;

      if (isLunas) {
        return 'Pelunasan faktur ' + tx.no_faktur + ' (' + tx.nama_pelanggan + ') sebesar ' +
          API.formatRupiah(nominal) + ' (' + metode + ')' +
          (langsungAmbil ? ', sapi langsung diambil.' : ', menunggu pengambilan.');
      }

      var sisaBaru = Math.max(0, sisaTotal - nominal);
      return 'Cicilan faktur ' + tx.no_faktur + ' (' + tx.nama_pelanggan + ') sebesar ' +
        API.formatRupiah(nominal) + ' (' + metode + '), sisa tagihan ' + API.formatRupiah(sisaBaru) + '.';
    }

    function segarkanCatatanOtomatisBayar() {
      if (state.bayarCatatanManual) return;
      var inputCat = document.getElementById('bayar-catatan');
      var badgeCat = document.getElementById('bayar-catatan-badge');
      if (inputCat) inputCat.value = susunCatatanOtomatisBayar();
      perbaruiStatusBadgeCatatan(badgeCat, false);
    }

    function syncAmbilCheckboxBayar() {
      if (!state.activeBayarTx) return;
      var nominal = Number(document.getElementById('bayar-jumlah').value) || 0;
      var isLunas = Math.abs(nominal - Number(state.activeBayarTx.sisa_pembayaran)) < 1 || nominal >= Number(state.activeBayarTx.sisa_pembayaran);
      var wrap = document.getElementById('bayar-ambil-wrap');
      var chk = document.getElementById('bayar-langsung-ambil');
      wrap.hidden = !isLunas;
      if (!isLunas) {
        chk.checked = false;
      }
      segarkanCatatanOtomatisBayar();
    }

    function bukaDialogBatal(tx) {
      state.activeBatalTx = tx;
      setAlert(document.getElementById('pj-batal-alert'), document.getElementById('pj-batal-alert-text'), '');
      document.getElementById('batal-faktur-label').textContent = tx.no_faktur + ' (' + tx.nama_pelanggan + ')';
      var alasanInput = document.getElementById('batal-alasan');
      alasanInput.value = '';
      Layout.openDialog(batalDialog, alasanInput);
    }

    async function konfirmasiSerahkan(tx) {
      var ok = await Layout.confirmDialog({
        judul: 'Konfirmasi Penyerahan Ternak',
        pesan: 'Serahkan ' + tx.total_ekor + ' ekor lembu pada faktur ' + tx.no_faktur + ' kepada ' + tx.nama_pelanggan + '? Status ternak akan berubah menjadi Terjual dan Surat Jalan diterbitkan.',
        labelSetuju: 'Ya, Serahkan & Terbitkan Surat Jalan',
      });
      if (!ok) return;

      try {
        var res = await API.request('/penjualan.php?action=serahkan', {
          method: 'POST',
          body: { action: 'serahkan', id: tx.id },
        });
        API.showToast(res.message || 'Ternak diserahkan dan Surat Jalan diterbitkan.', 'success');
        await muatDaftarPenjualan();
      } catch (err) {
        API.showToast(err.message || 'Gagal memproses penyerahan ternak.', 'error');
      }
    }

    // Event bindings filter
    var muatDebounce = API.debounce(muatDaftarPenjualan, 250);
    filterQ.addEventListener('input', muatDebounce);
    filterStatus.addEventListener('change', function () {
      sinkronTabStatus();
      muatDaftarPenjualan();
    });
    filterSkema.addEventListener('change', muatDaftarPenjualan);
    filterMulai.addEventListener('change', muatDaftarPenjualan);
    filterSelesai.addEventListener('change', muatDaftarPenjualan);

    statusTabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        filterStatus.value = btn.getAttribute('data-status-tab') || '';
        sinkronTabStatus();
        muatDaftarPenjualan();
      });
    });

    document.getElementById('btn-beli-langsung').addEventListener('click', function () {
      bukaFormTambah({ mode: 'langsung' });
    });
    document.getElementById('btn-booking-dp').addEventListener('click', function () {
      bukaFormTambah({ mode: 'booking' });
    });

    modeRadios.forEach(function (radio) {
      radio.addEventListener('change', function () {
        setModeTransaksi(radio.value);
      });
    });

    pjTanggal.addEventListener('change', segarkanCatatanOtomatisPenjualan);
    pjPelanggan.addEventListener('change', segarkanCatatanOtomatisPenjualan);
    pjMetode.addEventListener('change', segarkanCatatanOtomatisPenjualan);
    pjRencanaAmbil.addEventListener('change', segarkanCatatanOtomatisPenjualan);
    pjDp.addEventListener('input', hitungRingkasanForm);

    pjCatatan.addEventListener('input', function () {
      state.catatanManual = pjCatatan.value.trim() !== '';
      perbaruiStatusBadgeCatatan(pjCatatanBadge, state.catatanManual);
    });
    btnResetCatatanPj.addEventListener('click', function () {
      state.catatanManual = false;
      segarkanCatatanOtomatisPenjualan();
    });

    document.querySelectorAll('.dp-preset-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var persen = Number(btn.getAttribute('data-dp-persen')) || 30;
        var totalHarga = state.itemRows.reduce(function (sum, row) {
          return sum + (Number(row.harga_jual) > 0 ? Number(row.harga_jual) : 0);
        }, 0);
        if (totalHarga <= 1000) {
          API.showToast('Pilih sapi dan isi harga jual terlebih dahulu.', 'warning');
          return;
        }
        var nominal = Math.round((totalHarga * (persen / 100)) / 1000) * 1000;
        if (nominal >= totalHarga) {
          nominal = Math.max(1000, totalHarga - 1000);
        }
        pjDp.value = String(nominal);
        hitungRingkasanForm();
      });
    });

    // Quick-add pelanggan baru di dalam form penjualan
    function tutupPanelPelangganBaru() {
      quickPelangganPanel.hidden = true;
      btnTogglePelangganBaru.setAttribute('aria-expanded', 'false');
      setAlert(qpAlert, qpAlertText, '');
    }

    btnTogglePelangganBaru.addEventListener('click', function () {
      var akanBuka = quickPelangganPanel.hidden;
      quickPelangganPanel.hidden = !akanBuka;
      btnTogglePelangganBaru.setAttribute('aria-expanded', akanBuka ? 'true' : 'false');
      setAlert(qpAlert, qpAlertText, '');
      if (akanBuka) {
        document.getElementById('qp-nama').focus();
      }
    });
    btnBatalPelangganBaru.addEventListener('click', tutupPanelPelangganBaru);

    btnSimpanPelangganBaru.addEventListener('click', async function () {
      setAlert(qpAlert, qpAlertText, '');
      var nama = document.getElementById('qp-nama').value.trim();
      var tipe = document.getElementById('qp-tipe').value;
      var kontak = document.getElementById('qp-kontak').value.trim();
      var alamat = document.getElementById('qp-alamat').value.trim();

      if (!nama || !kontak || !alamat) {
        setAlert(qpAlert, qpAlertText, 'Nama pembeli, nomor HP, dan alamat wajib diisi.');
        return;
      }

      btnSimpanPelangganBaru.disabled = true;
      var origTxt = btnSimpanPelangganBaru.textContent;
      btnSimpanPelangganBaru.textContent = 'Menyimpan...';
      try {
        var res = await API.request('/pelanggan.php', {
          method: 'POST',
          body: {
            nama_pelanggan: nama,
            tipe_pelanggan: tipe,
            kontak: kontak,
            alamat: alamat,
          },
        });
        var newId = res.data && res.data.id;
        var pelRes = await API.request('/pelanggan.php?status=1');
        state.pelangganList = (pelRes.data && pelRes.data.items) || [];
        isiDropdownPelanggan(newId);
        document.getElementById('qp-nama').value = '';
        document.getElementById('qp-kontak').value = '';
        document.getElementById('qp-alamat').value = '';
        tutupPanelPelangganBaru();
        segarkanCatatanOtomatisPenjualan();
        API.showToast('Pembeli baru disimpan dan langsung dipilih.', 'success');
      } catch (err) {
        setAlert(qpAlert, qpAlertText, err.message || 'Gagal menambah pelanggan baru.');
      } finally {
        btnSimpanPelangganBaru.disabled = false;
        btnSimpanPelangganBaru.textContent = origTxt;
      }
    });

    document.getElementById('btn-tambah-ekor-pj').addEventListener('click', function () {
      if (state.itemRows.length >= state.lembuTersedia.length) {
        API.showToast('Seluruh lembu berstatus Tersedia sudah dimasukkan ke daftar.', 'info');
        return;
      }
      state.itemRows.push(buatRowState());
      renderItemRows();
    });

    itemsContainer.addEventListener('change', function (e) {
      var sel = e.target.closest('.pj-lembu-select');
      if (!sel) return;
      var rowId = Number(sel.getAttribute('data-row-id'));
      var row = state.itemRows.find(function (r) { return r.rowId === rowId; });
      if (!row) return;

      var dlgBody = formDialog.querySelector('.tp-dialog-body');
      var savedScroll = dlgBody ? dlgBody.scrollTop : 0;

      row.lembu_id = sel.value;
      var lembuObj = cariLembuById(sel.value);
      row.harga_jual = lembuObj ? String(Math.round(Number(lembuObj.estimasi_nilai_pasar || lembuObj.harga_beli || 0))) : '';
      renderItemRows();

      if (dlgBody) {
        dlgBody.scrollTop = savedScroll;
      }
      var restoredSel = document.getElementById('pj-lembu-' + rowId);
      if (restoredSel) {
        restoredSel.focus({ preventScroll: true });
      }
    });

    itemsContainer.addEventListener('input', function (e) {
      var inp = e.target.closest('.pj-harga-input');
      if (!inp) return;
      var rowId = Number(inp.getAttribute('data-row-id'));
      var row = state.itemRows.find(function (r) { return r.rowId === rowId; });
      if (!row) return;

      row.harga_jual = inp.value;
      var card = inp.closest('.tx-item-card');
      if (card) {
        var subEl = card.querySelector('[data-row-subtotal]');
        if (subEl) subEl.textContent = API.formatRupiah(Number(row.harga_jual) || 0);
      }
      hitungRingkasanForm();
    });

    itemsContainer.addEventListener('click', function (e) {
      var btnHapus = e.target.closest('.btn-hapus-baris-pj');
      if (!btnHapus) return;
      var rowId = Number(btnHapus.getAttribute('data-row-id'));
      state.itemRows = state.itemRows.filter(function (r) { return r.rowId !== rowId; });
      renderItemRows();
    });

    // Submit Buat Penjualan / Booking
    pjForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      setAlert(pjAlert, pjAlertText, '');

      if (!pjTanggal.value) {
        setAlert(pjAlert, pjAlertText, 'Tanggal transaksi wajib diisi.');
        pjTanggal.focus();
        return;
      }

      if (!pjPelanggan.value) {
        setAlert(pjAlert, pjAlertText, 'Silakan pilih pembeli / pelanggan terlebih dahulu.');
        pjPelanggan.focus();
        return;
      }

      var itemsPayload = [];
      var totalHargaSubmit = 0;
      for (var i = 0; i < state.itemRows.length; i++) {
        var r = state.itemRows[i];
        if (!r.lembu_id) {
          setAlert(pjAlert, pjAlertText, 'Sapi baris #' + (i + 1) + ' belum dipilih.');
          var selErr = document.getElementById('pj-lembu-' + r.rowId);
          if (selErr) selErr.focus();
          return;
        }
        var hargaRow = Number(r.harga_jual);
        if (!(hargaRow > 0)) {
          setAlert(pjAlert, pjAlertText, 'Harga jual sapi baris #' + (i + 1) + ' harus lebih dari 0.');
          var inpErr = document.getElementById('pj-harga-' + r.rowId);
          if (inpErr) inpErr.focus();
          return;
        }
        totalHargaSubmit += hargaRow;
        itemsPayload.push({
          lembu_id: Number(r.lembu_id),
          harga_jual: hargaRow,
        });
      }

      var skemaKirim = state.modeTransaksi === 'booking' ? 'dp_booking' : 'langsung_lunas';
      var sudahDiambilKirim = state.modeTransaksi === 'langsung';

      if (skemaKirim === 'dp_booking') {
        var dpSubmit = Number(pjDp.value);
        if (!(dpSubmit > 0)) {
          setAlert(pjAlert, pjAlertText, 'Nominal Uang Muka / DP wajib diisi lebih dari Rp0.');
          pjDp.focus();
          return;
        }
        if (dpSubmit >= totalHargaSubmit) {
          setAlert(pjAlert, pjAlertText, 'Nominal DP harus lebih kecil dari total harga jual. Untuk bayar penuh, pilih Beli Langsung atau Lunas Titip Kandang.');
          pjDp.focus();
          return;
        }
      }

      if (!pjRencanaGroup.hidden && !pjRencanaAmbil.value) {
        setAlert(pjAlert, pjAlertText, 'Tanggal rencana pengambilan sapi wajib diisi.');
        pjRencanaAmbil.focus();
        return;
      }

      var payload = {
        action: 'buat',
        tanggal_penjualan: pjTanggal.value,
        pelanggan_id: Number(pjPelanggan.value),
        skema_pembayaran: skemaKirim,
        sudah_diambil: sudahDiambilKirim,
        tanggal_rencana_ambil: pjRencanaGroup.hidden ? '' : pjRencanaAmbil.value,
        metode_pembayaran: pjMetode.value,
        jumlah_dp: skemaKirim === 'dp_booking' ? Number(pjDp.value) : null,
        catatan: pjCatatan.value.trim(),
        items: itemsPayload,
      };

      btnSimpanPj.disabled = true;
      var origLabel = btnSimpanPj.textContent;
      btnSimpanPj.textContent = 'Menyimpan...';

      try {
        var res = await API.request('/penjualan.php?action=buat', {
          method: 'POST',
          body: payload,
        });
        var hasil = res.data || {};
        formDialog.close();
        API.showToast(res.message || 'Transaksi penjualan berhasil disimpan.', 'success');
        await muatDaftarPenjualan();

        if (hasil.id) {
          var statusInfo = hasil.status_transaksi === 'booking'
            ? 'Booking (DP)'
            : (hasil.status_transaksi === 'selesai' ? 'Beli Langsung (Lunas & Diambil)' : 'Lunas Titip Kandang');
          document.getElementById('pj-success-text').textContent =
            'Faktur ' + (hasil.no_faktur || '') + ' (' + statusInfo + ') berhasil dicatat. Pilih dokumen yang ingin dicetak:';
          document.getElementById('btn-post-faktur').href = 'cetak/faktur-penjualan.html?id=' + encodeURIComponent(hasil.id);
          var btnPostKw = document.getElementById('btn-post-kwitansi');
          if (hasil.pembayaran_id) {
            btnPostKw.href = 'cetak/kwitansi.html?pembayaran_id=' + encodeURIComponent(hasil.pembayaran_id);
            btnPostKw.hidden = false;
          } else {
            btnPostKw.hidden = true;
          }
          var btnPostSj = document.getElementById('btn-post-sj');
          if (hasil.no_surat_jalan) {
            btnPostSj.href = 'cetak/surat-jalan.html?id=' + encodeURIComponent(hasil.id);
            btnPostSj.hidden = false;
          } else {
            btnPostSj.hidden = true;
          }
          Layout.openDialog(successDialog);
        }
      } catch (err) {
        setAlert(pjAlert, pjAlertText, err.message || 'Gagal menyimpan transaksi penjualan.');
      } finally {
        btnSimpanPj.disabled = false;
        btnSimpanPj.textContent = origLabel;
      }
    });

    var btnPostBaru = document.getElementById('btn-post-baru');
    if (btnPostBaru) {
      btnPostBaru.addEventListener('click', function () {
        successDialog.close();
        bukaFormTambah({ mode: state.modeTransaksi });
      });
    }

    // Aksi baris tabel
    tbody.addEventListener('click', function (e) {
      var btnDetail = e.target.closest('.btn-detail-pj');
      if (btnDetail) {
        bukaDetail(Number(btnDetail.getAttribute('data-id')));
        return;
      }

      var btnBayar = e.target.closest('.btn-bayar-pj');
      if (btnBayar) {
        var idB = Number(btnBayar.getAttribute('data-id'));
        var txB = state.daftarPenjualan.find(function (t) { return Number(t.id) === idB; });
        if (txB) bukaDialogBayar(txB);
        return;
      }

      var btnSerahkan = e.target.closest('.btn-serahkan-pj');
      if (btnSerahkan) {
        var idS = Number(btnSerahkan.getAttribute('data-id'));
        var txS = state.daftarPenjualan.find(function (t) { return Number(t.id) === idS; });
        if (txS) konfirmasiSerahkan(txS);
        return;
      }

      var btnBatal = e.target.closest('.btn-batal-pj');
      if (btnBatal) {
        var idC = Number(btnBatal.getAttribute('data-id'));
        var txC = state.daftarPenjualan.find(function (t) { return Number(t.id) === idC; });
        if (txC) bukaDialogBatal(txC);
      }
    });

    // Form Bayar / Pelunasan DP
    document.getElementById('bayar-jumlah').addEventListener('input', syncAmbilCheckboxBayar);
    document.getElementById('bayar-metode').addEventListener('change', segarkanCatatanOtomatisBayar);
    document.getElementById('bayar-langsung-ambil').addEventListener('change', segarkanCatatanOtomatisBayar);
    document.getElementById('bayar-catatan').addEventListener('input', function () {
      var val = document.getElementById('bayar-catatan').value.trim();
      state.bayarCatatanManual = val !== '';
      perbaruiStatusBadgeCatatan(document.getElementById('bayar-catatan-badge'), state.bayarCatatanManual);
    });
    document.getElementById('btn-reset-catatan-bayar').addEventListener('click', function () {
      state.bayarCatatanManual = false;
      segarkanCatatanOtomatisBayar();
    });
    document.getElementById('btn-isi-lunas').addEventListener('click', function () {
      if (!state.activeBayarTx) return;
      document.getElementById('bayar-jumlah').value = String(Math.round(state.activeBayarTx.sisa_pembayaran));
      syncAmbilCheckboxBayar();
    });

    document.getElementById('pj-bayar-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!state.activeBayarTx) return;
      var bayarAlert = document.getElementById('pj-bayar-alert');
      var bayarAlertText = document.getElementById('pj-bayar-alert-text');
      setAlert(bayarAlert, bayarAlertText, '');

      var btnSave = document.getElementById('btn-simpan-bayar');
      btnSave.disabled = true;
      var orig = btnSave.textContent;
      btnSave.textContent = 'Memproses...';

      try {
        var res = await API.request('/penjualan.php?action=bayar', {
          method: 'POST',
          body: {
            action: 'bayar',
            id: state.activeBayarTx.id,
            jumlah_bayar: Number(document.getElementById('bayar-jumlah').value),
            metode_pembayaran: document.getElementById('bayar-metode').value,
            langsung_ambil: document.getElementById('bayar-langsung-ambil').checked,
            catatan: document.getElementById('bayar-catatan').value.trim(),
          },
        });
        bayarDialog.close();
        API.showToast(res.message || 'Pembayaran berhasil dicatat.', 'success');
        await muatDaftarPenjualan();
      } catch (err) {
        setAlert(bayarAlert, bayarAlertText, err.message || 'Gagal mencatat pembayaran.');
      } finally {
        btnSave.disabled = false;
        btnSave.textContent = orig;
      }
    });

    // Form Batalkan Booking
    document.getElementById('pj-batal-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!state.activeBatalTx) return;
      var batalAlert = document.getElementById('pj-batal-alert');
      var batalAlertText = document.getElementById('pj-batal-alert-text');
      setAlert(batalAlert, batalAlertText, '');

      var btnCancel = document.getElementById('btn-konfirmasi-batal');
      btnCancel.disabled = true;
      var orig = btnCancel.textContent;
      btnCancel.textContent = 'Membatalkan...';

      try {
        var res = await API.request('/penjualan.php?action=batalkan', {
          method: 'POST',
          body: {
            action: 'batalkan',
            id: state.activeBatalTx.id,
            alasan_batal: document.getElementById('batal-alasan').value.trim(),
          },
        });
        batalDialog.close();
        API.showToast(res.message || 'Booking berhasil dibatalkan.', 'success');
        await muatDaftarPenjualan();
      } catch (err) {
        setAlert(batalAlert, batalAlertText, err.message || 'Gagal membatalkan transaksi.');
      } finally {
        btnCancel.disabled = false;
        btnCancel.textContent = orig;
      }
    });

    await muatDaftarPenjualan();

    // Pintasan URL dari Dashboard atau Katalog Stok (?mode=langsung|booking|titip&lembu_id=...)
    var urlParams = new URLSearchParams(global.location.search);
    var urlMode = urlParams.get('mode');
    var urlLembuId = urlParams.get('lembu_id');
    if (urlMode === 'langsung' || urlMode === 'booking' || urlMode === 'titip' || urlLembuId) {
      if (global.history && typeof global.history.replaceState === 'function') {
        global.history.replaceState(null, '', global.location.pathname);
      }
      bukaFormTambah({
        mode: urlMode || 'langsung',
        lembuId: urlLembuId ? Number(urlLembuId) : null,
      });
    }
  });
}(window));
