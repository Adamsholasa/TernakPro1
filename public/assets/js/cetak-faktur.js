/**
 * Halaman cetak Faktur Penjualan (/public/cetak/faktur-penjualan.html).
 */
(function (global) {
  'use strict';

  var STATUS_LABEL = {
    booking: 'BOOKING (DP)',
    lunas_menunggu_ambil: 'LUNAS - MENUNGGU AMBIL',
    selesai: 'LUNAS & SELESAI',
    dibatalkan: 'DIBATALKAN',
  };

  var STATUS_CLASS = {
    booking: 'doc-badge doc-badge-warn',
    lunas_menunggu_ambil: 'doc-badge',
    selesai: 'doc-badge',
    dibatalkan: 'doc-badge doc-badge-danger',
  };

  document.addEventListener('DOMContentLoaded', async function () {
    var API = global.TernakAPI;
    var esc = API.escapeHtml;
    var sheet = document.getElementById('faktur-sheet');
    var statusEl = document.getElementById('faktur-status');
    var btnPrint = document.getElementById('btn-print-doc');
    var btnBack = document.getElementById('btn-back-doc');

    btnPrint.addEventListener('click', function () {
      global.print();
    });

    var user;
    try {
      user = await API.me();
    } catch (_err) {
      return;
    }

    if (user && user.peran === 'pemilik') {
      btnBack.href = '../dashboard.html';
      btnBack.textContent = 'Kembali ke Dashboard';
    }

    var params = new URLSearchParams(global.location.search);
    var id = Number(params.get('id'));
    if (!id) {
      statusEl.textContent = 'Parameter ID faktur penjualan tidak ditemukan.';
      return;
    }

    try {
      var res = await API.request('/penjualan.php?id=' + id);
      var pj = res.data.penjualan;
      var items = res.data.items || [];
      var payments = res.data.pembayaran || [];
      var usaha = res.data.usaha || {};

      document.title = 'Faktur ' + pj.no_faktur + ' | Harahap Simataniari';

      var rowsHtml = items.map(function (it, idx) {
        var jk = it.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
        return (
          '<tr>' +
            '<td class="text-center">' + (idx + 1) + '</td>' +
            '<td style="font-family: ui-monospace, Consolas, monospace; font-weight: 600;">' + esc(it.ear_tag) + '</td>' +
            '<td>' + esc(it.nama_ras) + ' (' + esc(jk) + ', ' + esc(it.umur_bulan) + ' bln)</td>' +
            '<td class="text-right">' + esc(API.formatAngka(it.bobot_saat_jual_kg)) + ' kg</td>' +
            '<td>' + esc(it.nama_kandang) + '</td>' +
            '<td class="text-right">' + esc(API.formatRupiah(it.harga_jual)) + '</td>' +
          '</tr>'
        );
      }).join('');

      var payHtml = '';
      if (payments.length) {
        var payRows = payments.map(function (pb, idx) {
          return (
            '<tr>' +
              '<td class="text-center">' + (idx + 1) + '</td>' +
              '<td style="font-family: ui-monospace, Consolas, monospace;">' + esc(pb.no_kwitansi) + '</td>' +
              '<td>' + esc(pb.tanggal_bayar) + '</td>' +
              '<td>' + esc(String(pb.jenis_pembayaran).toUpperCase()) + ' (' + esc(pb.metode_pembayaran) + ')</td>' +
              '<td class="text-right">' + esc(API.formatRupiah(pb.jumlah_bayar)) + '</td>' +
            '</tr>'
          );
        }).join('');

        payHtml =
          '<h3 style="margin: 14px 0 8px; font-size: 13.5px; color: #244c3a;">Riwayat Pembayaran Terkait</h3>' +
          '<div class="doc-table-wrap">' +
            '<table class="doc-table">' +
              '<thead>' +
                '<tr>' +
                  '<th class="text-center">No</th>' +
                  '<th>No. Kwitansi</th>' +
                  '<th>Tanggal Bayar</th>' +
                  '<th>Jenis &amp; Metode</th>' +
                  '<th class="text-right">Nominal</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody>' + payRows + '</tbody>' +
            '</table>' +
          '</div>';
      }

      var statusText = STATUS_LABEL[pj.status_transaksi] || pj.status_transaksi;
      var badgeClass = STATUS_CLASS[pj.status_transaksi] || 'doc-badge';

      sheet.innerHTML =
        '<header class="doc-header">' +
          '<div class="doc-brand">' +
            '<img class="doc-logo" src="../assets/img/logo-harahap.jpg" alt="Logo Usaha" width="60" height="60">' +
            '<div>' +
              '<h1 class="doc-company-name">' + esc(usaha.nama_usaha || 'Peternakan Lembu Harahap Simataniari') + '</h1>' +
              '<p class="doc-company-meta">' + esc(usaha.alamat_usaha || '') + (usaha.telepon_usaha ? ' | Telp: ' + esc(usaha.telepon_usaha) : '') + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="doc-title-box">' +
            '<h2 class="doc-title">FAKTUR PENJUALAN TERNAK</h2>' +
            '<div class="doc-no">' + esc(pj.no_faktur) + '</div>' +
            '<div class="' + badgeClass + '">' + esc(statusText) + '</div>' +
          '</div>' +
        '</header>' +
        '<section class="doc-meta-grid">' +
          '<div class="doc-meta-col">' +
            '<p><strong>Pelanggan:</strong> ' + esc(pj.nama_pelanggan) + '</p>' +
            '<p><strong>Kontak:</strong> ' + esc(pj.kontak_pelanggan) + '</p>' +
            '<p><strong>Alamat:</strong> ' + esc(pj.alamat_pelanggan || '-') + '</p>' +
          '</div>' +
          '<div class="doc-meta-col">' +
            '<p><strong>Tanggal Faktur:</strong> ' + esc(pj.tanggal_penjualan) + '</p>' +
            '<p><strong>Skema:</strong> ' + esc(pj.skema_pembayaran === 'dp_booking' ? 'DP / Booking' : 'Langsung Lunas') + '</p>' +
            '<p><strong>No. Surat Jalan:</strong> ' + esc(pj.no_surat_jalan || 'Belum Terbit') + '</p>' +
            '<p><strong>Petugas:</strong> ' + esc(pj.nama_petugas) + '</p>' +
          '</div>' +
        '</section>' +
        '<div class="doc-table-wrap">' +
          '<table class="doc-table">' +
            '<thead>' +
              '<tr>' +
                '<th class="text-center">No</th>' +
                '<th>Ear Tag</th>' +
                '<th>Ras &amp; Profil</th>' +
                '<th class="text-right">Bobot Jual</th>' +
                '<th>Kandang Asal</th>' +
                '<th class="text-right">Harga Jual</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
            '<tfoot>' +
              '<tr>' +
                '<td colspan="5" class="text-right">TOTAL HARGA (' + esc(pj.total_ekor) + ' EKOR)</td>' +
                '<td class="text-right">' + esc(API.formatRupiah(pj.total_harga)) + '</td>' +
              '</tr>' +
              '<tr>' +
                '<td colspan="5" class="text-right">TOTAL SUDAH DIBAYAR</td>' +
                '<td class="text-right">' + esc(API.formatRupiah(pj.total_dibayar)) + '</td>' +
              '</tr>' +
              '<tr>' +
                '<td colspan="5" class="text-right">SISA TAGIHAN</td>' +
                '<td class="text-right">' + esc(API.formatRupiah(pj.sisa_pembayaran)) + '</td>' +
              '</tr>' +
            '</tfoot>' +
          '</table>' +
        '</div>' +
        payHtml +
        '<div class="doc-notes">' +
          '<strong>Catatan:</strong> ' +
          esc(pj.status_transaksi === 'dibatalkan' ? ('DIBATALKAN: ' + (pj.alasan_batal || '-')) : (pj.catatan || '-')) +
        '</div>' +
        '<footer class="doc-signatures">' +
          '<div class="sig-box">' +
            '<div>Pembeli / Pelanggan</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">' + esc(pj.nama_pelanggan) + '</div>' +
          '</div>' +
          '<div class="sig-box">' +
            '<div>Hormat Kami,</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">' + esc(pj.nama_petugas) + '</div>' +
          '</div>' +
        '</footer>';
    } catch (err) {
      statusEl.textContent = err.message || 'Gagal memuat faktur penjualan.';
    }
  });
}(window));
