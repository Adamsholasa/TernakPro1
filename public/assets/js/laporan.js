/**
 * Modul Laporan & Analisis Pemilik (/public/laporan.html).
 * Akses khusus Pemilik (Admin/Kasir ditolak).
 * Mendukung 5 laporan: Stok & Nilai Aset, Pembelian, Penjualan, Pengeluaran, dan Keuangan.
 */
(function (global) {
  'use strict';

  var JUDUL_JENIS = {
    stok: 'Laporan Stok & Nilai Aset Ternak',
    pembelian: 'Laporan Pembelian Ternak Masuk',
    penjualan: 'Laporan Penjualan & Booking Ternak',
    pengeluaran: 'Laporan Pengeluaran Operasional',
    keuangan: 'Laporan Keuangan & Arus Kas Periode',
  };

  var STATUS_LEMBU_LABEL = {
    tersedia: 'Tersedia',
    booking: 'Booking',
    sakit_karantina: 'Sakit / Karantina',
  };

  var STATUS_PJ_LABEL = {
    booking: 'Booking (DP)',
    lunas_menunggu_ambil: 'Lunas (Siap Ambil)',
    selesai: 'Selesai Diambil',
    dibatalkan: 'Dibatalkan',
  };

  var state = {
    jenis: 'stok',
    payload: null,
    filters: {
      tanggal_mulai: '',
      tanggal_selesai: '',
      status: '',
      ras_id: '',
      kandang_id: '',
      untuk_kurban: '',
      pemasok_id: '',
      metode_pembayaran: '',
      pelanggan_id: '',
      kategori_id: '',
    },
    exportData: {
      judul: '',
      headers: [],
      rows: [],
      sheetName: 'Laporan',
    },
  };

  document.addEventListener('DOMContentLoaded', async function () {
    var API = global.TernakAPI;
    var Layout = global.TernakLayout;
    var esc = API.escapeHtml;

    var ctx = await Layout.init({
      activeMenu: 'laporan',
      pageTitle: 'Laporan & Analisis',
      allowedRoles: ['pemilik'],
    });
    if (!ctx || ctx.peran !== 'pemilik') return;

    document.getElementById('icon-pdf-slot').innerHTML = Layout.ICONS.download;
    document.getElementById('icon-xls-slot').innerHTML = Layout.ICONS.download;
    document.getElementById('icon-print-slot').innerHTML = Layout.ICONS.printer;

    var tabButtons = document.querySelectorAll('.report-tab');
    var filtersWrap = document.getElementById('lap-filters-wrap');
    var kpiStrip = document.getElementById('lap-kpi-strip');
    var contentArea = document.getElementById('lap-content-area');

    function defaultBulanIniMulai() {
      var d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
    }

    function defaultHariIni() {
      var d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function renderFilterControls() {
      var opsi = (state.payload && state.payload.opsi_filter) || {};
      var html = '';

      if (state.jenis === 'stok') {
        var rasOpts = '<option value="">Semua Ras</option>';
        (opsi.ras_list || []).forEach(function (r) {
          rasOpts += '<option value="' + esc(r.id) + '"' + (String(state.filters.ras_id) === String(r.id) ? ' selected' : '') + '>' + esc(r.nama_ras) + '</option>';
        });
        var kdgOpts = '<option value="">Semua Kandang</option>';
        (opsi.kandang_list || []).forEach(function (k) {
          kdgOpts += '<option value="' + esc(k.id) + '"' + (String(state.filters.kandang_id) === String(k.id) ? ' selected' : '') + '>' + esc(k.kode_kandang + ' - ' + k.nama_kandang) + '</option>';
        });
        html =
          '<div class="filter-field">' +
            '<label class="form-label" for="lf-status">Status Ternak</label>' +
            '<select id="lf-status" class="form-control">' +
              '<option value="">Semua di Kandang</option>' +
              '<option value="tersedia"' + (state.filters.status === 'tersedia' ? ' selected' : '') + '>Tersedia</option>' +
              '<option value="booking"' + (state.filters.status === 'booking' ? ' selected' : '') + '>Booking</option>' +
              '<option value="sakit_karantina"' + (state.filters.status === 'sakit_karantina' ? ' selected' : '') + '>Sakit / Karantina</option>' +
            '</select>' +
          '</div>' +
          '<div class="filter-field">' +
            '<label class="form-label" for="lf-ras">Ras Lembu</label>' +
            '<select id="lf-ras" class="form-control">' + rasOpts + '</select>' +
          '</div>' +
          '<div class="filter-field">' +
            '<label class="form-label" for="lf-kandang">Kandang</label>' +
            '<select id="lf-kandang" class="form-control">' + kdgOpts + '</select>' +
          '</div>' +
          '<div class="filter-field">' +
            '<label class="form-label" for="lf-kurban">Peruntukan</label>' +
            '<select id="lf-kurban" class="form-control">' +
              '<option value="">Semua Ternak</option>' +
              '<option value="1"' + (state.filters.untuk_kurban === '1' ? ' selected' : '') + '>Tersedia untuk Kurban</option>' +
              '<option value="0"' + (state.filters.untuk_kurban === '0' ? ' selected' : '') + '>Reguler (Non-Kurban)</option>' +
            '</select>' +
          '</div>';
      } else {
        html =
          '<div class="filter-field">' +
            '<label class="form-label" for="lf-mulai">Dari Tanggal</label>' +
            '<input type="date" id="lf-mulai" class="form-control" value="' + esc(state.filters.tanggal_mulai) + '">' +
          '</div>' +
          '<div class="filter-field">' +
            '<label class="form-label" for="lf-selesai">Sampai Tanggal</label>' +
            '<input type="date" id="lf-selesai" class="form-control" value="' + esc(state.filters.tanggal_selesai) + '">' +
          '</div>';

        if (state.jenis === 'pembelian') {
          var pmOpts = '<option value="">Semua Pemasok</option>';
          (opsi.pemasok_list || []).forEach(function (p) {
            pmOpts += '<option value="' + esc(p.id) + '"' + (String(state.filters.pemasok_id) === String(p.id) ? ' selected' : '') + '>' + esc(p.nama_pemasok) + '</option>';
          });
          html +=
            '<div class="filter-field">' +
              '<label class="form-label" for="lf-pemasok">Pemasok</label>' +
              '<select id="lf-pemasok" class="form-control">' + pmOpts + '</select>' +
            '</div>' +
            '<div class="filter-field">' +
              '<label class="form-label" for="lf-metode-pb">Metode Pembayaran</label>' +
              '<select id="lf-metode-pb" class="form-control">' +
                '<option value="">Semua Metode</option>' +
                '<option value="tunai"' + (state.filters.metode_pembayaran === 'tunai' ? ' selected' : '') + '>Tunai</option>' +
                '<option value="transfer"' + (state.filters.metode_pembayaran === 'transfer' ? ' selected' : '') + '>Transfer Bank</option>' +
              '</select>' +
            '</div>';
        } else if (state.jenis === 'penjualan') {
          var plOpts = '<option value="">Semua Pelanggan</option>';
          (opsi.pelanggan_list || []).forEach(function (c) {
            plOpts += '<option value="' + esc(c.id) + '"' + (String(state.filters.pelanggan_id) === String(c.id) ? ' selected' : '') + '>' + esc(c.nama_pelanggan) + '</option>';
          });
          html +=
            '<div class="filter-field">' +
              '<label class="form-label" for="lf-status-pj">Status Transaksi</label>' +
              '<select id="lf-status-pj" class="form-control">' +
                '<option value="">Semua Status</option>' +
                '<option value="booking"' + (state.filters.status === 'booking' ? ' selected' : '') + '>Booking (DP)</option>' +
                '<option value="lunas_menunggu_ambil"' + (state.filters.status === 'lunas_menunggu_ambil' ? ' selected' : '') + '>Lunas (Siap Ambil)</option>' +
                '<option value="selesai"' + (state.filters.status === 'selesai' ? ' selected' : '') + '>Selesai Diambil</option>' +
                '<option value="dibatalkan"' + (state.filters.status === 'dibatalkan' ? ' selected' : '') + '>Dibatalkan</option>' +
              '</select>' +
            '</div>' +
            '<div class="filter-field">' +
              '<label class="form-label" for="lf-pelanggan">Pelanggan</label>' +
              '<select id="lf-pelanggan" class="form-control">' + plOpts + '</select>' +
            '</div>';
        } else if (state.jenis === 'pengeluaran') {
          var katOpts = '<option value="">Semua Kategori</option>';
          (opsi.kategori_list || []).forEach(function (k) {
            katOpts += '<option value="' + esc(k.id) + '"' + (String(state.filters.kategori_id) === String(k.id) ? ' selected' : '') + '>' + esc(k.nama_kategori) + '</option>';
          });
          html +=
            '<div class="filter-field">' +
              '<label class="form-label" for="lf-kategori">Kategori</label>' +
              '<select id="lf-kategori" class="form-control">' + katOpts + '</select>' +
            '</div>' +
            '<div class="filter-field">' +
              '<label class="form-label" for="lf-status-pg">Status</label>' +
              '<select id="lf-status-pg" class="form-control">' +
                '<option value="">Semua Status</option>' +
                '<option value="aktif"' + (state.filters.status === 'aktif' ? ' selected' : '') + '>Aktif</option>' +
                '<option value="dibatalkan"' + (state.filters.status === 'dibatalkan' ? ' selected' : '') + '>Dibatalkan</option>' +
              '</select>' +
            '</div>';
        }
      }

      filtersWrap.innerHTML = html;

      // Bind perubahan filter
      filtersWrap.querySelectorAll('input, select').forEach(function (el) {
        el.addEventListener('change', function () {
          if (el.id === 'lf-status' || el.id === 'lf-status-pj' || el.id === 'lf-status-pg') state.filters.status = el.value;
          if (el.id === 'lf-ras') state.filters.ras_id = el.value;
          if (el.id === 'lf-kandang') state.filters.kandang_id = el.value;
          if (el.id === 'lf-kurban') state.filters.untuk_kurban = el.value;
          if (el.id === 'lf-mulai') state.filters.tanggal_mulai = el.value;
          if (el.id === 'lf-selesai') state.filters.tanggal_selesai = el.value;
          if (el.id === 'lf-pemasok') state.filters.pemasok_id = el.value;
          if (el.id === 'lf-metode-pb') state.filters.metode_pembayaran = el.value;
          if (el.id === 'lf-pelanggan') state.filters.pelanggan_id = el.value;
          if (el.id === 'lf-kategori') state.filters.kategori_id = el.value;
          muatLaporan();
        });
      });
    }

    function buatKartuKpi(kartuList) {
      var ikonSiklus = [
        { icon: Layout.ICONS.clipboard, tone: 'is-forest' },
        { icon: Layout.ICONS.cartIn, tone: 'is-amber' },
        { icon: Layout.ICONS.tag, tone: 'is-sage' },
        { icon: Layout.ICONS.wallet, tone: 'is-amber' },
      ];
      kpiStrip.innerHTML = kartuList.map(function (c, idx) {
        var meta = ikonSiklus[idx % ikonSiklus.length];
        return (
          '<div class="kpi-card">' +
            '<div class="kpi-card-top">' +
              '<span class="kpi-icon-badge ' + meta.tone + '" aria-hidden="true">' + meta.icon + '</span>' +
              '<div class="kpi-card-copy">' +
                '<span class="kpi-label">' + esc(c.label) + '</span>' +
                '<span class="kpi-value tabular-nums">' + esc(c.value) + '</span>' +
              '</div>' +
            '</div>' +
            '<span class="kpi-note">' + esc(c.note) + '</span>' +
          '</div>'
        );
      }).join('');
    }

    function renderLaporanStok(data) {
      var r = data.ringkasan;
      var kpiEkorNote = Number(r.total_kurban || 0) > 0
        ? r.total_kurban + ' ekor kategori kurban'
        : 'Sesuai filter aktif';
      buatKartuKpi([
        { label: 'Total Ternak di Kandang', value: r.total_ekor + ' Ekor', note: kpiEkorNote },
        { label: 'Nilai Perolehan (Harga Beli)', value: API.formatRupiah(r.nilai_perolehan), note: 'Akumulasi modal perolehan stok' },
        { label: 'Estimasi Nilai Pasar', value: API.formatRupiah(r.estimasi_pasar), note: 'Bobot terkini x harga/kg acuan ras' },
        { label: 'Selisih Nilai Estimasi', value: API.formatRupiah(r.potensi_selisih), note: 'Estimasi nilai pasar dikurangi perolehan' },
      ]);

      var statusRows = (data.rekap_status || []).map(function (st) {
        return (
          '<tr>' +
            '<td data-label="Status">' + esc(st.label) + '</td>' +
            '<td data-label="Jumlah" class="tabular-nums">' + esc(st.jumlah_ekor) + ' ekor</td>' +
            '<td data-label="Nilai Perolehan" class="tabular-nums">' + esc(API.formatRupiah(st.nilai_perolehan)) + '</td>' +
            '<td data-label="Estimasi Nilai Pasar" class="tabular-nums">' + esc(API.formatRupiah(st.estimasi_pasar)) + '</td>' +
          '</tr>'
        );
      }).join('');

      var rasRows = (data.rekap_ras || []).map(function (rr) {
        var badge = rr.is_menipis
          ? '<span class="badge badge-booking">Menipis (&lt; ' + esc(rr.ambang_stok_minimal) + ')</span>'
          : '<span class="badge badge-tersedia">Aman (Min ' + esc(rr.ambang_stok_minimal) + ')</span>';
        return (
          '<tr>' +
            '<td data-label="Ras">' + esc(rr.nama_ras) + '</td>' +
            '<td data-label="Tersedia / Kandang" class="tabular-nums">' + esc(rr.jml_tersedia) + ' tersedia / ' + esc(rr.jml_kandang) + ' di kandang</td>' +
            '<td data-label="Status Ambang">' + badge + '</td>' +
            '<td data-label="Acuan / Kg" class="tabular-nums">' + esc(API.formatRupiah(rr.harga_per_kg_acuan)) + '/kg</td>' +
            '<td data-label="Nilai Perolehan" class="tabular-nums">' + esc(API.formatRupiah(rr.nilai_perolehan)) + '</td>' +
            '<td data-label="Estimasi Pasar" class="tabular-nums">' + esc(API.formatRupiah(rr.estimasi_pasar)) + '</td>' +
          '</tr>'
        );
      }).join('');

      var itemRows = (data.items || []).map(function (it) {
        var kurbanLabel = Number(it.untuk_kurban) === 1
          ? '<span class="badge badge-kurban">Kurban</span>'
          : '<span class="td-meta">Reguler</span>';
        return (
          '<tr>' +
            '<td data-label="Ear Tag" class="cell-code">' + esc(it.ear_tag) + '</td>' +
            '<td data-label="Ras">' + esc(it.nama_ras) + '</td>' +
            '<td data-label="Kandang">' + esc(it.nama_kandang) + '</td>' +
            '<td data-label="Bobot Terkini" class="tabular-nums">' + esc(API.formatAngka(it.bobot_terkini_kg)) + ' kg</td>' +
            '<td data-label="Nilai Perolehan" class="tabular-nums">' + esc(API.formatRupiah(it.harga_beli)) + '</td>' +
            '<td data-label="Estimasi Pasar" class="tabular-nums"><strong>' + esc(API.formatRupiah(it.estimasi_nilai_pasar)) + '</strong></td>' +
            '<td data-label="Peruntukan">' + kurbanLabel + '</td>' +
            '<td data-label="Status">' + esc(STATUS_LEMBU_LABEL[it.status] || it.status) + '</td>' +
          '</tr>'
        );
      }).join('');

      contentArea.innerHTML =
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Subtotal Nilai Aset per Status Ternak</strong></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>Status</th><th>Jumlah</th><th>Nilai Perolehan</th><th>Estimasi Nilai Pasar</th></tr></thead>' +
            '<tbody>' + statusRows + '</tbody>' +
          '</table></div>' +
        '</section>' +
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Rekap Stok &amp; Peringatan Ambang Minimal per Ras</strong></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>Ras</th><th>Stok</th><th>Ambang Minimal</th><th>Harga Acuan/Kg</th><th>Nilai Perolehan</th><th>Estimasi Pasar</th></tr></thead>' +
            '<tbody>' + rasRows + '</tbody>' +
          '</table></div>' +
        '</section>' +
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Daftar Individu Ternak di Kandang</strong><span>' + (data.items || []).length + ' ekor</span></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>Ear Tag</th><th>Ras</th><th>Kandang</th><th>Bobot</th><th>Nilai Perolehan</th><th>Estimasi Pasar</th><th>Peruntukan</th><th>Status</th></tr></thead>' +
            '<tbody>' + (itemRows || '<tr><td class="table-state-cell" colspan="8">Tidak ada data ternak sesuai filter.</td></tr>') + '</tbody>' +
          '</table></div>' +
        '</section>';

      state.exportData = {
        judul: JUDUL_JENIS.stok,
        sheetName: 'Laporan_Stok',
        headers: ['Ear Tag', 'Ras', 'Kandang', 'Bobot (kg)', 'Nilai Perolehan', 'Estimasi Pasar', 'Peruntukan', 'Status'],
        rows: (data.items || []).map(function (it) {
          return [
            it.ear_tag,
            it.nama_ras,
            it.nama_kandang,
            API.formatAngka(it.bobot_terkini_kg) + ' kg',
            API.formatRupiah(it.harga_beli),
            API.formatRupiah(it.estimasi_nilai_pasar),
            Number(it.untuk_kurban) === 1 ? 'Kurban' : 'Reguler',
            STATUS_LEMBU_LABEL[it.status] || it.status,
          ];
        }),
      };
    }

    function renderLaporanPembelian(data) {
      var r = data.ringkasan;
      var rata = r.total_ekor > 0 ? Math.round(r.total_nilai / r.total_ekor) : 0;
      buatKartuKpi([
        { label: 'Transaksi Pembelian', value: r.jml_transaksi + ' Nota', note: 'Sesuai rentang filter' },
        { label: 'Total Ternak Masuk', value: r.total_ekor + ' Ekor', note: 'Masuk inventaris kandang' },
        { label: 'Total Nilai Pembelian', value: API.formatRupiah(r.total_nilai), note: 'Tunai: ' + API.formatRupiah(r.total_tunai || 0) + ' · Transfer: ' + API.formatRupiah(r.total_transfer || 0) },
        { label: 'Rata-rata / Ekor', value: API.formatRupiah(rata), note: 'Total pembelian dibagi ekor' },
      ]);

      var rows = (data.items || []).map(function (it) {
        var metodeLabel = it.metode_pembayaran === 'transfer' ? 'Transfer Bank' : 'Tunai';
        return (
          '<tr>' +
            '<td data-label="No. Nota" class="cell-code">' + esc(it.no_nota) + '</td>' +
            '<td data-label="Tanggal">' + esc(it.tanggal_pembelian) + '</td>' +
            '<td data-label="Pemasok">' + esc(it.nama_pemasok) + '</td>' +
            '<td data-label="Jumlah Ekor" class="tabular-nums">' + esc(it.total_ekor) + ' ekor</td>' +
            '<td data-label="Metode">' + esc(metodeLabel) + '</td>' +
            '<td data-label="Total Harga" class="tabular-nums"><strong>' + esc(API.formatRupiah(it.total_harga)) + '</strong></td>' +
            '<td data-label="Petugas">' + esc(it.nama_petugas) + '</td>' +
          '</tr>'
        );
      }).join('');

      contentArea.innerHTML =
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Riwayat Pembelian Ternak</strong><span>' + (data.items || []).length + ' nota</span></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>No. Nota</th><th>Tanggal</th><th>Pemasok</th><th>Ekor</th><th>Metode</th><th>Total Harga</th><th>Petugas</th></tr></thead>' +
            '<tbody>' + (rows || '<tr><td class="table-state-cell" colspan="7">Belum ada transaksi pembelian pada periode ini.</td></tr>') + '</tbody>' +
          '</table></div>' +
        '</section>';

      state.exportData = {
        judul: JUDUL_JENIS.pembelian,
        sheetName: 'Laporan_Pembelian',
        headers: ['No. Nota', 'Tanggal', 'Pemasok', 'Ekor', 'Metode', 'Total Harga', 'Petugas'],
        rows: (data.items || []).map(function (it) {
          return [
            it.no_nota,
            it.tanggal_pembelian,
            it.nama_pemasok,
            it.total_ekor,
            it.metode_pembayaran === 'transfer' ? 'Transfer Bank' : 'Tunai',
            API.formatRupiah(it.total_harga),
            it.nama_petugas,
          ];
        }),
      };
    }

    function renderLaporanPenjualan(data) {
      var r = data.ringkasan;
      buatKartuKpi([
        { label: 'Total Ternak (Aktif)', value: r.total_ekor + ' Ekor', note: r.jml_transaksi + ' faktur tercatat' },
        { label: 'Omzet Penjualan Selesai', value: API.formatRupiah(r.omzet_selesai), note: 'Faktur berstatus Selesai' },
        { label: 'Total Uang Masuk', value: API.formatRupiah(r.total_uang_masuk), note: 'DP + pelunasan non-batal' },
        { label: 'Sisa Piutang Booking', value: API.formatRupiah(r.total_piutang), note: 'Tagihan booking belum lunas' },
      ]);

      var rows = (data.items || []).map(function (it) {
        return (
          '<tr>' +
            '<td data-label="No. Faktur" class="cell-code">' + esc(it.no_faktur) + (it.no_surat_jalan ? '<div class="td-meta">' + esc(it.no_surat_jalan) + '</div>' : '') + '</td>' +
            '<td data-label="Tanggal">' + esc(it.tanggal_penjualan) + '</td>' +
            '<td data-label="Pelanggan">' + esc(it.nama_pelanggan) + '</td>' +
            '<td data-label="Ekor" class="tabular-nums">' + esc(it.total_ekor) + '</td>' +
            '<td data-label="Total Harga" class="tabular-nums">' + esc(API.formatRupiah(it.total_harga)) + '</td>' +
            '<td data-label="Dibayar / Sisa" class="tabular-nums">' + esc(API.formatRupiah(it.total_dibayar)) + ' / ' + esc(API.formatRupiah(it.sisa_pembayaran)) + '</td>' +
            '<td data-label="Status">' + esc(STATUS_PJ_LABEL[it.status_transaksi] || it.status_transaksi) + '</td>' +
          '</tr>'
        );
      }).join('');

      contentArea.innerHTML =
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Riwayat Penjualan &amp; Booking</strong><span>' + (data.items || []).length + ' transaksi</span></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>No. Faktur</th><th>Tanggal</th><th>Pelanggan</th><th>Ekor</th><th>Total Harga</th><th>Dibayar / Sisa</th><th>Status</th></tr></thead>' +
            '<tbody>' + (rows || '<tr><td class="table-state-cell" colspan="7">Belum ada transaksi penjualan pada periode ini.</td></tr>') + '</tbody>' +
          '</table></div>' +
        '</section>';

      state.exportData = {
        judul: JUDUL_JENIS.penjualan,
        sheetName: 'Laporan_Penjualan',
        headers: ['No. Faktur', 'Tanggal', 'Pelanggan', 'Ekor', 'Total Harga', 'Dibayar', 'Sisa', 'Status'],
        rows: (data.items || []).map(function (it) {
          return [
            it.no_faktur,
            it.tanggal_penjualan,
            it.nama_pelanggan,
            it.total_ekor,
            API.formatRupiah(it.total_harga),
            API.formatRupiah(it.total_dibayar),
            API.formatRupiah(it.sisa_pembayaran),
            STATUS_PJ_LABEL[it.status_transaksi] || it.status_transaksi,
          ];
        }),
      };
    }

    function renderLaporanPengeluaran(data) {
      var r = data.ringkasan;
      buatKartuKpi([
        { label: 'Total Pengeluaran Aktif', value: API.formatRupiah(r.total_aktif), note: 'Biaya operasional sah sesuai filter' },
        { label: 'Transaksi Aktif', value: r.jml_aktif + ' Catatan', note: 'Dihitung dalam rekap keuangan' },
        { label: 'Kategori Terpakai', value: (data.rekap_kategori || []).length + ' Kategori', note: 'Kelompok biaya operasional' },
        { label: 'Dibatalkan (Audit)', value: r.jml_dibatalkan + ' Catatan', note: 'Tidak masuk total pengeluaran' },
      ]);

      var katRows = (data.rekap_kategori || []).map(function (k) {
        return (
          '<tr>' +
            '<td data-label="Kode">' + esc(k.kode_kategori) + '</td>' +
            '<td data-label="Kategori">' + esc(k.nama_kategori) + '</td>' +
            '<td data-label="Transaksi" class="tabular-nums">' + esc(k.jumlah_trx) + '</td>' +
            '<td data-label="Total Nominal" class="tabular-nums"><strong>' + esc(API.formatRupiah(k.total_nominal)) + '</strong></td>' +
          '</tr>'
        );
      }).join('');

      var itemRows = (data.items || []).map(function (it) {
        return (
          '<tr>' +
            '<td data-label="No. Bukti" class="cell-code">' + esc(it.no_bukti) + '</td>' +
            '<td data-label="Tanggal">' + esc(it.tanggal_pengeluaran) + '</td>' +
            '<td data-label="Kategori">' + esc(it.nama_kategori) + '</td>' +
            '<td data-label="Uraian">' + esc(it.uraian) + '</td>' +
            '<td data-label="Metode">' + esc(it.metode_pembayaran === 'transfer' ? 'Transfer' : 'Tunai') + '</td>' +
            '<td data-label="Nominal" class="tabular-nums">' + esc(API.formatRupiah(it.nominal)) + '</td>' +
            '<td data-label="Status">' + esc(it.status === 'aktif' ? 'Aktif' : 'Dibatalkan') + '</td>' +
          '</tr>'
        );
      }).join('');

      contentArea.innerHTML =
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Ringkasan Pengeluaran per Kategori (Aktif)</strong></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>Kode</th><th>Kategori</th><th>Jumlah</th><th>Total Nominal</th></tr></thead>' +
            '<tbody>' + (katRows || '<tr><td class="table-state-cell" colspan="4">Belum ada pengeluaran aktif pada periode ini.</td></tr>') + '</tbody>' +
          '</table></div>' +
        '</section>' +
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Rincian Transaksi Pengeluaran</strong><span>' + (data.items || []).length + ' catatan</span></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>No. Bukti</th><th>Tanggal</th><th>Kategori</th><th>Uraian</th><th>Metode</th><th>Nominal</th><th>Status</th></tr></thead>' +
            '<tbody>' + (itemRows || '<tr><td class="table-state-cell" colspan="7">Tidak ada catatan pengeluaran sesuai filter.</td></tr>') + '</tbody>' +
          '</table></div>' +
        '</section>';

      state.exportData = {
        judul: JUDUL_JENIS.pengeluaran,
        sheetName: 'Laporan_Pengeluaran',
        headers: ['No. Bukti', 'Tanggal', 'Kategori', 'Uraian', 'Metode', 'Nominal', 'Status'],
        rows: (data.items || []).map(function (it) {
          return [
            it.no_bukti,
            it.tanggal_pengeluaran,
            it.nama_kategori,
            it.uraian,
            it.metode_pembayaran,
            API.formatRupiah(it.nominal),
            it.status,
          ];
        }),
      };
    }

    function renderLaporanKeuangan(data) {
      var r = data.ringkasan;
      var p = data.periode || {};
      buatKartuKpi([
        { label: 'Kas Masuk Penjualan', value: API.formatRupiah(r.kas_masuk), note: 'DP & pelunasan non-batal' },
        { label: 'Belanja Pembelian Ternak', value: API.formatRupiah(r.total_pembelian), note: r.ekor_beli + ' ekor ternak masuk' },
        { label: 'Pengeluaran Operasional', value: API.formatRupiah(r.pengeluaran_operasional), note: 'Total biaya operasional aktif' },
        { label: 'Arus Kas Bersih Periode', value: API.formatRupiah(r.arus_kas_bersih), note: 'Kas masuk - pembelian - biaya' },
      ]);

      var katRows = (data.pengeluaran_per_kategori || []).map(function (k) {
        return (
          '<tr>' +
            '<td data-label="Kategori">' + esc(k.nama_kategori) + '</td>' +
            '<td data-label="Jumlah" class="tabular-nums">' + esc(k.jml_trx) + ' transaksi</td>' +
            '<td data-label="Total" class="tabular-nums">' + esc(API.formatRupiah(k.total_nominal)) + '</td>' +
          '</tr>'
        );
      }).join('');

      contentArea.innerHTML =
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Ringkasan Arus Kas &amp; Margin Laba (' + esc(p.tanggal_mulai) + ' s/d ' + esc(p.tanggal_selesai) + ')</strong></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>Komponen Keuangan</th><th>Keterangan</th><th>Nilai</th></tr></thead>' +
            '<tbody>' +
              '<tr><td data-label="Komponen">Kas Masuk Tunai</td><td data-label="Keterangan">Pembayaran tunai diterima</td><td data-label="Nilai" class="tabular-nums">' + esc(API.formatRupiah(r.masuk_tunai)) + '</td></tr>' +
              '<tr><td data-label="Komponen">Kas Masuk Transfer</td><td data-label="Keterangan">Pembayaran transfer bank diterima</td><td data-label="Nilai" class="tabular-nums">' + esc(API.formatRupiah(r.masuk_transfer)) + '</td></tr>' +
              '<tr><td data-label="Komponen"><strong>Total Kas Masuk</strong></td><td data-label="Keterangan">DP: ' + esc(API.formatRupiah(r.masuk_dp)) + ' · Pelunasan/Lunas: ' + esc(API.formatRupiah(r.masuk_pelunasan)) + '</td><td data-label="Nilai" class="tabular-nums"><strong>' + esc(API.formatRupiah(r.kas_masuk)) + '</strong></td></tr>' +
              '<tr><td data-label="Komponen">Belanja Pembelian Ternak</td><td data-label="Keterangan">' + esc(r.ekor_beli) + ' ekor masuk periode (Tunai: ' + esc(API.formatRupiah(r.pembelian_tunai || 0)) + ' · Transfer: ' + esc(API.formatRupiah(r.pembelian_transfer || 0)) + ')</td><td data-label="Nilai" class="tabular-nums">-' + esc(API.formatRupiah(r.total_pembelian)) + '</td></tr>' +
              '<tr><td data-label="Komponen">Pengeluaran Operasional</td><td data-label="Keterangan">Pakan, kesehatan, kandang, upah, dll (aktif)</td><td data-label="Nilai" class="tabular-nums">-' + esc(API.formatRupiah(r.pengeluaran_operasional)) + '</td></tr>' +
              '<tr><td data-label="Komponen"><strong>Arus Kas Bersih Periode</strong></td><td data-label="Keterangan">Selisih kas masuk dan total kas keluar</td><td data-label="Nilai" class="tabular-nums"><strong>' + esc(API.formatRupiah(r.arus_kas_bersih)) + '</strong></td></tr>' +
              '<tr><td data-label="Komponen">Omzet Ternak Selesai</td><td data-label="Keterangan">' + esc(r.ekor_selesai) + ' ekor terjual selesai (HPP beli: ' + esc(API.formatRupiah(r.hpp_terjual)) + ')</td><td data-label="Nilai" class="tabular-nums">' + esc(API.formatRupiah(r.omzet_selesai)) + '</td></tr>' +
              '<tr><td data-label="Komponen"><strong>Estimasi Laba Operasional (Accrual)</strong></td><td data-label="Keterangan">Margin ternak selesai (' + esc(API.formatRupiah(r.margin_kotor)) + ') dikurangi biaya operasional</td><td data-label="Nilai" class="tabular-nums"><strong>' + esc(API.formatRupiah(r.laba_operasional_est)) + '</strong></td></tr>' +
            '</tbody>' +
          '</table></div>' +
        '</section>' +
        '<section class="card card-readable">' +
          '<div class="summary-strip"><strong>Rincian Biaya Operasional Periode per Kategori</strong></div>' +
          '<div class="table-wrap"><table class="data-table data-table-responsive">' +
            '<thead><tr><th>Kategori</th><th>Jumlah</th><th>Total</th></tr></thead>' +
            '<tbody>' + (katRows || '<tr><td class="table-state-cell" colspan="3">Belum ada biaya operasional aktif pada periode ini.</td></tr>') + '</tbody>' +
          '</table></div>' +
        '</section>';

      state.exportData = {
        judul: JUDUL_JENIS.keuangan + ' (' + p.tanggal_mulai + ' s/d ' + p.tanggal_selesai + ')',
        sheetName: 'Laporan_Keuangan',
        headers: ['Komponen Keuangan', 'Nilai'],
        rows: [
          ['Kas Masuk Penjualan (Tunai + Transfer)', API.formatRupiah(r.kas_masuk)],
          ['Belanja Pembelian Ternak', API.formatRupiah(r.total_pembelian)],
          ['Pengeluaran Operasional Aktif', API.formatRupiah(r.pengeluaran_operasional)],
          ['Arus Kas Bersih Periode', API.formatRupiah(r.arus_kas_bersih)],
          ['Omzet Penjualan Selesai', API.formatRupiah(r.omzet_selesai)],
          ['HPP Perolehan Ternak Terjual', API.formatRupiah(r.hpp_terjual)],
          ['Margin Kotor Ternak Terjual', API.formatRupiah(r.margin_kotor)],
          ['Estimasi Laba Operasional', API.formatRupiah(r.laba_operasional_est)],
        ],
      };
    }

    async function muatLaporan() {
      contentArea.innerHTML =
        '<div class="card"><div class="card-body page-loading" role="status"><span class="btn-spinner" aria-hidden="true"></span><p>Menyusun laporan...</p></div></div>';

      var qs = new URLSearchParams();
      qs.set('jenis', state.jenis);
      if (state.filters.tanggal_mulai) qs.set('tanggal_mulai', state.filters.tanggal_mulai);
      if (state.filters.tanggal_selesai) qs.set('tanggal_selesai', state.filters.tanggal_selesai);
      if (state.jenis === 'stok') {
        if (state.filters.status) qs.set('status', state.filters.status);
        if (state.filters.ras_id) qs.set('ras_id', state.filters.ras_id);
        if (state.filters.kandang_id) qs.set('kandang_id', state.filters.kandang_id);
        if (state.filters.untuk_kurban !== '') qs.set('untuk_kurban', state.filters.untuk_kurban);
      } else if (state.jenis === 'pembelian') {
        if (state.filters.pemasok_id) qs.set('pemasok_id', state.filters.pemasok_id);
        if (state.filters.metode_pembayaran) qs.set('metode_pembayaran', state.filters.metode_pembayaran);
      } else if (state.jenis === 'penjualan') {
        if (state.filters.status) qs.set('status_transaksi', state.filters.status);
        if (state.filters.pelanggan_id) qs.set('pelanggan_id', state.filters.pelanggan_id);
      } else if (state.jenis === 'pengeluaran') {
        if (state.filters.status) qs.set('status', state.filters.status);
        if (state.filters.kategori_id) qs.set('kategori_id', state.filters.kategori_id);
      }

      try {
        var res = await API.request('/laporan.php?' + qs.toString());
        state.payload = res.data;
        renderFilterControls();

        if (state.jenis === 'stok') renderLaporanStok(res.data);
        else if (state.jenis === 'pembelian') renderLaporanPembelian(res.data);
        else if (state.jenis === 'penjualan') renderLaporanPenjualan(res.data);
        else if (state.jenis === 'pengeluaran') renderLaporanPengeluaran(res.data);
        else renderLaporanKeuangan(res.data);
      } catch (err) {
        contentArea.innerHTML =
          '<div class="card"><div class="card-body"><div class="alert alert-error">' + esc(err.message || 'Gagal memuat laporan.') + '</div></div></div>';
      }
    }

    tabButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.jenis = btn.getAttribute('data-jenis');
        state.filters.status = '';
        if (state.jenis === 'keuangan' && !state.filters.tanggal_mulai) {
          state.filters.tanggal_mulai = defaultBulanIniMulai();
          state.filters.tanggal_selesai = defaultHariIni();
        }
        tabButtons.forEach(function (b) {
          b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
        });
        muatLaporan();
      });
    });

    document.getElementById('btn-export-pdf').addEventListener('click', function () {
      if (!state.payload || !global.jspdf || !global.jspdf.jsPDF) {
        API.showToast('Pustaka export PDF belum siap. Gunakan tombol Cetak sebagai alternatif.', 'info');
        return;
      }
      var doc = new global.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      var usaha = (state.payload && state.payload.usaha) || {};
      doc.setFontSize(13);
      doc.text(usaha.nama_usaha || 'Peternakan Lembu Harahap Simataniari', 14, 15);
      doc.setFontSize(9);
      if (usaha.alamat_usaha) {
        doc.text(usaha.alamat_usaha + (usaha.telepon_usaha ? ' | Telp: ' + usaha.telepon_usaha : ''), 14, 21);
      }
      doc.setFontSize(11);
      doc.text(state.exportData.judul, 14, 30);

      doc.autoTable({
        startY: 35,
        head: [state.exportData.headers],
        body: state.exportData.rows,
        styles: { fontSize: 8.5, cellPadding: 2.5 },
        headStyles: { fillColor: [36, 76, 58] },
      });

      doc.save(state.exportData.sheetName + '_' + defaultHariIni() + '.pdf');
    });

    document.getElementById('btn-export-excel').addEventListener('click', function () {
      if (!state.payload || !global.XLSX) {
        API.showToast('Pustaka export Excel belum termuat.', 'info');
        return;
      }
      var aoa = [
        [state.exportData.judul],
        [],
        state.exportData.headers,
      ].concat(state.exportData.rows);
      var wb = global.XLSX.utils.book_new();
      var ws = global.XLSX.utils.aoa_to_sheet(aoa);
      global.XLSX.utils.book_append_sheet(wb, ws, state.exportData.sheetName);
      global.XLSX.writeFile(wb, state.exportData.sheetName + '_' + defaultHariIni() + '.xlsx');
    });

    document.getElementById('btn-print-lap').addEventListener('click', function () {
      global.print();
    });

    muatLaporan();
  });
}(window));
