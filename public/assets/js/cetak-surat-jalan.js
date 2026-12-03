/**
 * Halaman cetak Surat Jalan Pengiriman Ternak (/public/cetak/surat-jalan.html).
 * Hanya dapat dicetak untuk transaksi yang berstatus 'selesai' dan telah memiliki no_surat_jalan.
 */
(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var API = global.TernakAPI;
    var esc = API.escapeHtml;
    var sheet = document.getElementById('sj-sheet');
    var statusEl = document.getElementById('sj-status');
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
      btnPrint.disabled = true;
      return;
    }

    try {
      var res = await API.request('/penjualan.php?id=' + id);
      var pj = res.data.penjualan;
      var items = res.data.items || [];
      var usaha = res.data.usaha || {};

      if (pj.status_transaksi !== 'selesai' || !pj.no_surat_jalan) {
        btnPrint.disabled = true;
        sheet.innerHTML =
          '<div class="doc-alert-box">' +
            '<strong>Surat Jalan Belum Tersedia</strong><br>' +
            'Faktur <strong>' + esc(pj.no_faktur) + '</strong> berstatus <strong>' + esc(pj.status_transaksi) + '</strong>. ' +
            'Surat Jalan hanya diterbitkan setelah pembayaran lunas dan ternak dikonfirmasi diserahkan kepada pembeli.' +
          '</div>';
        return;
      }

      document.title = 'Surat Jalan ' + pj.no_surat_jalan + ' | Harahap Simataniari';

      var totalBobot = 0;
      var rowsHtml = items.map(function (it, idx) {
        totalBobot += Number(it.bobot_saat_jual_kg) || 0;
        var jk = it.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
        return (
          '<tr>' +
            '<td class="text-center">' + (idx + 1) + '</td>' +
            '<td style="font-family: ui-monospace, Consolas, monospace; font-weight: 600;">' + esc(it.ear_tag) + '</td>' +
            '<td>' + esc(it.nama_ras) + ' (' + esc(jk) + ')</td>' +
            '<td class="text-center">' + esc(it.umur_bulan) + ' bln</td>' +
            '<td class="text-right">' + esc(API.formatAngka(it.bobot_saat_jual_kg)) + ' kg</td>' +
            '<td>' + esc(it.nama_kandang) + '</td>' +
          '</tr>'
        );
      }).join('');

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
            '<h2 class="doc-title">SURAT JALAN TERNAK</h2>' +
            '<div class="doc-no">' + esc(pj.no_surat_jalan) + '</div>' +
            '<div class="doc-badge">Ref: ' + esc(pj.no_faktur) + '</div>' +
          '</div>' +
        '</header>' +
        '<section class="doc-meta-grid">' +
          '<div class="doc-meta-col">' +
            '<p><strong>Kepada / Penerima:</strong> ' + esc(pj.nama_pelanggan) + '</p>' +
            '<p><strong>Kontak:</strong> ' + esc(pj.kontak_pelanggan) + '</p>' +
            '<p><strong>Alamat Tujuan:</strong> ' + esc(pj.alamat_pelanggan || '-') + '</p>' +
          '</div>' +
          '<div class="doc-meta-col">' +
            '<p><strong>Tanggal Penyerahan:</strong> ' + esc(pj.tanggal_diambil || pj.tanggal_penjualan) + '</p>' +
            '<p><strong>Jumlah Muatan:</strong> ' + esc(pj.total_ekor) + ' ekor lembu</p>' +
            '<p><strong>Petugas Penyerah:</strong> ' + esc(pj.nama_petugas) + '</p>' +
          '</div>' +
        '</section>' +
        '<div class="doc-table-wrap">' +
          '<table class="doc-table">' +
            '<thead>' +
              '<tr>' +
                '<th class="text-center">No</th>' +
                '<th>Ear Tag</th>' +
                '<th>Ras &amp; Jenis Kelamin</th>' +
                '<th class="text-center">Umur</th>' +
                '<th class="text-right">Bobot Keluar</th>' +
                '<th>Kandang Asal</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
            '<tfoot>' +
              '<tr>' +
                '<td colspan="4" class="text-right">TOTAL MUATAN (' + esc(pj.total_ekor) + ' EKOR)</td>' +
                '<td class="text-right">' + esc(API.formatAngka(totalBobot)) + ' kg</td>' +
                '<td>Status: Lunas &amp; Keluar Kandang</td>' +
              '</tr>' +
            '</tfoot>' +
          '</table>' +
        '</div>' +
        '<div class="doc-notes">' +
          '<strong>Keterangan Serah Terima:</strong> Ternak lembu tersebut di atas telah diperiksa bersama antara pihak peternakan dan pembeli/pembawa, dan diserahkan dalam keadaan sehat serta sesuai jumlah ear tag yang tercantum.' +
        '</div>' +
        '<footer class="doc-signatures-3">' +
          '<div class="sig-box">' +
            '<div>Petugas Kandang / Pengirim</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">' + esc(pj.nama_petugas) + '</div>' +
          '</div>' +
          '<div class="sig-box">' +
            '<div>Pembawa / Sopir Angkutan</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">( ........................................ )</div>' +
          '</div>' +
          '<div class="sig-box">' +
            '<div>Penerima / Pembeli</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">' + esc(pj.nama_pelanggan) + '</div>' +
          '</div>' +
        '</footer>';
    } catch (err) {
      btnPrint.disabled = true;
      statusEl.textContent = err.message || 'Gagal memuat data surat jalan.';
    }
  });
}(window));
