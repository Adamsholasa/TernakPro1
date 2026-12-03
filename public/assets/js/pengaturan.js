/**
 * Modul Pengaturan Sistem (/public/pengaturan.html).
 * Khusus peran pemilik.
 */
(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var user = await global.TernakLayout.init({
      activeMenu: 'pengaturan',
      pageTitle: 'Pengaturan Sistem',
      allowedRoles: ['pemilik'],
    });
    if (!user || user.peran !== 'pemilik') return;

    var API = global.TernakAPI;

    var loadingEl = document.getElementById('pengaturan-loading');
    var alertBox = document.getElementById('pengaturan-alert');
    var alertText = document.getElementById('pengaturan-alert-text');
    var form = document.getElementById('pengaturan-form');
    var btnSimpan = document.getElementById('btn-simpan-pengaturan');

    var inputAmbang = document.getElementById('set-ambang');
    var inputNamaUsaha = document.getElementById('set-nama-usaha');
    var inputTeleponUsaha = document.getElementById('set-telepon-usaha');
    var inputAlamatUsaha = document.getElementById('set-alamat-usaha');

    function tampilkanAlert(pesan, tipe) {
      alertBox.className = 'alert alert-' + (tipe || 'error');
      alertBox.setAttribute('role', tipe === 'error' ? 'alert' : 'status');
      alertText.textContent = pesan;
      alertBox.hidden = false;
    }

    function sembunyikanAlert() {
      alertBox.hidden = true;
      alertText.textContent = '';
    }

    async function muatPengaturan() {
      loadingEl.hidden = false;
      form.hidden = true;
      sembunyikanAlert();

      try {
        var res = await API.request('/pengaturan.php');
        var cfg = res.data.pengaturan || {};
        inputAmbang.value = String(cfg.ambang_stok_menipis !== undefined ? cfg.ambang_stok_menipis : 3);
        inputNamaUsaha.value = cfg.nama_usaha || '';
        inputTeleponUsaha.value = cfg.telepon_usaha || '';
        inputAlamatUsaha.value = cfg.alamat_usaha || '';
        loadingEl.hidden = true;
        form.hidden = false;
      } catch (err) {
        loadingEl.hidden = true;
        tampilkanAlert(err.message || 'Gagal memuat pengaturan sistem.', 'error');
      }
    }

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      sembunyikanAlert();

      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Menyimpan...';
      try {
        var res = await API.request('/pengaturan.php', {
          method: 'PUT',
          body: {
            ambang_stok_menipis: inputAmbang.value,
            nama_usaha: inputNamaUsaha.value.trim(),
            telepon_usaha: inputTeleponUsaha.value.trim(),
            alamat_usaha: inputAlamatUsaha.value.trim(),
          },
        });
        API.showToast(res.message, 'success');
        tampilkanAlert(res.message, 'success');
      } catch (err) {
        tampilkanAlert(err.message, 'error');
      } finally {
        btnSimpan.disabled = false;
        btnSimpan.textContent = 'Simpan Pengaturan';
      }
    });

    muatPengaturan();
  });
})(window);
