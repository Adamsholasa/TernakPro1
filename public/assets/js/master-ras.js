/**
 * Modul Master Jenis & Ras Lembu (/public/master-ras.html).
 * Akses tulis khusus peran admin_kasir.
 */
(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var user = await global.TernakLayout.init({
      activeMenu: 'ras',
      pageTitle: 'Jenis & Ras Lembu',
      allowedRoles: ['admin_kasir'],
    });
    if (!user || user.peran !== 'admin_kasir') return;

    var API = global.TernakAPI;
    var UI = global.TernakLayout;
    var esc = API.escapeHtml;

    var tbody = document.getElementById('ras-tbody');
    var summaryInfo = document.getElementById('ras-summary-info');
    var filterQ = document.getElementById('filter-q');
    var filterStatus = document.getElementById('filter-status');
    var btnTambah = document.getElementById('btn-tambah-ras');

    var dialog = document.getElementById('ras-dialog');
    var dialogTitle = document.getElementById('ras-dialog-title');
    var form = document.getElementById('ras-form');
    var formAlert = document.getElementById('ras-form-alert');
    var formAlertText = document.getElementById('ras-form-alert-text');
    var btnSimpan = document.getElementById('btn-simpan-ras');

    var inputId = document.getElementById('ras-id');
    var inputKode = document.getElementById('ras-kode');
    var inputNama = document.getElementById('ras-nama');
    var inputHargaMin = document.getElementById('ras-harga-min');
    var inputHargaMax = document.getElementById('ras-harga-max');
    var inputHargaKg = document.getElementById('ras-harga-kg');
    var inputAmbang = document.getElementById('ras-ambang');
    var inputKarakteristik = document.getElementById('ras-karakteristik');

    document.getElementById('icon-search-slot').innerHTML = UI.ICONS.search;
    document.getElementById('icon-plus-slot').innerHTML = UI.ICONS.plus;
    dialog.querySelector('.tp-dialog-close').innerHTML = UI.ICONS.x;
    UI.bindDialog(dialog);

    var daftarItem = [];
    var ambangGlobal = 3;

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
      dialogTitle.textContent = 'Tambah Ras Lembu';
      btnSimpan.textContent = 'Simpan Data';
      UI.openDialog(dialog, triggerEl);
      inputKode.focus();
    }

    function bukaFormEdit(item, triggerEl) {
      sembunyikanErrorForm();
      inputId.value = String(item.id);
      inputKode.value = item.kode_ras;
      inputNama.value = item.nama_ras;
      inputHargaMin.value = String(item.harga_min);
      inputHargaMax.value = String(item.harga_max);
      inputHargaKg.value = String(item.harga_per_kg_acuan);
      inputAmbang.value = item.ambang_stok_minimal !== null ? String(item.ambang_stok_minimal) : '';
      inputKarakteristik.value = item.karakteristik || '';
      dialogTitle.textContent = 'Ubah Ras Lembu';
      btnSimpan.textContent = 'Simpan Perubahan';
      UI.openDialog(dialog, triggerEl);
      inputNama.focus();
    }

    async function toggleStatus(item, triggerEl) {
      var targetStatus = item.status_aktif === 1 ? 0 : 1;
      var aksi = targetStatus === 0 ? 'Nonaktifkan' : 'Aktifkan';
      var setuju = await UI.confirmDialog({
        judul: aksi + ' Ras Lembu',
        pesan: aksi + ' ras "' + item.nama_ras + '"?',
        labelSetuju: aksi,
        bahaya: targetStatus === 0,
        triggerEl: triggerEl,
      });
      if (!setuju) return;

      try {
        var res = await API.request('/ras.php', {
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
        UI.renderTableState(tbody, 8, 'empty', 'Belum ada data ras lembu yang cocok dengan filter.');
        return;
      }

      tbody.innerHTML = daftarItem.map(function (item) {
        var aktif = item.status_aktif === 1;
        var badgeStatus = aktif
          ? '<span class="badge badge-aktif">Aktif</span>'
          : '<span class="badge badge-nonaktif">Nonaktif</span>';

        var ambangText = item.ambang_stok_minimal !== null
          ? esc(item.ambang_stok_minimal) + ' ekor (khusus)'
          : esc(item.ambang_efektif) + ' ekor (global)';

        var stokMenipis = aktif && item.stok_tersedia <= item.ambang_efektif;
        var stokBadge = stokMenipis
          ? '<span class="badge badge-booking">' + esc(item.stok_tersedia) + ' ekor (Menipis)</span>'
          : '<span class="tabular-nums">' + esc(item.stok_tersedia) + ' ekor</span>';

        var labelToggle = aktif ? 'Nonaktifkan' : 'Aktifkan';

        return (
          '<tr>' +
            '<td class="font-mono" data-label="Kode">' + esc(item.kode_ras) + '</td>' +
            '<td data-label="Nama Ras">' +
              '<div class="breed-cell">' +
                '<img class="breed-thumb" src="' + esc(API.getFotoRas(item.kode_ras, item.nama_ras)) + '" alt="' + esc(item.nama_ras) + '" loading="lazy">' +
                '<div>' +
                  '<span class="cell-primary">' + esc(item.nama_ras) + '</span>' +
                  (item.karakteristik ? '<span class="cell-sub">' + esc(item.karakteristik) + '</span>' : '') +
                '</div>' +
              '</div>' +
            '</td>' +
            '<td class="tabular-nums" data-label="Kisaran / Ekor">' + esc(API.formatRupiah(item.harga_min)) + ' - ' + esc(API.formatRupiah(item.harga_max)) + '</td>' +
            '<td class="tabular-nums" data-label="Acuan / Kg">' + esc(API.formatRupiah(item.harga_per_kg_acuan)) + '/kg</td>' +
            '<td data-label="Ambang Stok">' + ambangText + '</td>' +
            '<td data-label="Stok Tersedia">' + stokBadge + '</td>' +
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
      UI.renderTableState(tbody, 8, 'loading', 'Memuat daftar ras lembu...');
      var params = new URLSearchParams();
      if (filterQ.value.trim()) params.set('q', filterQ.value.trim());
      if (filterStatus.value !== 'semua') params.set('status', filterStatus.value);

      try {
        var res = await API.request('/ras.php?' + params.toString());
        daftarItem = res.data.items || [];
        ambangGlobal = res.data.ambang_global || 3;
        summaryInfo.textContent = daftarItem.length + ' ras ditampilkan | Ambang global: ' + ambangGlobal + ' ekor';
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
      var item = daftarItem.find(function (r) { return r.id === id; });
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
        kode_ras: inputKode.value.trim().toUpperCase(),
        nama_ras: inputNama.value.trim(),
        harga_min: inputHargaMin.value,
        harga_max: inputHargaMax.value,
        harga_per_kg_acuan: inputHargaKg.value,
        ambang_stok_minimal: inputAmbang.value.trim() === '' ? null : inputAmbang.value.trim(),
        karakteristik: inputKarakteristik.value.trim(),
      };
      if (idEdit) payload.id = idEdit;

      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Menyimpan...';
      try {
        var res = await API.request('/ras.php', {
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
