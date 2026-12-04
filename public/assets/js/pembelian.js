/**
 * Modul Pembelian Ternak Masuk (/public/pembelian.html).
 * Akses khusus peran admin_kasir.
 * Menyimpan pembelian otomatis membuat data lembu berstatus 'tersedia' + mutasi 'masuk'.
 */
(function (global) {
  'use strict';

  function tanggalHariIniLokal() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  document.addEventListener('DOMContentLoaded', async function () {
    var user = await global.TernakLayout.init({
      activeMenu: 'pembelian',
      pageTitle: 'Pembelian',
      allowedRoles: ['admin_kasir'],
    });
    if (!user || user.peran !== 'admin_kasir') return;

    var API = global.TernakAPI;
    var UI = global.TernakLayout;
    var esc = API.escapeHtml;

    var kpiTransaksi = document.getElementById('pb-kpi-transaksi');
    var kpiEkor = document.getElementById('pb-kpi-ekor');
    var kpiNilai = document.getElementById('pb-kpi-nilai');
    var kpiRata = document.getElementById('pb-kpi-rata');

    var filterQ = document.getElementById('filter-q');
    var filterPemasok = document.getElementById('filter-pemasok');
    var filterMetode = document.getElementById('filter-metode');
    var filterMulai = document.getElementById('filter-mulai');
    var filterSelesai = document.getElementById('filter-selesai');
    var btnTambah = document.getElementById('btn-tambah-pembelian');

    var tbody = document.getElementById('pb-tbody');
    var summaryInfo = document.getElementById('pb-summary-info');

    var formDialog = document.getElementById('pb-form-dialog');
    var detailDialog = document.getElementById('pb-detail-dialog');
    [formDialog, detailDialog].forEach(function (dlg) {
      dlg.querySelector('.tp-dialog-close').innerHTML = UI.ICONS.x;
      UI.bindDialog(dlg);
    });

    document.getElementById('icon-search-slot').innerHTML = UI.ICONS.search;
    document.getElementById('icon-plus-slot').innerHTML = UI.ICONS.plus;
    document.getElementById('icon-plus-item-slot').innerHTML = UI.ICONS.plus;
    var pbk1 = document.getElementById('pb-kpi-icon-1');
    var pbk2 = document.getElementById('pb-kpi-icon-2');
    var pbk3 = document.getElementById('pb-kpi-icon-3');
    var pbk4 = document.getElementById('pb-kpi-icon-4');
    if (pbk1) pbk1.innerHTML = UI.ICONS.fileText;
    if (pbk2) pbk2.innerHTML = UI.ICONS.cartIn;
    if (pbk3) pbk3.innerHTML = UI.ICONS.wallet;
    if (pbk4) pbk4.innerHTML = UI.ICONS.scales;

    var pbForm = document.getElementById('pb-form');
    var pbAlert = document.getElementById('pb-form-alert');
    var pbAlertText = document.getElementById('pb-form-alert-text');
    var btnSimpan = document.getElementById('btn-simpan-pb');
    var btnTambahEkor = document.getElementById('btn-tambah-ekor');
    var pbPemasok = document.getElementById('pb-pemasok');
    var pbMetode = document.getElementById('pb-metode');
    var pbCatatan = document.getElementById('pb-catatan');
    var pbCatatanBadge = document.getElementById('pb-catatan-badge');
    var btnResetCatatanPb = document.getElementById('btn-reset-catatan-pb');
    var itemsContainer = document.getElementById('pb-items-container');
    var liveEkor = document.getElementById('pb-live-ekor');
    var liveTotal = document.getElementById('pb-live-total');

    var daftarPembelian = [];
    var masterPemasok = [];
    var masterRas = [];
    var masterKandang = [];
    var itemCounter = 0;
    var catatanManualPb = false;

    function susunCatatanOtomatisPembelian(total) {
      var cards = Array.from(itemsContainer.querySelectorAll('.tx-item-card'));
      var pemasokOpt = pbPemasok && pbPemasok.options[pbPemasok.selectedIndex];
      var namaPemasok = pemasokOpt ? pemasokOpt.textContent : 'Pemasok';
      var metodeLbl = labelMetodeBayar(pbMetode.value);
      var daftarTags = cards.map(function (c) {
        var t = c.querySelector('[data-field="ear_tag"]').value.trim().toUpperCase();
        var rSel = c.querySelector('[data-field="ras_id"]');
        var rTxt = rSel && rSel.options[rSel.selectedIndex] ? rSel.options[rSel.selectedIndex].textContent.split(' (')[0] : '';
        return t ? (t + (rTxt ? ' ' + rTxt : '')) : '';
      }).filter(Boolean);

      return 'Pembelian masuk (' + metodeLbl + ') dari ' + namaPemasok + ': ' +
        cards.length + ' ekor' + (daftarTags.length ? ' (' + daftarTags.join(', ') + ')' : '') +
        ', total ' + API.formatRupiah(Math.round(total)) + '.';
    }

    function segarkanCatatanOtomatisPembelian(total) {
      if (catatanManualPb || !pbCatatan) return;
      pbCatatan.value = susunCatatanOtomatisPembelian(total);
      if (pbCatatanBadge) pbCatatanBadge.textContent = 'Otomatis terisi';
    }

    function labelMetodeBayar(metode) {
      return metode === 'transfer' ? 'Transfer Bank' : 'Tunai';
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

    async function muatReferensi() {
      try {
        var hasil = await Promise.all([
          API.request('/pemasok.php'),
          API.request('/ras.php'),
          API.request('/kandang.php'),
        ]);
        masterPemasok = hasil[0].data.items || [];
        masterRas = hasil[1].data.items || [];
        masterKandang = hasil[2].data.items || [];

        filterPemasok.innerHTML = '<option value="">Semua Pemasok</option>' + masterPemasok.map(function (p) {
          return '<option value="' + p.id + '">' + esc(p.nama_pemasok) + '</option>';
        }).join('');

        var pemasokAktif = masterPemasok.filter(function (p) { return p.status_aktif === 1; });
        document.getElementById('pb-pemasok').innerHTML = pemasokAktif.map(function (p) {
          return '<option value="' + p.id + '">' + esc(p.nama_pemasok) + '</option>';
        }).join('');
      } catch (err) {
        API.showToast(err.message || 'Gagal memuat data referensi.', 'error');
      }
    }

    function buatOpsiRas() {
      return masterRas.filter(function (r) { return r.status_aktif === 1; }).map(function (r) {
        return '<option value="' + r.id + '">' + esc(r.nama_ras) + ' (' + esc(r.kode_ras) + ')</option>';
      }).join('');
    }

    function buatOpsiKandang() {
      return masterKandang.filter(function (k) { return k.status_aktif === 1; }).map(function (k) {
        return '<option value="' + k.id + '">' + esc(k.nama_kandang) + ' (sisa ' + esc(k.sisa_kapasitas) + ')</option>';
      }).join('');
    }

    function hitungSubtotalKartu(card) {
      var bobot = parseFloat(card.querySelector('[data-field="bobot_beli_kg"]').value) || 0;
      var metode = card.querySelector('[data-field="metode_harga"]').value;
      var harga = parseFloat(card.querySelector('[data-field="harga_satuan"]').value) || 0;
      var subtotal = metode === 'per_kg' ? bobot * harga : harga;
      if (!Number.isFinite(subtotal) || subtotal < 0) subtotal = 0;
      card.querySelector('.tx-item-subtotal').textContent = API.formatRupiah(Math.round(subtotal));
      return subtotal;
    }

    function perbaruiRingkasanForm() {
      var cards = Array.from(itemsContainer.querySelectorAll('.tx-item-card'));
      var total = 0;
      cards.forEach(function (card, idx) {
        card.querySelector('.tx-item-title').textContent = 'Lembu Ekor #' + (idx + 1);
        var btnHapus = card.querySelector('[data-remove-item]');
        if (btnHapus) btnHapus.disabled = cards.length <= 1;
        total += hitungSubtotalKartu(card);
      });
      liveEkor.textContent = 'Total: ' + cards.length + ' Ekor';
      liveTotal.textContent = API.formatRupiah(Math.round(total));
      segarkanCatatanOtomatisPembelian(total);
    }

    function tambahBarisEkor() {
      itemCounter += 1;
      var uid = itemCounter;
      var card = document.createElement('div');
      card.className = 'tx-item-card';
      card.innerHTML =
        '<div class="tx-item-header">' +
          '<span class="tx-item-title">Lembu Ekor #' + uid + '</span>' +
          '<div style="display:flex;align-items:center;gap:var(--space-3);">' +
            '<span class="tx-item-subtotal">Rp0</span>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-remove-item aria-label="Hapus baris ekor">' +
              UI.ICONS.trash + '<span>Hapus</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="tx-item-grid">' +
          '<div class="form-group">' +
            '<label class="form-label" for="it-tag-' + uid + '">Ear Tag Unik</label>' +
            '<input type="text" id="it-tag-' + uid + '" data-field="ear_tag" class="form-control font-mono" maxlength="50" placeholder="ET-LIM-003" required>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="it-ras-' + uid + '">Ras Lembu</label>' +
            '<select id="it-ras-' + uid + '" data-field="ras_id" class="form-control" required>' + buatOpsiRas() + '</select>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="it-jk-' + uid + '">Jenis Kelamin</label>' +
            '<select id="it-jk-' + uid + '" data-field="jenis_kelamin" class="form-control" required>' +
              '<option value="jantan">Jantan</option>' +
              '<option value="betina">Betina</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="it-umur-' + uid + '">Umur (Bulan)</label>' +
            '<input type="number" id="it-umur-' + uid + '" data-field="umur_bulan" class="form-control tabular-nums" min="1" max="240" step="1" value="24" required>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="it-bobot-' + uid + '">Bobot Beli (Kg)</label>' +
            '<input type="number" id="it-bobot-' + uid + '" data-field="bobot_beli_kg" class="form-control tabular-nums" min="20" max="2000" step="0.5" placeholder="420" required>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="it-metode-' + uid + '">Metode Harga</label>' +
            '<select id="it-metode-' + uid + '" data-field="metode_harga" class="form-control" required>' +
              '<option value="per_ekor">Per Ekor</option>' +
              '<option value="per_kg">Per Kg</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="it-harga-' + uid + '">Harga Satuan (Rp)</label>' +
            '<input type="number" id="it-harga-' + uid + '" data-field="harga_satuan" class="form-control tabular-nums" min="1" step="500" placeholder="23000000" required>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="it-kdg-' + uid + '">Kandang Tujuan</label>' +
            '<select id="it-kdg-' + uid + '" data-field="kandang_tujuan_id" class="form-control" required>' + buatOpsiKandang() + '</select>' +
          '</div>' +
        '</div>' +
        '<div style="margin-top: var(--space-2);">' +
          '<label class="form-check" for="it-kurban-' + uid + '">' +
            '<input type="checkbox" id="it-kurban-' + uid + '" data-field="untuk_kurban">' +
            '<span>Tersedia untuk Kurban</span>' +
          '</label>' +
        '</div>';

      itemsContainer.appendChild(card);
      perbaruiRingkasanForm();
      return card;
    }

    function renderRingkasan(r) {
      if (!r) return;
      kpiTransaksi.textContent = API.formatAngka(r.jumlah_transaksi) + ' Nota';
      kpiEkor.textContent = API.formatAngka(r.total_ekor) + ' Ekor';
      kpiNilai.textContent = API.formatRupiah(r.total_nilai);
      var rata = r.total_ekor > 0 ? Math.round(r.total_nilai / r.total_ekor) : 0;
      kpiRata.textContent = API.formatRupiah(rata);
    }

    function renderRows() {
      if (daftarPembelian.length === 0) {
        UI.renderTableState(tbody, 8, 'empty', 'Belum ada transaksi pembelian pada periode atau filter yang dipilih.');
        return;
      }

      tbody.innerHTML = daftarPembelian.map(function (pb) {
        return (
          '<tr>' +
            '<td class="cell-code font-mono cell-primary" data-label="No. Nota">' + esc(pb.no_nota) + '</td>' +
            '<td class="font-mono" data-label="Tanggal">' + esc(pb.tanggal_pembelian) + '</td>' +
            '<td data-label="Pemasok">' +
              '<span class="cell-primary">' + esc(pb.nama_pemasok) + '</span>' +
              '<span class="cell-sub">' + esc(pb.kontak_pemasok) + '</span>' +
            '</td>' +
            '<td class="tabular-nums" data-label="Jumlah">' + esc(pb.total_ekor) + ' ekor</td>' +
            '<td class="tabular-nums cell-primary" data-label="Total Harga">' + esc(API.formatRupiah(pb.total_harga)) + '</td>' +
            '<td data-label="Metode">' + esc(labelMetodeBayar(pb.metode_pembayaran)) + '</td>' +
            '<td data-label="Petugas">' + esc(pb.nama_petugas) + '</td>' +
            '<td class="td-actions" data-label="Aksi">' +
              '<div class="table-actions">' +
                '<button type="button" class="btn btn-tonal btn-sm" data-action="detail" data-id="' + pb.id + '">' +
                  UI.ICONS.eye + '<span>Rincian</span>' +
                '</button>' +
                '<a class="btn btn-secondary btn-sm" href="cetak/nota-pembelian.html?id=' + pb.id + '" target="_blank" rel="noopener">' +
                  UI.ICONS.printer + '<span>Cetak Nota</span>' +
                '</a>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');
    }

    async function muatData() {
      UI.renderTableState(tbody, 8, 'loading', 'Memuat riwayat pembelian...');
      var params = new URLSearchParams();
      if (filterQ.value.trim()) params.set('q', filterQ.value.trim());
      if (filterPemasok.value) params.set('pemasok_id', filterPemasok.value);
      if (filterMetode && filterMetode.value) params.set('metode_pembayaran', filterMetode.value);
      if (filterMulai.value) params.set('tanggal_mulai', filterMulai.value);
      if (filterSelesai.value) params.set('tanggal_selesai', filterSelesai.value);

      try {
        var res = await API.request('/pembelian.php?' + params.toString());
        daftarPembelian = res.data.items || [];
        renderRingkasan(res.data.ringkasan);
        summaryInfo.textContent = daftarPembelian.length + ' transaksi ditampilkan';
        renderRows();
      } catch (err) {
        UI.renderTableState(tbody, 8, 'error', err.message, muatData);
      }
    }

    async function bukaDetail(id, triggerEl) {
      var loadingEl = document.getElementById('pb-detail-loading');
      var alertEl = document.getElementById('pb-detail-alert');
      var alertText = document.getElementById('pb-detail-alert-text');
      var contentEl = document.getElementById('pb-detail-content');

      document.getElementById('pb-detail-title').textContent = 'Detail Pembelian';
      setAlert(alertEl, alertText, '');
      loadingEl.hidden = false;
      contentEl.hidden = true;
      UI.openDialog(detailDialog, triggerEl);

      try {
        var res = await API.request('/pembelian.php?id=' + id);
        var pb = res.data.pembelian;
        var items = res.data.items || [];

        document.getElementById('pb-detail-title').textContent = 'Nota Pembelian ' + pb.no_nota;
        document.getElementById('btn-cetak-dari-detail').href = 'cetak/nota-pembelian.html?id=' + pb.id;

        var info = [
          ['No. Nota', pb.no_nota],
          ['Tanggal Pembelian', pb.tanggal_pembelian],
          ['Metode Pembayaran', labelMetodeBayar(pb.metode_pembayaran)],
          ['Petugas Pencatat', pb.nama_petugas],
          ['Pemasok', pb.nama_pemasok + ' (' + pb.kontak_pemasok + ')'],
          ['Total Ekor', pb.total_ekor + ' ekor'],
          ['Total Pembelian', API.formatRupiah(pb.total_harga)],
        ];

        document.getElementById('pb-detail-grid').innerHTML = info.map(function (pair) {
          return (
            '<div class="detail-item">' +
              '<span class="detail-item-label">' + esc(pair[0]) + '</span>' +
              '<span class="detail-item-val">' + esc(pair[1]) + '</span>' +
            '</div>'
          );
        }).join('');

        document.getElementById('pb-detail-tbody').innerHTML = items.map(function (it) {
          var jk = it.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
          var metodeLbl = it.metode_harga === 'per_kg'
            ? API.formatRupiah(it.harga_satuan) + '/kg'
            : API.formatRupiah(it.harga_satuan) + '/ekor';

          var kurbanBadge = Number(it.untuk_kurban) === 1
            ? ' <span class="badge badge-kurban">Kurban</span>'
            : '';

          return (
            '<tr>' +
              '<td class="cell-code font-mono cell-primary" data-label="Ear Tag">' + esc(it.ear_tag) + '</td>' +
              '<td data-label="Ras &amp; Profil">' + esc(it.nama_ras) + ' (' + esc(jk) + ', ' + esc(it.umur_bulan) + ' bln)' + kurbanBadge + '</td>' +
              '<td class="tabular-nums" data-label="Bobot Beli">' + esc(API.formatAngka(it.bobot_beli_kg)) + ' kg</td>' +
              '<td class="tabular-nums" data-label="Harga Satuan">' + esc(metodeLbl) + '</td>' +
              '<td data-label="Kandang Tujuan">' + esc(it.nama_kandang) + '</td>' +
              '<td class="tabular-nums cell-primary" data-label="Subtotal">' + esc(API.formatRupiah(it.subtotal)) + '</td>' +
            '</tr>'
          );
        }).join('');

        loadingEl.hidden = true;
        contentEl.hidden = false;
      } catch (err) {
        loadingEl.hidden = true;
        setAlert(alertEl, alertText, err.message);
      }
    }

    btnTambah.addEventListener('click', function () {
      setAlert(pbAlert, pbAlertText, '');
      pbForm.reset();
      catatanManualPb = false;
      document.getElementById('pb-tanggal').value = tanggalHariIniLokal();
      document.getElementById('pb-metode').value = 'tunai';
      itemsContainer.innerHTML = '';
      itemCounter = 0;
      var firstCard = tambahBarisEkor();
      UI.openDialog(formDialog, btnTambah);
      var firstTag = firstCard.querySelector('[data-field="ear_tag"]');
      if (firstTag) firstTag.focus();
    });

    if (pbPemasok) pbPemasok.addEventListener('change', perbaruiRingkasanForm);
    if (pbMetode) pbMetode.addEventListener('change', perbaruiRingkasanForm);
    if (pbCatatan) {
      pbCatatan.addEventListener('input', function () {
        catatanManualPb = pbCatatan.value.trim() !== '';
        if (pbCatatanBadge) {
          pbCatatanBadge.textContent = catatanManualPb ? 'Diedit manual' : 'Otomatis terisi';
        }
      });
    }
    if (btnResetCatatanPb) {
      btnResetCatatanPb.addEventListener('click', function () {
        catatanManualPb = false;
        perbaruiRingkasanForm();
      });
    }

    btnTambahEkor.addEventListener('click', function () {
      var card = tambahBarisEkor();
      var tagInput = card.querySelector('[data-field="ear_tag"]');
      if (tagInput) tagInput.focus();
    });

    itemsContainer.addEventListener('input', perbaruiRingkasanForm);
    itemsContainer.addEventListener('change', perbaruiRingkasanForm);

    itemsContainer.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-remove-item]');
      if (!btn || btn.disabled) return;
      var card = btn.closest('.tx-item-card');
      if (card) {
        card.remove();
        perbaruiRingkasanForm();
      }
    });

    pbForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      setAlert(pbAlert, pbAlertText, '');

      var cards = Array.from(itemsContainer.querySelectorAll('.tx-item-card'));
      var items = cards.map(function (card) {
        return {
          ear_tag: card.querySelector('[data-field="ear_tag"]').value.trim().toUpperCase(),
          ras_id: card.querySelector('[data-field="ras_id"]').value,
          jenis_kelamin: card.querySelector('[data-field="jenis_kelamin"]').value,
          umur_bulan: card.querySelector('[data-field="umur_bulan"]').value,
          bobot_beli_kg: card.querySelector('[data-field="bobot_beli_kg"]').value,
          metode_harga: card.querySelector('[data-field="metode_harga"]').value,
          harga_satuan: card.querySelector('[data-field="harga_satuan"]').value,
          kandang_tujuan_id: card.querySelector('[data-field="kandang_tujuan_id"]').value,
          untuk_kurban: card.querySelector('[data-field="untuk_kurban"]').checked ? 1 : 0,
        };
      });

      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Menyimpan Transaksi...';
      try {
        var res = await API.request('/pembelian.php', {
          method: 'POST',
          body: {
            tanggal_pembelian: document.getElementById('pb-tanggal').value,
            pemasok_id: document.getElementById('pb-pemasok').value,
            metode_pembayaran: document.getElementById('pb-metode').value,
            catatan: document.getElementById('pb-catatan').value.trim(),
            items: items,
          },
        });
        formDialog.close();
        API.showToast(res.message, 'success');
        await muatReferensi();
        await muatData();
      } catch (err) {
        setAlert(pbAlert, pbAlertText, err.message);
      } finally {
        btnSimpan.disabled = false;
        btnSimpan.textContent = 'Simpan Pembelian & Tambah Stok';
      }
    });

    tbody.addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-action="detail"]');
      if (!btn) return;
      bukaDetail(Number(btn.dataset.id), btn);
    });

    filterQ.addEventListener('input', API.debounce(muatData, 250));
    filterPemasok.addEventListener('change', muatData);
    if (filterMetode) {
      filterMetode.addEventListener('change', muatData);
    }
    filterMulai.addEventListener('change', muatData);
    filterSelesai.addEventListener('change', muatData);

    await muatReferensi();
    await muatData();
  });
})(window);
