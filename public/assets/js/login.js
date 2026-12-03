/**
 * Logika halaman Login TernakPOS.
 * Memeriksa sesi aktif, mengelola form login, loading state, pesan error,
 * dan tombol tampilkan/sembunyikan password.
 */
(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var form = document.getElementById('login-form');
    var inputUsername = document.getElementById('username');
    var inputPassword = document.getElementById('password');
    var btnSubmit = document.getElementById('btn-login-submit');
    var btnTogglePassword = document.getElementById('btn-toggle-password');
    var alertBox = document.getElementById('login-alert');
    var alertText = document.getElementById('login-alert-text');

    var alertIcon = alertBox.querySelector('.alert-icon');

    var ALERT_PATHS = {
      error: '<path d="M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24m0 192a88 88 0 1 1 88-88a88.1 88.1 0 0 1-88 88m-8-80V80a8 8 0 0 1 16 0v56a8 8 0 0 1-16 0m20 36a12 12 0 1 1-12-12a12 12 0 0 1 12 12"/>',
      warning: '<path d="M236.8 188.09L149.35 36.22a24.76 24.76 0 0 0-42.7 0L19.2 188.09a23.51 23.51 0 0 0 0 23.72A24.35 24.35 0 0 0 40.55 224h174.9a24.35 24.35 0 0 0 21.33-12.19a23.51 23.51 0 0 0 .02-23.72M120 104a8 8 0 0 1 16 0v40a8 8 0 0 1-16 0Zm8 88a12 12 0 1 1 12-12a12 12 0 0 1-12 12"/>',
      success: '<path d="M173.66 98.34a8 8 0 0 1 0 11.32l-56 56a8 8 0 0 1-11.32 0l-24-24a8 8 0 0 1 11.32-11.32L112 148.69l50.34-50.35a8 8 0 0 1 11.32 0M232 128A104 104 0 1 1 128 24a104.11 104.11 0 0 1 104 104m-16 0a88 88 0 1 0-88 88a88.1 88.1 0 0 0 88-88"/>',
    };

    function tampilkanPesan(pesan, tipe) {
      var jenis = tipe || 'error';
      alertBox.className = 'alert alert-' + jenis;
      alertBox.setAttribute('role', jenis === 'error' ? 'alert' : 'status');
      if (alertIcon && ALERT_PATHS[jenis]) {
        alertIcon.innerHTML = ALERT_PATHS[jenis];
      }
      alertText.textContent = pesan;
      alertBox.hidden = false;
    }

    function sembunyikanPesan() {
      alertBox.hidden = true;
      alertText.textContent = '';
    }

    function setLoading(sedangMemuat) {
      btnSubmit.disabled = sedangMemuat;
      inputUsername.readOnly = sedangMemuat;
      inputPassword.readOnly = sedangMemuat;

      if (sedangMemuat) {
        btnSubmit.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span><span>Memverifikasi...</span>';
      } else {
        btnSubmit.textContent = 'Masuk ke Sistem';
      }
    }

    // Tampilkan informasi jika datang dari redirect sesi habis atau logout
    var params = new URLSearchParams(global.location.search);
    var alasan = params.get('alasan');
    if (alasan === 'sesi_habis') {
      tampilkanPesan('Sesi Anda telah berakhir. Silakan masuk kembali.', 'warning');
    } else if (alasan === 'keluar') {
      tampilkanPesan('Anda berhasil keluar dari sistem.', 'success');
    }

    // Jika sesi sudah aktif, langsung arahkan ke dashboard
    global.TernakAPI.me({ skipAuthRedirect: true })
      .then(function () {
        global.location.replace(global.TernakAPI.PUBLIC_BASE + '/dashboard.html');
      })
      .catch(function () {
        // Belum login, biarkan pengguna mengisi form
      });

    // Tombol tampilkan / sembunyikan password
    btnTogglePassword.addEventListener('click', function () {
      var sedangTersembunyi = inputPassword.type === 'password';
      inputPassword.type = sedangTersembunyi ? 'text' : 'password';
      btnTogglePassword.textContent = sedangTersembunyi ? 'Sembunyikan' : 'Tampilkan';
      btnTogglePassword.setAttribute('aria-pressed', sedangTersembunyi ? 'true' : 'false');
      inputPassword.focus();
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      sembunyikanPesan();

      var username = inputUsername.value.trim();
      var password = inputPassword.value;

      inputUsername.removeAttribute('aria-invalid');
      inputPassword.removeAttribute('aria-invalid');

      if (!username || !password) {
        if (!username) inputUsername.setAttribute('aria-invalid', 'true');
        if (!password) inputPassword.setAttribute('aria-invalid', 'true');
        tampilkanPesan('Username dan password wajib diisi.', 'error');
        if (!username) {
          inputUsername.focus();
        } else {
          inputPassword.focus();
        }
        return;
      }

      setLoading(true);
      try {
        await global.TernakAPI.login(username, password);
        global.location.replace(global.TernakAPI.PUBLIC_BASE + '/dashboard.html');
      } catch (err) {
        setLoading(false);
        tampilkanPesan(err.message || 'Gagal masuk ke sistem.', 'error');
        inputPassword.value = '';
        inputPassword.focus();
      }
    });
  });
})(window);
