/**
 * Halaman cetak Nota Pembelian (/public/cetak/nota-pembelian.html).
 */
(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var API = global.TernakAPI;
    var esc = API.escapeHtml;
    var sheet = document.getElementById('nota-sheet');
    var statusEl = document.getElementById('nota-status');
    var btnPrint = document.getElementById('btn-print-nota');

    btnPrint.addEventListener('click', function () {
      global.print();
    });

    try {
      await API.me();
    } catch (_err) {
      return;
    }

    var params = new URLSearchParams(global.location.search);
    var id = Number(params.get('id'));
    if (!id) {
      statusEl.textContent = 'Parameter ID nota pembelian tidak ditemukan.';
      return;
    }

    try {
      var res = await API.request('/pembelian.php?id=' + id);
      var pb = res.data.pembelian;
      var items = res.data.items || [];
      var usaha = res.data.usaha || {};

      document.title = 'Nota ' + pb.no_nota + ' | Harahap Simataniari';

      var rowsHtml = items.map(function (it, idx) {
        var jk = it.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
        var metode = it.metode_harga === 'per_kg'
          ? API.formatRupiah(it.harga_satuan) + '/kg'
          : API.formatRupiah(it.harga_satuan) + '/ekor';

        return (
          '<tr>' +
            '<td class="text-center">' + (idx + 1) + '</td>' +
            '<td style="font-family: ui-monospace, Consolas, monospace; font-weight: 600;">' + esc(it.ear_tag) + '</td>' +
            '<td>' + esc(it.nama_ras) + ' (' + esc(jk) + ', ' + esc(it.umur_bulan) + ' bln)' + (Number(it.untuk_kurban) === 1 ? ' [Kurban]' : '') + '</td>' +
            '<td class="text-right">' + esc(API.formatAngka(it.bobot_beli_kg)) + ' kg</td>' +
            '<td class="text-right">' + esc(metode) + '</td>' +
            '<td>' + esc(it.nama_kandang) + '</td>' +
            '<td class="text-right">' + esc(API.formatRupiah(it.subtotal)) + '</td>' +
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
            '<h2 class="doc-title">NOTA PEMBELIAN TERNAK</h2>' +
            '<div class="doc-no">' + esc(pb.no_nota) + '</div>' +
          '</div>' +
        '</header>' +
        '<section class="doc-meta-grid">' +
          '<div class="doc-meta-col">' +
            '<p><strong>Pemasok:</strong> ' + esc(pb.nama_pemasok) + '</p>' +
            '<p><strong>Kontak:</strong> ' + esc(pb.kontak_pemasok) + '</p>' +
            '<p><strong>Alamat:</strong> ' + esc(pb.alamat_pemasok) + '</p>' +
          '</div>' +
          '<div class="doc-meta-col">' +
            '<p><strong>Tanggal Pembelian:</strong> ' + esc(pb.tanggal_pembelian) + '</p>' +
            '<p><strong>Metode Pembayaran:</strong> ' + esc(pb.metode_pembayaran === 'transfer' ? 'Transfer Bank' : 'Tunai') + '</p>' +
            '<p><strong>Total Ternak:</strong> ' + esc(pb.total_ekor) + ' ekor</p>' +
            '<p><strong>Petugas Penerima:</strong> ' + esc(pb.nama_petugas) + '</p>' +
          '</div>' +
        '</section>' +
        '<div class="doc-table-wrap">' +
          '<table class="doc-table">' +
            '<thead>' +
              '<tr>' +
                '<th class="text-center">No</th>' +
                '<th>Ear Tag</th>' +
                '<th>Ras &amp; Profil</th>' +
                '<th class="text-right">Bobot</th>' +
                '<th class="text-right">Harga Satuan</th>' +
                '<th>Kandang Tujuan</th>' +
                '<th class="text-right">Subtotal</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
            '<tfoot>' +
              '<tr>' +
                '<td colspan="6" class="text-right">TOTAL PEMBELIAN (' + esc(pb.total_ekor) + ' EKOR)</td>' +
                '<td class="text-right">' + esc(API.formatRupiah(pb.total_harga)) + '</td>' +
              '</tr>' +
            '</tfoot>' +
          '</table>' +
        '</div>' +
        '<p class="doc-notes"><strong>Catatan:</strong> ' + esc(pb.catatan || '-') + '</p>' +
        '<section class="doc-signatures">' +
          '<div class="sig-box">' +
            '<div>Pihak Pemasok,</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">' + esc(pb.nama_pemasok) + '</div>' +
          '</div>' +
          '<div class="sig-box">' +
            '<div>Petugas Penerima,</div>' +
            '<div class="sig-space"></div>' +
            '<div class="sig-line">' + esc(pb.nama_petugas) + '</div>' +
          '</div>' +
        '</section>';
    } catch (err) {
      statusEl.textContent = err.message || 'Gagal memuat nota pembelian.';
    }
  });
})(window);
