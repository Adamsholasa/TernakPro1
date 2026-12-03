/**
 * Halaman cetak Kwitansi Pembayaran (/public/cetak/kwitansi.html).
 */
(function (global) {
  'use strict';

  var SATUAN = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

  function terbilang(nilai) {
    var n = Math.floor(Math.abs(Number(nilai) || 0));
    if (n === 0) return 'Nol';

    function ubah(x) {
      if (x < 12) return SATUAN[x];
      if (x < 20) return ubah(x - 10) + ' Belas';
      if (x < 100) return ubah(Math.floor(x / 10)) + ' Puluh' + (x % 10 ? ' ' + ubah(x % 10) : '');
      if (x < 200) return 'Seratus' + (x - 100 ? ' ' + ubah(x - 100) : '');
      if (x < 1000) return ubah(Math.floor(x / 100)) + ' Ratus' + (x % 100 ? ' ' + ubah(x % 100) : '');
      if (x < 2000) return 'Seribu' + (x - 1000 ? ' ' + ubah(x - 1000) : '');
      if (x < 1000000) return ubah(Math.floor(x / 1000)) + ' Ribu' + (x % 1000 ? ' ' + ubah(x % 1000) : '');
      if (x < 1000000000) return ubah(Math.floor(x / 1000000)) + ' Juta' + (x % 1000000 ? ' ' + ubah(x % 1000000) : '');
      return ubah(Math.floor(x / 1000000000)) + ' Miliar' + (x % 1000000000 ? ' ' + ubah(x % 1000000000) : '');
    }

    return ubah(n);
  }

  var JENIS_LABEL = {
    dp: 'Uang Muka (DP / Booking)',
    cicilan: 'Cicilan Pembayaran',
    pelunasan: 'Pelunasan Penjualan',
  };

  document.addEventListener('DOMContentLoaded', async function () {
    var API = global.TernakAPI;
    var esc = API.escapeHtml;
    var sheet = document.getElementById('kwitansi-sheet');
    var statusEl = document.getElementById('kwitansi-status');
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
    var pembayaranId = Number(params.get('pembayaran_id'));
    if (!pembayaranId) {
      statusEl.textContent = 'Parameter ID kwitansi pembayaran tidak ditemukan.';
      return;
    }

    try {
      var res = await API.request('/penjualan.php?pembayaran_id=' + pembayaranId);
      var kw = res.data.kwitansi;
      var ternak = res.data.ternak || [];
      var usaha = res.data.usaha || {};

      document.title = 'Kwitansi ' + kw.no_kwitansi + ' | Harahap Simataniari';

      var daftarTag = ternak.map(function (t) {
        return t.ear_tag + ' (' + t.nama_ras + ')';
      }).join(', ');

      var statusNote = '';
      if (kw.status_transaksi === 'dibatalkan') {
        statusNote = '<div class="doc-badge doc-badge-danger">Catatan: Faktur Induk Berstatus DIBATALKAN (Arsip DP)</div>';
      }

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
            '<h2 class="doc-title">KWITANSI PEMBAYARAN</h2>' +
            '<div class="doc-no">' + esc(kw.no_kwitansi) + '</div>' +
            statusNote +
          '</div>' +
        '</header>' +
        '<section class="doc-meta-grid">' +
          '<div class="doc-meta-col">' +
            '<p><strong>Telah Terima Dari:</strong> ' + esc(kw.nama_pelanggan) + '</p>' +
            '<p><strong>Kontak:</strong> ' + esc(kw.kontak_pelanggan) + '</p>' +
            '<p><strong>Alamat:</strong> ' + esc(kw.alamat_pelanggan || '-') + '</p>' +
          '</div>' +
          '<div class="doc-meta-col">' +
            '<p><strong>Tanggal Pembayaran:</strong> ' + esc(kw.tanggal_bayar) + '</p>' +
            '<p><strong>Referensi Faktur:</strong> ' + esc(kw.no_faktur) + '</p>' +
            '<p><strong>Metode:</strong> ' + esc(kw.metode_pembayaran === 'transfer' ? 'Transfer Bank' : 'Tunai') + '</p>' +
            '<p><strong>Petugas Kas:</strong> ' + esc(kw.nama_petugas) + '</p>' +
          '</div>' +
        '</section>' +
        '<div class="doc-terbilang">Terbilang: # ' + esc(terbilang(kw.jumlah_bayar)) + ' Rupiah #</div>' +
        '<div class="doc-table-wrap">' +
          '<table class="doc-table">' +
            '<tbody>' +
              '<tr>' +
                '<th style="width: 30%;">Jenis Pembayaran</th>' +
                '<td>' + esc(JENIS_LABEL[kw.jenis_pembayaran] || kw.jenis_pembayaran) + '</td>' +
              '</tr>' +
              '<tr>' +
                '<th>Untuk Pembelian Ternak</th>' +
                '<td>' + esc(daftarTag || '-') + '</td>' +
              '</tr>' +
              '<tr>' +
                '<th>Total Nilai Faktur</th>' +
                '<td>' + esc(API.formatRupiah(kw.total_harga)) + '</td>' +
              '</tr>' +
              '<tr>' +
                '<th>Akumulasi Sudah Dibayar</th>' +
                '<td>' + esc(API.formatRupiah(kw.total_dibayar)) + '</td>' +
              '</tr>' +
              '<tr>' +
                '<th>Sisa Tagihan Faktur</th>' +
                '<td>' + esc(API.formatRupiah(kw.sisa_pembayaran)) + '</td>' +
              '</tr>' +
              '<tr>' +
                '<th>Catatan</th>' +
                '<td>' + esc(kw.catatan || '-') + '</td>' +
              '</tr>' +
            '</tbody>' +
          '</table>' +
        '</div>' +
        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">' +
          '<div>' +
            '<div style="font-size:12.5px; color:#525b56;">Jumlah Diterima pada Kwitansi Ini:</div>' +
            '<div class="doc-amount-box">' + esc(API.formatRupiah(kw.jumlah_bayar)) + '</div>' +
          '</div>' +
        '</div>' +
        '<footer class="doc-signatures">' +
          '<div class="sig-box">' +
            '<div>Penyetor / Pembeli</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">' + esc(kw.nama_pelanggan) + '</div>' +
          '</div>' +
          '<div class="sig-box">' +
            '<div>Penerima Kas,</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">' + esc(kw.nama_petugas) + '</div>' +
          '</div>' +
        '</footer>';
    } catch (err) {
      statusEl.textContent = err.message || 'Gagal memuat data kwitansi.';
    }
  });
}(window));
