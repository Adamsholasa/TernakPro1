/**
 * Modul Master Pelanggan (/public/master-pelanggan.html).
 * Akses tulis khusus peran admin_kasir.
 */
(function (global) {
  'use strict';

  var LABEL_TIPE = {
    pedagang_daging: 'Pedagang Daging',
    panitia_kurban: 'Panitia Kurban',
    perorangan: 'Perorangan',
  };

  document.addEventListener('DOMContentLoaded', async function () {
    var user = await global.TernakLayout.init({
      activeMenu: 'pelanggan',
      pageTitle: 'Pelanggan',
      allowedRoles: ['admin_kasir'],
    });
    if (!user || user.peran !== 'admin_kasir') return;

    var API = global.TernakAPI;
    var UI = global.TernakLayout;
    var esc = API.escapeHtml;

    var tbody = document.getElementById('pelanggan-tbody');
    var summaryInfo = document.getElementById('pelanggan-summary-info');
    var filterQ = document.getElementById('filter-q');
    var filterTipe = document.getElementById('filter-tipe');
    var filterStatus = document.getElementById('filter-status');
    var btnTambah = document.getElementById('btn-tambah-pelanggan');

    var dialog = document.getElementById('pelanggan-dialog');
    var dialogTitle = document.getElementById('pelanggan-dialog-title');
    var form = document.getElementById('pelanggan-form');
    var formAlert = document.getElementById('pelanggan-form-alert');
    var formAlertText = document.getElementById('pelanggan-form-alert-text');
    var btnSimpan = document.getElementById('btn-simpan-pelanggan');

    var inputId = document.getElementById('pelanggan-id');
    var inputNama = document.getElementById('pelanggan-nama');
    var inputTipe = document.getElementById('pelanggan-tipe');
    var inputKontak = document.getElementById('pelanggan-kontak');
    var inputAlamat = document.getElementById('pelanggan-alamat');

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
      dialogTitle.textContent = 'Tambah Pelanggan';
      btnSimpan.textContent = 'Simpan Data';
      UI.openDialog(dialog, triggerEl);
      inputNama.focus();
    }

    function bukaFormEdit(item, triggerEl) {
      sembunyikanErrorForm();
      inputId.value = String(item.id);
      inputNama.value = item.nama_pelanggan;
      inputTipe.value = item.tipe_pelanggan;
      inputKontak.value = item.kontak;
      inputAlamat.value = item.alamat;
      dialogTitle.textContent = 'Ubah Pelanggan';
      btnSimpan.textContent = 'Simpan Perubahan';
      UI.openDialog(dialog, triggerEl);
      inputNama.focus();
    }

    async function toggleStatus(item, triggerEl) {
      var targetStatus = item.status_aktif === 1 ? 0 : 1;
      var aksi = targetStatus === 0 ? 'Nonaktifkan' : 'Aktifkan';
      var setuju = await UI.confirmDialog({
        judul: aksi + ' Pelanggan',
        pesan: aksi + ' pelanggan "' + item.nama_pelanggan + '"?',
        labelSetuju: aksi,
        bahaya: targetStatus === 0,
        triggerEl: triggerEl,
      });
      if (!setuju) return;

      try {
        var res = await API.request('/pelanggan.php', {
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
        UI.renderTableState(tbody, 7, 'empty', 'Belum ada data pelanggan yang cocok dengan filter.');
        return;
      }

      tbody.innerHTML = daftarItem.map(function (item) {
        var aktif = item.status_aktif === 1;
        var badgeStatus = aktif
          ? '<span class="badge badge-aktif">Aktif</span>'
          : '<span class="badge badge-nonaktif">Nonaktif</span>';
        var labelTipe = LABEL_TIPE[item.tipe_pelanggan] || item.tipe_pelanggan;
        var labelToggle = aktif ? 'Nonaktifkan' : 'Aktifkan';

        return (
          '<tr>' +
            '<td class="cell-primary" data-label="Nama Pelanggan">' + esc(item.nama_pelanggan) + '</td>' +
            '<td data-label="Tipe"><span class="badge badge-netral">' + esc(labelTipe) + '</span></td>' +
            '<td class="font-mono" data-label="Kontak">' + esc(item.kontak) + '</td>' +
            '<td data-label="Alamat">' + esc(item.alamat) + '</td>' +
            '<td class="tabular-nums" data-label="Transaksi">' + esc(item.jumlah_penjualan) + ' transaksi</td>' +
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
      UI.renderTableState(tbody, 7, 'loading', 'Memuat daftar pelanggan...');
      var params = new URLSearchParams();
      if (filterQ.value.trim()) params.set('q', filterQ.value.trim());
      if (filterTipe.value) params.set('tipe_pelanggan', filterTipe.value);
      if (filterStatus.value !== 'semua') params.set('status', filterStatus.value);

      try {
        var res = await API.request('/pelanggan.php?' + params.toString());
        daftarItem = res.data.items || [];
        summaryInfo.textContent = daftarItem.length + ' pelanggan ditampilkan';
        renderRows();
      } catch (err) {
        UI.renderTableState(tbody, 7, 'error', err.message, muatData);
      }
    }

    btnTambah.addEventListener('click', function () {
      bukaFormTambah(btnTambah);
    });

    tbody.addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-action]');
      if (!btn) return;
      var id = Number(btn.dataset.id);
      var item = daftarItem.find(function (c) { return c.id === id; });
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
        nama_pelanggan: inputNama.value.trim(),
        tipe_pelanggan: inputTipe.value,
        kontak: inputKontak.value.trim(),
        alamat: inputAlamat.value.trim(),
      };
      if (idEdit) payload.id = idEdit;

      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Menyimpan...';
      try {
        var res = await API.request('/pelanggan.php', {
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
    filterTipe.addEventListener('change', muatData);
    filterStatus.addEventListener('change', muatData);

    muatData();
  });
})(window);
