/**
 * Helper fetch bersama untuk seluruh modul frontend TernakPOS.
 * Menangani base path otomatis, penyisipan token CSRF, redirect 401,
 * pesan error jaringan, escaping HTML (anti-XSS), dan notifikasi toast.
 */
(function (global) {
  'use strict';

  var csrfToken = '';
  var SESSION_USER_KEY = 'ternakpos_ui_user';

  function getCachedUser() {
    try {
      var raw = global.sessionStorage.getItem(SESSION_USER_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.id || !parsed.peran || !parsed.nama_lengkap) {
        return null;
      }
      return {
        id: parsed.id,
        username: String(parsed.username || ''),
        nama_lengkap: String(parsed.nama_lengkap),
        peran: String(parsed.peran),
      };
    } catch (_e) {
      return null;
    }
  }

  function setCachedUser(user) {
    if (!user || !user.id || !user.peran || !user.nama_lengkap) return;
    try {
      global.sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify({
        id: user.id,
        username: String(user.username || ''),
        nama_lengkap: String(user.nama_lengkap),
        peran: String(user.peran),
      }));
    } catch (_e) {
      // Abaikan bila storage tidak tersedia
    }
  }

  function clearCachedUser() {
    try {
      global.sessionStorage.removeItem(SESSION_USER_KEY);
    } catch (_e) {
      // Abaikan bila storage tidak tersedia
    }
  }

  /**
   * Mendeteksi prefix folder proyek agar berjalan mulus di XAMPP, Laragon,
   * maupun virtual host (misalnya /TernakPOS/public/... atau /public/...).
   */
  function deteksiBasePath() {
    var pathname = global.location.pathname || '';
    var idx = pathname.indexOf('/public/');
    if (idx !== -1) {
      return pathname.slice(0, idx);
    }
    if (pathname.endsWith('/public')) {
      return pathname.slice(0, -7);
    }
    return '';
  }

  var BASE_PATH = deteksiBasePath();
  var API_BASE = BASE_PATH + '/api';
  var PUBLIC_BASE = BASE_PATH + '/public';

  /**
   * Meng-escape karakter khusus HTML untuk mencegah XSS saat merender data API ke DOM.
   */
  function escapeHtml(nilai) {
    if (nilai === null || nilai === undefined) {
      return '';
    }
    return String(nilai)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setCsrfToken(token) {
    if (typeof token === 'string' && token.length > 0) {
      csrfToken = token;
    }
  }

  function getCsrfToken() {
    return csrfToken;
  }

  function apakahHalamanLogin() {
    var path = (global.location.pathname || '').toLowerCase();
    return path.endsWith('/login.html');
  }

  function arahkanKeLogin(alasan) {
    clearCachedUser();
    if (apakahHalamanLogin()) {
      return;
    }
    var query = alasan ? '?alasan=' + encodeURIComponent(alasan) : '';
    global.location.replace(PUBLIC_BASE + '/login.html' + query);
  }

  /**
   * Menampilkan notifikasi toast aksesibel di sudut kanan bawah.
   */
  function showToast(pesan, tipe) {
    var jenis = tipe || 'info';
    var container = document.getElementById('tp-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'tp-toast-container';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    var toast = document.createElement('div');
    toast.className = 'toast toast-' + jenis;
    toast.setAttribute('role', jenis === 'error' ? 'alert' : 'status');
    toast.textContent = pesan;
    container.appendChild(toast);

    global.setTimeout(function () {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 3800);
  }

  /**
   * Permintaan HTTP terpusat ke backend PHP REST API.
   */
  async function request(endpoint, options) {
    var opts = options || {};
    var method = (opts.method || 'GET').toUpperCase();
    var headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
    var body = opts.body;

    if (body !== undefined && body !== null && !(body instanceof FormData) && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    // Sisipkan token CSRF pada setiap permintaan yang mengubah data
    if (['POST', 'PUT', 'PATCH', 'DELETE'].indexOf(method) !== -1 && csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }

    var url = endpoint.indexOf('http') === 0
      ? endpoint
      : API_BASE + (endpoint.charAt(0) === '/' ? endpoint : '/' + endpoint);

    var response;
    try {
      response = await global.fetch(url, {
        method: method,
        headers: headers,
        body: body,
        credentials: 'same-origin',
      });
    } catch (_networkErr) {
      var netError = new Error('Gagal terhubung ke server. Periksa koneksi atau pastikan server lokal aktif.');
      netError.code = 'NETWORK_ERROR';
      netError.httpStatus = 0;
      throw netError;
    }

    var payload = null;
    try {
      payload = await response.json();
    } catch (_parseErr) {
      var fallbackMsg = 'Respons server tidak valid (HTTP ' + response.status + ').';
      if (response.status === 405) {
        fallbackMsg = 'Server ini tidak mendukung eksekusi PHP (HTTP 405). Buka aplikasi lewat server PHP atau Apache XAMPP, bukan Live Server statis.';
      }
      payload = {
        status: 'error',
        message: fallbackMsg,
        data: null,
      };
    }

    if (payload && payload.data && typeof payload.data.csrf_token === 'string') {
      setCsrfToken(payload.data.csrf_token);
    }

    if (response.status === 401 && !opts.skipAuthRedirect) {
      arahkanKeLogin('sesi_habis');
    }

    if (!response.ok || !payload || payload.status !== 'success') {
      var err = new Error((payload && payload.message) || 'Permintaan gagal diproses.');
      err.httpStatus = response.status;
      err.data = payload ? payload.data : null;
      throw err;
    }

    return payload;
  }

  function me(opts) {
    return request('/auth.php?action=me', Object.assign({ method: 'GET' }, opts || {}))
      .then(function (payload) {
        if (payload && payload.data) {
          setCachedUser(payload.data);
        }
        return payload;
      })
      .catch(function (err) {
        if (err && err.httpStatus === 401) {
          clearCachedUser();
        }
        throw err;
      });
  }

  function login(username, password) {
    return request('/auth.php?action=login', {
      method: 'POST',
      body: { username: username, password: password },
      skipAuthRedirect: true,
    }).then(function (payload) {
      if (payload && payload.data) {
        setCachedUser(payload.data);
      }
      return payload;
    });
  }

  function logout() {
    clearCachedUser();
    return request('/auth.php?action=logout', {
      method: 'POST',
      skipAuthRedirect: true,
    });
  }

  var formatterRupiah = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

  var formatterAngka = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  function formatRupiah(nilai) {
    var num = Number(nilai);
    if (!Number.isFinite(num)) return 'Rp0';
    return formatterRupiah.format(num);
  }

  function formatAngka(nilai) {
    var num = Number(nilai);
    if (!Number.isFinite(num)) return '0';
    return formatterAngka.format(num);
  }

  function debounce(fn, delayMs) {
    var timerId = null;
    return function () {
      var ctx = this;
      var args = arguments;
      if (timerId) {
        global.clearTimeout(timerId);
      }
      timerId = global.setTimeout(function () {
        fn.apply(ctx, args);
      }, delayMs || 250);
    };
  }

  /**
   * Mengembalikan path foto contoh ras sapi sesuai kode_ras atau nama_ras.
   */
  function getFotoRas(kodeRas, namaRas) {
    var kode = String(kodeRas || '').trim().toUpperCase();
    var nama = String(namaRas || '').trim().toLowerCase();
    var file = 'limousin.jpg';

    if (kode === 'SIM' || nama.indexOf('simental') !== -1 || nama.indexOf('simmental') !== -1) {
      file = 'simental.jpg';
    } else if (kode === 'BRH' || nama.indexOf('brahman') !== -1) {
      file = 'brahman.jpg';
    } else if (kode === 'BAL' || nama.indexOf('bali') !== -1) {
      file = 'bali.jpg';
    } else if (kode === 'PO' || nama.indexOf('ongole') !== -1) {
      file = 'po.jpg';
    } else if (kode === 'LIM' || nama.indexOf('limousin') !== -1) {
      file = 'limousin.jpg';
    }

    return PUBLIC_BASE + '/assets/img/ras/' + file;
  }

  global.TernakAPI = {
    BASE_PATH: BASE_PATH,
    API_BASE: API_BASE,
    PUBLIC_BASE: PUBLIC_BASE,
    request: request,
    me: me,
    login: login,
    logout: logout,
    getCachedUser: getCachedUser,
    setCachedUser: setCachedUser,
    clearCachedUser: clearCachedUser,
    setCsrfToken: setCsrfToken,
    getCsrfToken: getCsrfToken,
    escapeHtml: escapeHtml,
    showToast: showToast,
    arahkanKeLogin: arahkanKeLogin,
    formatRupiah: formatRupiah,
    formatAngka: formatAngka,
    debounce: debounce,
    getFotoRas: getFotoRas,
  };
})(window);
