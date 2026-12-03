/**
 * Modul Master Pemasok / Peternak Mitra (/public/master-pemasok.html).
 * Akses tulis khusus peran admin_kasir.
 */
(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var user = await global.TernakLayout.init({
      activeMenu: 'pemasok',
      pageTitle: 'Pemasok / Peternak Mitra',
      allowedRoles: ['admin_kasir'],
    });
    if (!user || user.peran !== 'admin_kasir') return;

    var API = global.TernakAPI;
    var UI = global.TernakLayout;
    var esc = API.escapeHtml;

    var tbody = document.getElementById('pemasok-tbody');
    var summaryInfo = document.getElementById('pemasok-summary-info');
    var filterQ = document.getElementById('filter-q');
    var filterStatus = document.getElementById('filter-status');
    var btnTambah = document.getElementById('btn-tambah-pemasok');

    var dialog = document.getElementById('pemasok-dialog');
    var dialogTitle = document.getElementById('pemasok-dialog-title');
    var form = document.getElementById('pemasok-form');
    var formAlert = document.getElementById('pemasok-form-alert');
    var formAlertText = document.getElementById('pemasok-form-alert-text');
    var btnSimpan = document.getElementById('btn-simpan-pemasok');

    var inputId = document.getElementById('pemasok-id');
    var inputNama = document.getElementById('pemasok-nama');
    var inputKontak = document.getElementById('pemasok-kontak');
    var inputAlamat = document.getElementById('pemasok-alamat');
    var inputKeterangan = document.getElementById('pemasok-keterangan');

    document.getElementById('icon-search-slot').innerHTML = UI.ICONS.search;
    document.getElementById('icon-plus-slot').innerHTML = UI.ICONS.plus;
    dialog.querySelector('.tp-dialog-close').innerHTML = UI.ICONS.x;
    UI.bindDialog(dialog);

    var daftarItem = [];

    function tampilkanErrorForm(pesan) {
      formAlertText.textContent = pesan;
      formAlert.hidden = false;
    }

    function sembunyikanErrorForm() {
      formAlert.hidden = true;
      formAlertText.textContent = '';
    }

    function bukaFormTambah(triggerEl) {
      sembunyikanErrorForm();
      form.reset();
      inputId.value = '';
      dialogTitle.textContent = 'Tambah Pemasok';
      btnSimpan.textContent = 'Simpan Data';
      UI.openDialog(dialog, triggerEl);
      inputNama.focus();
    }

    function bukaFormEdit(item, triggerEl) {
      sembunyikanErrorForm();
      inputId.value = String(item.id);
      inputNama.value = item.nama_pemasok;
      inputKontak.value = item.kontak;
      inputAlamat.value = item.alamat;
      inputKeterangan.value = item.keterangan || '';
      dialogTitle.textContent = 'Ubah Pemasok';
      btnSimpan.textContent = 'Simpan Perubahan';
      UI.openDialog(dialog, triggerEl);
      inputNama.focus();
    }

    async function toggleStatus(item, triggerEl) {
      var targetStatus = item.status_aktif === 1 ? 0 : 1;
      var aksi = targetStatus === 0 ? 'Nonaktifkan' : 'Aktifkan';
      var setuju = await UI.confirmDialog({
        judul: aksi + ' Pemasok',
        pesan: aksi + ' pemasok "' + item.nama_pemasok + '"?',
        labelSetuju: aksi,
        bahaya: targetStatus === 0,
        triggerEl: triggerEl,
      });
      if (!setuju) return;

      try {
        var res = await API.request('/pemasok.php', {
          method: 'PATCH',
          body: { id: item.id, status_aktif: targetStatus },
        });
        API.showToast(res.message, 'success');
        muatData();
      } catch (err) {
        API.showToast(err.message, 'error');
      }
    }

    function renderRows() {
      if (daftarItem.length === 0) {
        UI.renderTableState(tbody, 6, 'empty', 'Belum ada data pemasok yang cocok dengan filter.');
        return;
      }

      tbody.innerHTML = daftarItem.map(function (item) {
        var aktif = item.status_aktif === 1;
        var badgeStatus = aktif
          ? '<span class="badge badge-aktif">Aktif</span>'
          : '<span class="badge badge-nonaktif">Nonaktif</span>';
        var labelToggle = aktif ? 'Nonaktifkan' : 'Aktifkan';

        return (
          '<tr>' +
            '<td data-label="Nama Pemasok">' +
              '<span class="cell-primary">' + esc(item.nama_pemasok) + '</span>' +
              (item.keterangan ? '<span class="cell-sub">' + esc(item.keterangan) + '</span>' : '') +
            '</td>' +
            '<td class="font-mono" data-label="Kontak">' + esc(item.kontak) + '</td>' +
            '<td data-label="Alamat">' + esc(item.alamat) + '</td>' +
            '<td class="tabular-nums" data-label="Pembelian">' + esc(item.jumlah_pembelian) + ' transaksi</td>' +
            '<td data-label="Status">' + badgeStatus + '</td>' +
            '<td class="td-actions" data-label="Aksi">' +
              '<div class="table-actions">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="' + item.id + '">' + UI.ICONS.edit + '<span>Ubah</span></button>' +
                '<button type="button" class="btn btn-ghost btn-sm" data-action="toggle" data-id="' + item.id + '">' + UI.ICONS.power + '<span>' + labelToggle + '</span></button>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');
    }

    async function muatData() {
      UI.renderTableState(tbody, 6, 'loading', 'Memuat daftar pemasok...');
      var params = new URLSearchParams();
      if (filterQ.value.trim()) params.set('q', filterQ.value.trim());
      if (filterStatus.value !== 'semua') params.set('status', filterStatus.value);

      try {
        var res = await API.request('/pemasok.php?' + params.toString());
        daftarItem = res.data.items || [];
        summaryInfo.textContent = daftarItem.length + ' pemasok ditampilkan';
        renderRows();
      } catch (err) {
        UI.renderTableState(tbody, 6, 'error', err.message, muatData);
      }
    }

    btnTambah.addEventListener('click', function () {
      bukaFormTambah(btnTambah);
    });

    tbody.addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-action]');
      if (!btn) return;
      var id = Number(btn.dataset.id);
      var item = daftarItem.find(function (p) { return p.id === id; });
      if (!item) return;

      if (btn.dataset.action === 'edit') {
        bukaFormEdit(item, btn);
      } else if (btn.dataset.action === 'toggle') {
        toggleStatus(item, btn);
      }
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      sembunyikanErrorForm();

      var idEdit = inputId.value ? Number(inputId.value) : null;
      var payload = {
        nama_pemasok: inputNama.value.trim(),
        kontak: inputKontak.value.trim(),
        alamat: inputAlamat.value.trim(),
        keterangan: inputKeterangan.value.trim(),
      };
      if (idEdit) payload.id = idEdit;

      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Menyimpan...';
      try {
        var res = await API.request('/pemasok.php', {
          method: idEdit ? 'PUT' : 'POST',
          body: payload,
        });
        dialog.close();
        API.showToast(res.message, 'success');
        muatData();
      } catch (err) {
        tampilkanErrorForm(err.message);
      } finally {
        btnSimpan.disabled = false;
        btnSimpan.textContent = idEdit ? 'Simpan Perubahan' : 'Simpan Data';
      }
    });

    filterQ.addEventListener('input', API.debounce(muatData, 250));
    filterStatus.addEventListener('change', muatData);

    muatData();
  });
})(window);
