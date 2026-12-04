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
    document.getElementById('dash-warn-icon').innerHTML = Layout.ICONS.bell;
    var rasIconEl = document.getElementById('dash-ras-icon');
    if (rasIconEl) rasIconEl.innerHTML = Layout.ICONS.tag;
    var trxIconEl = document.getElementById('dash-trx-icon');
    if (trxIconEl) trxIconEl.innerHTML = Layout.ICONS.fileText;

    var kpiIcon1 = document.getElementById('dash-kpi-icon-1');
    var kpiIcon2 = document.getElementById('dash-kpi-icon-2');
    var kpiIcon3 = document.getElementById('dash-kpi-icon-3');
    var kpiIcon4 = document.getElementById('dash-kpi-icon-4');
    if (kpiIcon1) kpiIcon1.innerHTML = Layout.ICONS.clipboard;
    if (kpiIcon2) kpiIcon2.innerHTML = Layout.ICONS.cartIn;
    if (kpiIcon3) kpiIcon3.innerHTML = Layout.ICONS.tag;
    if (kpiIcon4) kpiIcon4.innerHTML = Layout.ICONS.wallet;

    var trxAllLink = document.getElementById('dash-trx-all-link');
    if (trxAllLink) {
      trxAllLink.setAttribute('href', user.peran === 'pemilik' ? 'laporan.html' : 'penjualan.html');
    }

    document.getElementById('dash-greeting').textContent = 'Selamat datang, ' + user.nama_lengkap + '!';
    document.getElementById('dash-sub').textContent =
      user.peran === 'pemilik'
        ? 'Ringkasan usaha dalam bahasa sederhana: kondisi sapi di kandang, booking yang belum lunas, dan catatan transaksi terbaru.'
        : 'Pilih Beli Langsung untuk pembayaran lunas atau Booking (DP) untuk mengunci sapi dengan uang muka.';

    var quickEl = document.getElementById('dash-quick-actions');
    if (user.peran === 'pemilik') {
      quickEl.innerHTML =
        '<a class="quick-action-link is-primary" href="laporan.html">' + Layout.ICONS.chart + '<span>Buka Laporan Keuangan &amp; Stok</span></a>' +
        '<a class="quick-action-link" href="stok.html">' + Layout.ICONS.clipboard + '<span>Cek Semua Sapi di Kandang</span></a>' +
        '<a class="quick-action-link" href="pengguna.html">' + Layout.ICONS.users + '<span>Atur Akun Kasir</span></a>' +
        '<a class="quick-action-link" href="pengaturan.html">' + Layout.ICONS.settings + '<span>Info Usaha &amp; Batas Stok</span></a>';
    } else {
      quickEl.innerHTML =
        '<a class="quick-action-link is-primary" href="penjualan.html?mode=langsung">' + Layout.ICONS.cartOut + '<span>+ Beli Langsung (Lunas)</span></a>' +
        '<a class="quick-action-link" href="penjualan.html?mode=booking">' + Layout.ICONS.calendar + '<span>+ Booking (DP)</span></a>' +
        '<a class="quick-action-link" href="pembelian.html">' + Layout.ICONS.cartIn + '<span>+ Beli Sapi Masuk</span></a>' +
        '<a class="quick-action-link" href="stok.html">' + Layout.ICONS.clipboard + '<span>Pilih dari Stok Sapi</span></a>' +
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
        document.getElementById('kpi-card4-label').textContent = 'Perkiraan Nilai Sapi di Kandang';
        document.getElementById('kpi-uang-masuk').textContent = API.formatRupiah(k.estimasi_pasar_kandang);
        document.getElementById('kpi-pengeluaran-note').textContent =
          'Modal beli: ' + API.formatRupiah(k.nilai_perolehan_kandang) + ' · Biaya operasional: ' + API.formatRupiah(k.pengeluaran_nilai);
      } else {
        document.getElementById('kpi-card4-label').textContent = 'Kas Masuk Periode';
        document.getElementById('kpi-uang-masuk').textContent = API.formatRupiah(k.uang_masuk);
        document.getElementById('kpi-pengeluaran-note').textContent =
          'Sisa tagihan booking: ' + API.formatRupiah(k.piutang_booking) + ' · Biaya: ' + API.formatRupiah(k.pengeluaran_nilai);
      }
    }

    function renderCatatanOtomatisRingkas(d) {
      var listEl = document.getElementById('dash-auto-summary-list');
      var timeEl = document.getElementById('dash-auto-summary-time');
      if (!listEl) return;

      var k = d.kpi || {};
      var pengingat = d.pengingat || {};
      var menipis = pengingat.stok_menipis || [];
      var karantina = pengingat.karantina || [];
      var baris = [];

      baris.push(
        'Saat ini ada <strong>' + esc(k.total_kandang || 0) + ' ekor</strong> sapi di kandang: <strong>' +
        esc(k.tersedia || 0) + ' ekor siap dijual/dibooking</strong>, ' +
        esc(k.booking || 0) + ' ekor sudah dibooking, dan ' +
        esc(k.karantina || 0) + ' ekor di kandang karantina.'
      );

      var jmlBookingAktif = Number(k.jml_booking_aktif || 0);
      var jmlSiapAmbil = Number(k.jml_siap_ambil || 0);
      if (jmlBookingAktif > 0 || jmlSiapAmbil > 0) {
        var bagianBooking = [];
        if (jmlBookingAktif > 0) {
          bagianBooking.push('<strong>' + esc(jmlBookingAktif) + ' transaksi booking</strong> masih menunggu pelunasan dengan total sisa tagihan <strong>' + esc(API.formatRupiah(k.piutang_booking || 0)) + '</strong>');
        }
        if (jmlSiapAmbil > 0) {
          bagianBooking.push('<strong>' + esc(jmlSiapAmbil) + ' transaksi sudah lunas</strong> dan menunggu diambil pembeli');
        }
        baris.push(bagianBooking.join('; ') + '.');
      } else {
        baris.push('Tidak ada tagihan booking yang tertunda maupun pesanan lunas yang belum diambil.');
      }

      if (menipis.length > 0 || karantina.length > 0) {
        var perhatian = [];
        if (menipis.length > 0) {
          perhatian.push('stok menipis pada ras ' + menipis.map(function (r) { return esc(r.nama_ras) + ' (' + esc(r.jml_tersedia) + ' ekor)'; }).join(', '));
        }
        if (karantina.length > 0) {
          perhatian.push(esc(karantina.length) + ' ekor perlu pemantauan kesehatan di karantina');
        }
        baris.push('Perhatian kandang: ' + perhatian.join('; ') + '.');
      } else {
        baris.push('Kondisi stok seluruh ras aman dan tidak ada sapi yang sedang sakit/karantina.');
      }

      if (timeEl && d.periode && d.periode.label) {
        timeEl.textContent = 'Periode: ' + d.periode.label;
      }
      listEl.innerHTML = baris.map(function (b) { return '<li>' + b + '</li>'; }).join('');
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

      var ctx = canvas.getContext('2d');
      function buatGradienArea(rgbStart, alphaTop) {
        var grad = ctx.createLinearGradient(0, 0, 0, 240);
        grad.addColorStop(0, 'rgba(' + rgbStart + ', ' + alphaTop + ')');
        grad.addColorStop(1, 'rgba(' + rgbStart + ', 0.02)');
        return grad;
      }

      var datasets;
      var isCurrency = state.chartMode === 'nilai';

      if (state.chartMode === 'pembelian') {
        datasets = [{
          label: 'Ternak Masuk (Ekor)',
          data: tren.map(function (t) { return t.pembelian_ekor; }),
          borderColor: c.sage,
          backgroundColor: buatGradienArea('71, 116, 88', 0.28),
          pointBackgroundColor: c.sage,
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5,
          tension: 0.36,
          fill: true,
        }];
      } else if (state.chartMode === 'nilai') {
        datasets = [
          {
            label: 'Nilai Penjualan',
            data: tren.map(function (t) { return t.penjualan_nilai; }),
            borderColor: c.forest,
            backgroundColor: buatGradienArea('36, 76, 58', 0.22),
            pointBackgroundColor: c.forest,
            pointBorderColor: '#ffffff',
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6,
            borderWidth: 2.5,
            tension: 0.36,
            fill: true,
          },
          {
            label: 'Pengeluaran Operasional',
            data: tren.map(function (t) { return t.pengeluaran_nilai; }),
            borderColor: c.amber,
            backgroundColor: buatGradienArea('213, 163, 72', 0.22),
            pointBackgroundColor: c.amber,
            pointBorderColor: '#ffffff',
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6,
            borderWidth: 2.25,
            tension: 0.36,
            fill: true,
          },
        ];
      } else {
        datasets = [{
          label: 'Ternak Terjual / Booking (Ekor)',
          data: tren.map(function (t) { return t.penjualan_ekor; }),
          borderColor: c.forest,
          backgroundColor: buatGradienArea('36, 76, 58', 0.26),
          pointBackgroundColor: c.forest,
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5,
          tension: 0.36,
          fill: true,
        }];
      }

      if (state.trendChart) {
        state.trendChart.destroy();
      }

      state.trendChart = new global.Chart(ctx, {
        type: 'line',
        data: { labels: labels, datasets: datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              display: isCurrency,
              position: 'bottom',
              labels: {
                color: c.charcoal,
                usePointStyle: true,
                boxWidth: 8,
                padding: 16,
              },
            },
            tooltip: {
              backgroundColor: 'rgba(255, 255, 255, 0.96)',
              titleColor: c.charcoal,
              bodyColor: c.charcoal,
              borderColor: 'rgba(36, 76, 58, 0.18)',
              borderWidth: 1,
              padding: 10,
              cornerRadius: 10,
              callbacks: {
                label: function (ctxItem) {
                  var v = ctxItem.parsed.y;
                  return ctxItem.dataset.label + ': ' + (isCurrency ? API.formatRupiah(v) : v + ' ekor');
                },
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: c.muted },
            },
            y: {
              beginAtZero: true,
              grid: { color: 'rgba(36, 76, 58, 0.08)' },
              ticks: {
                color: c.muted,
                precision: 0,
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
            borderColor: 'rgba(255, 255, 255, 0.88)',
            borderWidth: 2.5,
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
            '<td data-label="Tanggal" class="cell-nowrap tabular-nums">' + esc(t.tanggal) + '</td>' +
            '<td data-label="Jenis &amp; Nomor">' +
              '<div><span class="badge ' + jBadge + '">' + esc(jLabel) + '</span></div>' +
              '<div class="cell-code td-meta">' + esc(t.nomor) + '</div>' +
            '</td>' +
            '<td data-label="Keterangan">' +
              '<div>' + esc(t.keterangan) + '</div>' +
              (t.jumlah_ekor > 0 ? '<div class="td-meta">' + esc(t.jumlah_ekor) + ' ekor</div>' : '') +
              (t.catatan ? '<div class="trx-note-preview">' + esc(t.catatan) + '</div>' : '') +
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

      if (typeof Layout.setNotifications === 'function' && typeof Layout.konversiPengingatKeNotif === 'function') {
        Layout.setNotifications(Layout.konversiPengingatKeNotif(pengingat, user.peran));
      }

      (pengingat.booking_segera || []).forEach(function (b) {
        var telat = b.selisih_hari < 0;
        var badgeTxt = telat
          ? ('Lewat ' + Math.abs(b.selisih_hari) + ' hr')
          : (b.selisih_hari === 0 ? 'Hari Ini' : b.selisih_hari + ' hr lagi');
        var cls = telat ? 'is-danger' : 'is-warning';
        var bCls = telat ? 'badge-karantina' : 'badge-booking';
        cards.push(
          '<li class="reminder-item ' + cls + '">' +
            '<div class="reminder-item-lead">' +
              '<span class="reminder-icon-badge" aria-hidden="true">' + Layout.ICONS.calendar + '</span>' +
              '<div>' +
                '<div class="reminder-title">Booking ' + esc(b.no_faktur) + ' (' + esc(b.nama_pelanggan) + ')</div>' +
                '<div class="reminder-desc">' + esc(b.total_ekor) + ' ekor · Rencana ambil: ' + esc(b.tanggal_rencana_ambil) +
                  (b.sisa_pembayaran > 0 ? ' · Sisa: ' + esc(API.formatRupiah(b.sisa_pembayaran)) : ' · Sudah Lunas') +
                '</div>' +
              '</div>' +
            '</div>' +
            '<span class="badge ' + bCls + '">' + esc(badgeTxt) + '</span>' +
          '</li>'
        );
      });

      (pengingat.stok_menipis || []).forEach(function (r) {
        cards.push(
          '<li class="reminder-item is-warning">' +
            '<div class="reminder-item-lead">' +
              '<span class="reminder-icon-badge" aria-hidden="true">' + Layout.ICONS.warning + '</span>' +
              '<div>' +
                '<div class="reminder-title">Stok Menipis: ' + esc(r.nama_ras) + '</div>' +
                '<div class="reminder-desc">Tersedia ' + esc(r.jml_tersedia) + ' ekor (ambang minimal ras: ' + esc(r.ambang_stok_minimal) + ' ekor).</div>' +
              '</div>' +
            '</div>' +
            '<span class="badge badge-booking">Menipis</span>' +
          '</li>'
        );
      });

      (pengingat.karantina || []).forEach(function (k) {
        cards.push(
          '<li class="reminder-item is-danger">' +
            '<div class="reminder-item-lead">' +
              '<span class="reminder-icon-badge" aria-hidden="true">' + Layout.ICONS.medical + '</span>' +
              '<div>' +
                '<div class="reminder-title">Karantina: ' + esc(k.ear_tag) + ' (' + esc(k.nama_ras) + ')</div>' +
                '<div class="reminder-desc">Lokasi: ' + esc(k.nama_kandang) + ' · Perlu pemantauan kesehatan sebelum dijual.</div>' +
              '</div>' +
            '</div>' +
            '<span class="badge badge-karantina">Karantina</span>' +
          '</li>'
        );
      });

      if (!cards.length) {
        cards.push(
          '<li class="reminder-item">' +
            '<div class="reminder-item-lead">' +
              '<span class="reminder-icon-badge" aria-hidden="true">' + Layout.ICONS.checkCircle + '</span>' +
              '<div>' +
                '<div class="reminder-title">Operasional Terkendali</div>' +
                '<div class="reminder-desc">Seluruh stok ras di atas ambang minimal, tidak ada ternak karantina, dan belum ada booking jatuh tempo.</div>' +
              '</div>' +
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
      wrap.className = 'cattle-gallery-grid';
      if (!items || !items.length) {
        wrap.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1; padding: var(--space-6);"><p class="td-meta">Belum ada sapi berstatus Tersedia di kandang saat ini.</p></div>';
        return;
      }

      var tampilkan = items.slice(0, 4);
      wrap.innerHTML = tampilkan.map(function (it) {
        var foto = API.getFotoRas(it.kode_ras, it.nama_ras);
        var jk = it.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
        return (
          '<a class="cattle-card" href="stok.html?detail=' + encodeURIComponent(it.id) + '">' +
            '<div class="cattle-card-media">' +
              '<img class="cattle-card-img" src="' + esc(foto) + '" alt="' + esc(it.nama_ras + ' ' + it.ear_tag) + '" width="320" height="240">' +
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
      }).join('');
    }

    async function muatDashboard() {
      var tbody = document.getElementById('dash-trx-tbody');
      Layout.renderTableState(tbody, 5, 'loading', 'Memuat aktivitas terbaru...');

      try {
        var res = await API.request('/dashboard.php?periode=' + encodeURIComponent(selectPeriode.value));
        state.data = res.data;
        renderKPI(res.data);
        renderCatatanOtomatisRingkas(res.data);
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
