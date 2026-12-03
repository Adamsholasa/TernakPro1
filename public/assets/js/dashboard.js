/**
 * Halaman Dashboard Bento Grid (/public/dashboard.html).
 * Akses: Pemilik & Admin/Kasir (menampilkan KPI, grafik tren, distribusi ras + ambang minimal,
 * transaksi terbaru, serta pengingat booking dan stok menipis).
 */
(function (global) {
  'use strict';

  var JENIS_LABEL = {
    penjualan: 'Penjualan',
    pembelian: 'Pembelian',
    pengeluaran: 'Pengeluaran',
  };

  var JENIS_BADGE = {
    penjualan: 'badge-tersedia',
    pembelian: 'badge-terjual',
    pengeluaran: 'badge-booking',
  };

  var STATUS_TRX_LABEL = {
    selesai: 'Selesai',
    aktif: 'Tercatat',
    booking: 'Booking',
    lunas_menunggu_ambil: 'Siap Ambil',
    dibatalkan: 'Dibatalkan',
  };

  var state = {
    data: null,
    chartMode: 'penjualan',
    trendChart: null,
    rasChart: null,
  };

  function ambilWarnaToken() {
    var cs = global.getComputedStyle(document.documentElement);
    function val(v, fallback) {
      var s = cs.getPropertyValue(v).trim();
      return s || fallback;
    }
    return {
      forest: val('--forest-900', '#244c3a'),
      sage: val('--sage-600', '#477458'),
      amber: val('--amber-500', '#d5a348'),
      blue: val('--blue-800', '#1e40af'),
      stone: val('--stone-border', '#dfdbd0'),
      charcoal: val('--charcoal-900', '#252b28'),
      muted: val('--charcoal-600', '#525b56'),
      sageSoft: val('--sage-100', '#e9f0ec'),
      amberSoft: val('--amber-100', '#fbf4e4'),
    };
  }

  document.addEventListener('DOMContentLoaded', async function () {
    var API = global.TernakAPI;
    var Layout = global.TernakLayout;
    var esc = API.escapeHtml;

    var user = await Layout.init({
      activeMenu: 'dashboard',
      pageTitle: 'Dashboard',
    });
    if (!user) return;

    document.getElementById('dash-cal-icon').innerHTML = Layout.ICONS.calendar;
    document.getElementById('dash-chart-icon').innerHTML = Layout.ICONS.chart;
    document.getElementById('dash-warn-icon').innerHTML = Layout.ICONS.warning;

    document.getElementById('dash-greeting').textContent = 'Selamat datang, ' + user.nama_lengkap + '!';
    document.getElementById('dash-sub').textContent =
      user.peran === 'pemilik'
        ? 'Pantau stok ternak siap jual, ringkasan penjualan, dan laporan keuangan.'
        : 'Pilih alur kerja cepat di bawah untuk mencatat stok masuk, penjualan, atau biaya harian.';

    var quickEl = document.getElementById('dash-quick-actions');
    if (user.peran === 'pemilik') {
      quickEl.innerHTML =
        '<a class="quick-action-link is-primary" href="laporan.html">' + Layout.ICONS.chart + '<span>Buka Laporan &amp; Export</span></a>' +
        '<a class="quick-action-link" href="stok.html">' + Layout.ICONS.clipboard + '<span>Lihat Katalog Ternak</span></a>' +
        '<a class="quick-action-link" href="pengguna.html">' + Layout.ICONS.users + '<span>Kelola Pengguna</span></a>' +
        '<a class="quick-action-link" href="pengaturan.html">' + Layout.ICONS.settings + '<span>Pengaturan Usaha</span></a>';
    } else {
      quickEl.innerHTML =
        '<a class="quick-action-link is-primary" href="penjualan.html">' + Layout.ICONS.cartOut + '<span>+ Jual / Booking Sapi</span></a>' +
        '<a class="quick-action-link" href="pembelian.html">' + Layout.ICONS.cartIn + '<span>+ Beli Ternak Masuk</span></a>' +
        '<a class="quick-action-link" href="stok.html">' + Layout.ICONS.clipboard + '<span>Lihat Katalog Sapi</span></a>' +
        '<a class="quick-action-link" href="pengeluaran.html">' + Layout.ICONS.wallet + '<span>+ Catat Biaya</span></a>';
    }

    var selectPeriode = document.getElementById('dash-periode');
    var pillBtns = document.querySelectorAll('[data-chart-mode]');

    function renderKPI(d) {
      var k = d.kpi;
      document.getElementById('kpi-total-kandang').textContent = k.total_kandang + ' Ekor';
      document.getElementById('kpi-stok-detail').textContent =
        k.tersedia + ' Tersedia · ' + k.booking + ' Booking · ' + k.karantina + ' Karantina';

      document.getElementById('kpi-pembelian-ekor').textContent = k.pembelian_ekor + ' Ekor';
      document.getElementById('kpi-pembelian-nilai').textContent = 'Perolehan: ' + API.formatRupiah(k.pembelian_nilai);

      document.getElementById('kpi-penjualan-ekor').textContent = k.penjualan_ekor + ' Ekor';
      document.getElementById('kpi-penjualan-nilai').textContent = 'Omzet selesai: ' + API.formatRupiah(k.penjualan_omzet_selesai);

      if (d.peran === 'pemilik') {
        document.getElementById('kpi-card4-label').textContent = 'Estimasi Nilai Aset';
        document.getElementById('kpi-uang-masuk').textContent = API.formatRupiah(k.estimasi_pasar_kandang);
        document.getElementById('kpi-pengeluaran-note').textContent =
          'Perolehan: ' + API.formatRupiah(k.nilai_perolehan_kandang) + ' · Biaya: ' + API.formatRupiah(k.pengeluaran_nilai);
      } else {
        document.getElementById('kpi-card4-label').textContent = 'Kas Masuk Periode';
        document.getElementById('kpi-uang-masuk').textContent = API.formatRupiah(k.uang_masuk);
        document.getElementById('kpi-pengeluaran-note').textContent =
          'Piutang booking: ' + API.formatRupiah(k.piutang_booking) + ' · Biaya: ' + API.formatRupiah(k.pengeluaran_nilai);
      }
    }

    function renderTrendChart() {
      if (!state.data) return;
      var tren = state.data.tren_6_bulan || [];
      var labels = tren.map(function (t) { return t.label; });
      var c = ambilWarnaToken();

      var canvas = document.getElementById('dash-trend-canvas');
      var fallback = document.getElementById('dash-chart-fallback');

      if (typeof global.Chart !== 'function') {
        canvas.hidden = true;
        fallback.hidden = false;
        fallback.innerHTML = tren.map(function (t) {
          return '<div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid var(--color-divider); font-size:var(--text-xs);">' +
            '<span>' + esc(t.label) + '</span>' +
            '<span class="tabular-nums">' + esc(t.penjualan_ekor) + ' keluar / ' + esc(t.pembelian_ekor) + ' masuk · ' + esc(API.formatRupiah(t.penjualan_nilai)) + '</span>' +
          '</div>';
        }).join('');
        return;
      }

      canvas.hidden = false;
      fallback.hidden = true;

      var datasets;
      var isCurrency = state.chartMode === 'nilai';

      if (state.chartMode === 'pembelian') {
        datasets = [{
          label: 'Ternak Masuk (Ekor)',
          data: tren.map(function (t) { return t.pembelian_ekor; }),
          borderColor: c.sage,
          backgroundColor: c.sageSoft,
          borderWidth: 2.5,
          tension: 0.35,
          fill: true,
        }];
      } else if (state.chartMode === 'nilai') {
        datasets = [
          {
            label: 'Nilai Penjualan',
            data: tren.map(function (t) { return t.penjualan_nilai; }),
            borderColor: c.forest,
            backgroundColor: c.sageSoft,
            borderWidth: 2.5,
            tension: 0.35,
            fill: false,
          },
          {
            label: 'Pengeluaran Operasional',
            data: tren.map(function (t) { return t.pengeluaran_nilai; }),
            borderColor: c.amber,
            backgroundColor: c.amberSoft,
            borderWidth: 2,
            tension: 0.35,
            fill: false,
          },
        ];
      } else {
        datasets = [{
          label: 'Ternak Terjual / Booking (Ekor)',
          data: tren.map(function (t) { return t.penjualan_ekor; }),
          borderColor: c.forest,
          backgroundColor: c.sageSoft,
          borderWidth: 2.5,
          tension: 0.35,
          fill: true,
        }];
      }

      if (state.trendChart) {
        state.trendChart.destroy();
      }

      state.trendChart = new global.Chart(canvas.getContext('2d'), {
        type: 'line',
        data: { labels: labels, datasets: datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: isCurrency, position: 'bottom' },
            tooltip: {
              callbacks: {
                label: function (ctxItem) {
                  var v = ctxItem.parsed.y;
                  return ctxItem.dataset.label + ': ' + (isCurrency ? API.formatRupiah(v) : v + ' ekor');
                },
              },
            },
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                precision: isCurrency ? 0 : 0,
                callback: function (v) {
                  if (!isCurrency) return v;
                  return v >= 1000000 ? 'Rp' + Math.round(v / 1000000) + 'jt' : API.formatRupiah(v);
                },
              },
            },
          },
        },
      });
    }

    function renderRasSection(d) {
      var list = d.stok_per_ras || [];
      var c = ambilWarnaToken();
      var palette = [c.forest, c.sage, c.amber, c.blue, c.muted];

      document.getElementById('dash-donut-total').textContent = String(d.kpi.total_kandang);

      var listEl = document.getElementById('dash-ras-list');
      if (!list.length) {
        listEl.innerHTML = '<li class="td-meta">Belum ada data ras aktif.</li>';
      } else {
        listEl.innerHTML = list.map(function (r, idx) {
          var color = palette[idx % palette.length];
          var warnBadge = r.is_menipis
            ? ' <span class="badge badge-booking" title="Stok tersedia di bawah ambang minimal (' + esc(r.ambang_stok_minimal) + ' ekor)">Menipis</span>'
            : '';
          return (
            '<li class="ras-breakdown-item">' +
              '<span class="ras-breakdown-left">' +
                '<span class="ras-dot" style="background-color:' + color + ';"></span>' +
                '<span>' + esc(r.nama_ras) + warnBadge + '</span>' +
              '</span>' +
              '<span class="ras-breakdown-right">' + esc(r.jml_total_kandang) + ' ekor (' + esc(r.persen) + '%)</span>' +
            '</li>'
          );
        }).join('');
      }

      var canvas = document.getElementById('dash-ras-canvas');
      if (typeof global.Chart !== 'function') {
        canvas.hidden = true;
        return;
      }

      canvas.hidden = false;
      if (state.rasChart) {
        state.rasChart.destroy();
      }

      state.rasChart = new global.Chart(canvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: list.map(function (r) { return r.nama_ras; }),
          datasets: [{
            data: list.map(function (r) { return r.jml_total_kandang; }),
            backgroundColor: list.map(function (_r, idx) { return palette[idx % palette.length]; }),
            borderWidth: 2,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '66%',
          plugins: {
            legend: { display: false },
          },
        },
      });
    }

    function renderTransaksiTerbaru(items) {
      var tbody = document.getElementById('dash-trx-tbody');
      if (!items || !items.length) {
        Layout.renderTableState(tbody, 5, 'empty', 'Belum ada catatan transaksi.');
        return;
      }

      tbody.innerHTML = items.map(function (t) {
        var jBadge = JENIS_BADGE[t.jenis] || 'badge-netral';
        var jLabel = JENIS_LABEL[t.jenis] || t.jenis;
        var sLabel = STATUS_TRX_LABEL[t.status_kode] || t.status_kode;
        var sBadge = t.status_kode === 'dibatalkan' ? 'badge-karantina' : (t.status_kode === 'booking' ? 'badge-booking' : 'badge-aktif');

        return (
          '<tr>' +
            '<td data-label="Tanggal">' + esc(t.tanggal) + '</td>' +
            '<td data-label="Jenis &amp; Nomor">' +
              '<div><span class="badge ' + jBadge + '">' + esc(jLabel) + '</span></div>' +
              '<div class="cell-code td-meta">' + esc(t.nomor) + '</div>' +
            '</td>' +
            '<td data-label="Keterangan">' +
              '<div>' + esc(t.keterangan) + '</div>' +
              (t.jumlah_ekor > 0 ? '<div class="td-meta">' + esc(t.jumlah_ekor) + ' ekor</div>' : '') +
            '</td>' +
            '<td data-label="Nilai" class="tabular-nums"><strong>' + esc(API.formatRupiah(t.nilai)) + '</strong></td>' +
            '<td data-label="Status"><span class="badge ' + sBadge + '">' + esc(sLabel) + '</span></td>' +
          '</tr>'
        );
      }).join('');
    }

    function renderPengingat(pengingat) {
      var ul = document.getElementById('dash-reminder-list');
      var cards = [];

      (pengingat.stok_menipis || []).forEach(function (r) {
        cards.push(
          '<li class="reminder-item is-warning">' +
            '<div>' +
              '<div class="reminder-title">Stok Menipis: ' + esc(r.nama_ras) + '</div>' +
              '<div class="reminder-desc">Tersedia ' + esc(r.jml_tersedia) + ' ekor (ambang minimal ras: ' + esc(r.ambang_stok_minimal) + ' ekor).</div>' +
            '</div>' +
            '<span class="badge badge-booking">Menipis</span>' +
          '</li>'
        );
      });

      (pengingat.booking_segera || []).forEach(function (b) {
        var telat = b.selisih_hari < 0;
        var badgeTxt = telat
          ? ('Lewat ' + Math.abs(b.selisih_hari) + ' hr')
          : (b.selisih_hari === 0 ? 'Hari Ini' : b.selisih_hari + ' hr lagi');
        var cls = telat ? 'is-danger' : 'is-warning';
        var bCls = telat ? 'badge-karantina' : 'badge-booking';
        cards.push(
          '<li class="reminder-item ' + cls + '">' +
            '<div>' +
              '<div class="reminder-title">Booking ' + esc(b.no_faktur) + ' (' + esc(b.nama_pelanggan) + ')</div>' +
              '<div class="reminder-desc">' + esc(b.total_ekor) + ' ekor · Rencana ambil: ' + esc(b.tanggal_rencana_ambil) +
                (b.sisa_pembayaran > 0 ? ' · Sisa: ' + esc(API.formatRupiah(b.sisa_pembayaran)) : ' · Sudah Lunas') +
              '</div>' +
            '</div>' +
            '<span class="badge ' + bCls + '">' + esc(badgeTxt) + '</span>' +
          '</li>'
        );
      });

      (pengingat.karantina || []).forEach(function (k) {
        cards.push(
          '<li class="reminder-item is-danger">' +
            '<div>' +
              '<div class="reminder-title">Karantina: ' + esc(k.ear_tag) + ' (' + esc(k.nama_ras) + ')</div>' +
              '<div class="reminder-desc">Lokasi: ' + esc(k.nama_kandang) + ' · Perlu pemantauan kesehatan sebelum dijual.</div>' +
            '</div>' +
            '<span class="badge badge-karantina">Karantina</span>' +
          '</li>'
        );
      });

      if (!cards.length) {
        cards.push(
          '<li class="reminder-item">' +
            '<div>' +
              '<div class="reminder-title">Operasional Terkendali</div>' +
              '<div class="reminder-desc">Seluruh stok ras di atas ambang minimal, tidak ada ternak karantina, dan belum ada booking jatuh tempo.</div>' +
            '</div>' +
            '<span class="badge badge-aktif">Aman</span>' +
          '</li>'
        );
      }

      ul.innerHTML = cards.join('');
    }

    function renderGaleriUnggulan(items) {
      var wrap = document.getElementById('dash-cattle-gallery');
      if (!wrap) return;
      if (!items || !items.length) {
        wrap.classList.remove('is-animated');
        wrap.innerHTML = '<div class="empty-state" style="padding: var(--space-6);"><p class="td-meta">Belum ada sapi berstatus Tersedia di kandang saat ini.</p></div>';
        return;
      }

      function buatKartuHtml(it, isClone) {
        var foto = API.getFotoRas(it.kode_ras, it.nama_ras);
        var jk = it.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
        var tabAttr = isClone ? ' tabindex="-1"' : '';
        return (
          '<a class="cattle-card cattle-marquee-card" href="stok.html?detail=' + encodeURIComponent(it.id) + '"' + tabAttr + '>' +
            '<div class="cattle-card-media">' +
              '<img class="cattle-card-img" src="' + esc(foto) + '" alt="' + esc(it.nama_ras + ' ' + it.ear_tag) + '">' +
              '<div class="cattle-card-badges">' +
                '<span class="badge badge-tersedia">Siap Jual</span>' +
                '<span class="cattle-ear-chip">' + esc(it.ear_tag) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="cattle-card-body">' +
              '<h4 class="cattle-card-title">' + esc(it.nama_ras) + '</h4>' +
              '<div class="cattle-card-meta">' + esc(jk) + ' · ' + esc(it.umur_bulan) + ' bln · ' + esc(it.nama_kandang) + '</div>' +
              (Number(it.untuk_kurban) === 1 ? '<div class="cattle-card-tags"><span class="badge badge-kurban">Tersedia untuk Kurban</span></div>' : '') +
              '<div class="cattle-card-metrics">' +
                '<span class="cattle-metric-bobot">' + esc(API.formatAngka(it.bobot_terkini_kg)) + ' kg</span>' +
                '<span class="cattle-metric-harga">' + esc(API.formatRupiah(it.estimasi_nilai_pasar)) + '</span>' +
              '</div>' +
            '</div>' +
          '</a>'
        );
      }

      if (items.length === 1) {
        wrap.classList.remove('is-animated');
        wrap.innerHTML =
          '<div class="cattle-marquee-static">' +
            buatKartuHtml(items[0], false) +
          '</div>';
        return;
      }

      // Pastikan satu set grup cukup lebar untuk layar desktop agar loop mulus tanpa celah kosong
      var baseItems = items.slice();
      while (baseItems.length < 5) {
        baseItems = baseItems.concat(items);
      }

      var durasiDetik = Math.max(20, Math.round(baseItems.length * 5.5));
      var groupUtama = baseItems.map(function (it, idx) {
        return buatKartuHtml(it, idx >= items.length);
      }).join('');
      var groupDuplikat = baseItems.map(function (it) {
        return buatKartuHtml(it, true);
      }).join('');

      wrap.classList.add('is-animated');
      wrap.innerHTML =
        '<div class="cattle-marquee-track" style="--marquee-duration: ' + durasiDetik + 's;">' +
          '<div class="cattle-marquee-group">' + groupUtama + '</div>' +
          '<div class="cattle-marquee-group" aria-hidden="true">' + groupDuplikat + '</div>' +
        '</div>';
    }

    async function muatDashboard() {
      var tbody = document.getElementById('dash-trx-tbody');
      Layout.renderTableState(tbody, 5, 'loading', 'Memuat aktivitas terbaru...');

      try {
        var res = await API.request('/dashboard.php?periode=' + encodeURIComponent(selectPeriode.value));
        state.data = res.data;
        renderKPI(res.data);
        renderGaleriUnggulan(res.data.ternak_unggulan || []);
        renderTrendChart();
        renderRasSection(res.data);
        renderTransaksiTerbaru(res.data.transaksi_terbaru);
        renderPengingat(res.data.pengingat || {});
      } catch (err) {
        Layout.renderTableState(tbody, 5, 'error', err.message || 'Gagal memuat data dashboard.');
      }
    }

    selectPeriode.addEventListener('change', muatDashboard);

    pillBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.chartMode = btn.getAttribute('data-chart-mode');
        pillBtns.forEach(function (b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        renderTrendChart();
      });
    });

    muatDashboard();
  });
}(window));
