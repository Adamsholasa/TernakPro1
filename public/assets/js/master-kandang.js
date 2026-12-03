/**
 * Modul Master Kandang / Blok (/public/master-kandang.html).
 * Akses tulis khusus peran admin_kasir.
 */
(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var user = await global.TernakLayout.init({
      activeMenu: 'kandang',
      pageTitle: 'Kandang / Blok',
      allowedRoles: ['admin_kasir'],
    });
    if (!user || user.peran !== 'admin_kasir') return;

    var API = global.TernakAPI;
    var UI = global.TernakLayout;
    var esc = API.escapeHtml;

    var tbody = document.getElementById('kandang-tbody');
    var summaryInfo = document.getElementById('kandang-summary-info');
    var filterQ = document.getElementById('filter-q');
    var filterStatus = document.getElementById('filter-status');
    var btnTambah = document.getElementById('btn-tambah-kandang');

    var dialog = document.getElementById('kandang-dialog');
    var dialogTitle = document.getElementById('kandang-dialog-title');
    var form = document.getElementById('kandang-form');
    var formAlert = document.getElementById('kandang-form-alert');
    var formAlertText = document.getElementById('kandang-form-alert-text');
    var btnSimpan = document.getElementById('btn-simpan-kandang');

    var inputId = document.getElementById('kandang-id');
    var inputKode = document.getElementById('kandang-kode');
    var inputKapasitas = document.getElementById('kandang-kapasitas');
    var inputNama = document.getElementById('kandang-nama');
    var inputLokasi = document.getElementById('kandang-lokasi');
    var inputKeterangan = document.getElementById('kandang-keterangan');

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
      dialogTitle.textContent = 'Tambah Kandang / Blok';
      btnSimpan.textContent = 'Simpan Data';
      UI.openDialog(dialog, triggerEl);
      inputKode.focus();
    }

    function bukaFormEdit(item, triggerEl) {
      sembunyikanErrorForm();
      inputId.value = String(item.id);
      inputKode.value = item.kode_kandang;
      inputKapasitas.value = String(item.kapasitas);
      inputNama.value = item.nama_kandang;
      inputLokasi.value = item.lokasi;
      inputKeterangan.value = item.keterangan || '';
      dialogTitle.textContent = 'Ubah Kandang / Blok';
      btnSimpan.textContent = 'Simpan Perubahan';
      UI.openDialog(dialog, triggerEl);
      inputNama.focus();
    }

    async function toggleStatus(item, triggerEl) {
      var targetStatus = item.status_aktif === 1 ? 0 : 1;
      var aksi = targetStatus === 0 ? 'Nonaktifkan' : 'Aktifkan';
      var setuju = await UI.confirmDialog({
        judul: aksi + ' Kandang',
        pesan: aksi + ' "' + item.nama_kandang + '"?',
        labelSetuju: aksi,
        bahaya: targetStatus === 0,
        triggerEl: triggerEl,
      });
      if (!setuju) return;

      try {
        var res = await API.request('/kandang.php', {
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
        UI.renderTableState(tbody, 8, 'empty', 'Belum ada data kandang yang cocok dengan filter.');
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
            '<td class="font-mono" data-label="Kode">' + esc(item.kode_kandang) + '</td>' +
            '<td data-label="Nama Kandang">' +
              '<span class="cell-primary">' + esc(item.nama_kandang) + '</span>' +
              (item.keterangan ? '<span class="cell-sub">' + esc(item.keterangan) + '</span>' : '') +
            '</td>' +
            '<td data-label="Lokasi">' + esc(item.lokasi) + '</td>' +
            '<td class="tabular-nums" data-label="Kapasitas">' + esc(item.kapasitas) + ' ekor</td>' +
            '<td class="tabular-nums" data-label="Terisi (Aktif)">' + esc(item.terisi) + ' ekor</td>' +
            '<td class="tabular-nums" data-label="Sisa Slot">' + esc(item.sisa_kapasitas) + ' ekor</td>' +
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
      UI.renderTableState(tbody, 8, 'loading', 'Memuat daftar kandang...');
      var params = new URLSearchParams();
      if (filterQ.value.trim()) params.set('q', filterQ.value.trim());
      if (filterStatus.value !== 'semua') params.set('status', filterStatus.value);

      try {
        var res = await API.request('/kandang.php?' + params.toString());
        daftarItem = res.data.items || [];
        var totalKap = daftarItem.reduce(function (acc, k) { return acc + (k.status_aktif === 1 ? k.kapasitas : 0); }, 0);
        var totalIsi = daftarItem.reduce(function (acc, k) { return acc + k.terisi; }, 0);
        summaryInfo.textContent = daftarItem.length + ' kandang | Terisi: ' + totalIsi + ' / ' + totalKap + ' kapasitas aktif';
        renderRows();
      } catch (err) {
        UI.renderTableState(tbody, 8, 'error', err.message, muatData);
      }
    }

    btnTambah.addEventListener('click', function () {
      bukaFormTambah(btnTambah);
    });

    tbody.addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-action]');
      if (!btn) return;
      var id = Number(btn.dataset.id);
      var item = daftarItem.find(function (k) { return k.id === id; });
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
        kode_kandang: inputKode.value.trim().toUpperCase(),
        nama_kandang: inputNama.value.trim(),
        lokasi: inputLokasi.value.trim(),
        kapasitas: inputKapasitas.value,
        keterangan: inputKeterangan.value.trim(),
      };
      if (idEdit) payload.id = idEdit;

      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Menyimpan...';
      try {
        var res = await API.request('/kandang.php', {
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
