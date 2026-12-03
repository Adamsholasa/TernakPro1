/**
 * Modul Manajemen Pengguna (/public/pengguna.html).
 * Khusus peran pemilik. Kasir dilarang mengelola pengguna.
 */
(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var user = await global.TernakLayout.init({
      activeMenu: 'pengguna',
      pageTitle: 'Manajemen Pengguna',
      allowedRoles: ['pemilik'],
    });
    if (!user || user.peran !== 'pemilik') return;

    var API = global.TernakAPI;
    var UI = global.TernakLayout;
    var esc = API.escapeHtml;

    var tbody = document.getElementById('pengguna-tbody');
    var summaryInfo = document.getElementById('pengguna-summary-info');
    var filterQ = document.getElementById('filter-q');
    var filterPeran = document.getElementById('filter-peran');
    var filterStatus = document.getElementById('filter-status');
    var btnTambah = document.getElementById('btn-tambah-pengguna');

    var dialog = document.getElementById('pengguna-dialog');
    var dialogTitle = document.getElementById('pengguna-dialog-title');
    var form = document.getElementById('pengguna-form');
    var formAlert = document.getElementById('pengguna-form-alert');
    var formAlertText = document.getElementById('pengguna-form-alert-text');
    var btnSimpan = document.getElementById('btn-simpan-pengguna');

    var inputId = document.getElementById('pengguna-id');
    var inputUsername = document.getElementById('pengguna-username');
    var inputPeran = document.getElementById('pengguna-peran');
    var inputNama = document.getElementById('pengguna-nama');
    var inputPassword = document.getElementById('pengguna-password');
    var passwordHint = document.getElementById('pengguna-password-hint');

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
      inputPeran.disabled = false;
      inputPassword.required = true;
      inputPassword.placeholder = 'Minimal 8 karakter';
      passwordHint.textContent = 'Wajib diisi minimal 8 karakter untuk akun baru.';
      dialogTitle.textContent = 'Tambah Pengguna';
      btnSimpan.textContent = 'Simpan Pengguna';
      UI.openDialog(dialog, triggerEl);
      inputUsername.focus();
    }

    function bukaFormEdit(item, triggerEl) {
      sembunyikanErrorForm();
      inputId.value = String(item.id);
      inputUsername.value = item.username;
      inputPeran.value = item.peran;
      inputPeran.disabled = Boolean(item.is_self);
      inputNama.value = item.nama_lengkap;
      inputPassword.value = '';
      inputPassword.required = false;
      inputPassword.placeholder = 'Kosongkan jika tidak mengubah password';
      passwordHint.textContent = 'Isi minimal 8 karakter hanya jika ingin mereset password pengguna ini.';
      dialogTitle.textContent = 'Ubah Pengguna';
      btnSimpan.textContent = 'Simpan Perubahan';
      UI.openDialog(dialog, triggerEl);
      inputNama.focus();
    }

    async function toggleStatus(item, triggerEl) {
      var targetStatus = item.status_aktif === 1 ? 0 : 1;
      var aksi = targetStatus === 0 ? 'Nonaktifkan' : 'Aktifkan';
      var setuju = await UI.confirmDialog({
        judul: aksi + ' Akun Pengguna',
        pesan: aksi + ' akun "' + item.nama_lengkap + '" (@' + item.username + ')?',
        labelSetuju: aksi,
        bahaya: targetStatus === 0,
        triggerEl: triggerEl,
      });
      if (!setuju) return;

      try {
        var res = await API.request('/pengguna.php', {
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
        UI.renderTableState(tbody, 5, 'empty', 'Belum ada pengguna yang cocok dengan filter.');
        return;
      }

      tbody.innerHTML = daftarItem.map(function (item) {
        var aktif = item.status_aktif === 1;
        var badgeStatus = aktif
          ? '<span class="badge badge-aktif">Aktif</span>'
          : '<span class="badge badge-nonaktif">Nonaktif</span>';
        var labelPeran = UI.LABEL_PERAN[item.peran] || item.peran;
        var labelToggle = aktif ? 'Nonaktifkan' : 'Aktifkan';

        var toggleBtn = item.is_self
          ? '<button type="button" class="btn btn-ghost btn-sm" disabled title="Akun aktif Anda sendiri tidak dapat dinonaktifkan">' + UI.ICONS.power + '<span>Akun Sendiri</span></button>'
          : '<button type="button" class="btn btn-ghost btn-sm" data-action="toggle" data-id="' + item.id + '">' + UI.ICONS.power + '<span>' + labelToggle + '</span></button>';

        return (
          '<tr>' +
            '<td class="font-mono" data-label="Username">' + esc(item.username) + (item.is_self ? ' <span class="badge badge-netral">Anda</span>' : '') + '</td>' +
            '<td class="cell-primary" data-label="Nama Lengkap">' + esc(item.nama_lengkap) + '</td>' +
            '<td data-label="Peran"><span class="badge badge-netral">' + esc(labelPeran) + '</span></td>' +
            '<td data-label="Status">' + badgeStatus + '</td>' +
            '<td class="td-actions" data-label="Aksi">' +
              '<div class="table-actions">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="' + item.id + '">' + UI.ICONS.edit + '<span>Ubah</span></button>' +
                toggleBtn +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');
    }

    async function muatData() {
      UI.renderTableState(tbody, 5, 'loading', 'Memuat daftar pengguna...');
      var params = new URLSearchParams();
      if (filterQ.value.trim()) params.set('q', filterQ.value.trim());
      if (filterPeran.value) params.set('peran', filterPeran.value);
      if (filterStatus.value !== 'semua') params.set('status', filterStatus.value);

      try {
        var res = await API.request('/pengguna.php?' + params.toString());
        daftarItem = res.data.items || [];
        summaryInfo.textContent = daftarItem.length + ' akun ditampilkan';
        renderRows();
      } catch (err) {
        UI.renderTableState(tbody, 5, 'error', err.message, muatData);
      }
    }

    btnTambah.addEventListener('click', function () {
      bukaFormTambah(btnTambah);
    });

    tbody.addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-action]');
      if (!btn || btn.disabled) return;
      var id = Number(btn.dataset.id);
      var item = daftarItem.find(function (u) { return u.id === id; });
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
        username: inputUsername.value.trim().toLowerCase(),
        nama_lengkap: inputNama.value.trim(),
        peran: inputPeran.value,
        password: inputPassword.value,
      };
      if (idEdit) payload.id = idEdit;

      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Menyimpan...';
      try {
        var res = await API.request('/pengguna.php', {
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
        btnSimpan.textContent = idEdit ? 'Simpan Perubahan' : 'Simpan Pengguna';
      }
    });

    filterQ.addEventListener('input', API.debounce(muatData, 250));
    filterPeran.addEventListener('change', muatData);
    filterStatus.addEventListener('change', muatData);

    muatData();
  });
})(window);
