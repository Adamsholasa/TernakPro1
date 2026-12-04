/**
 * Modul Stok Ternak per Ekor (/public/stok.html).
 * - Pemilik: mode pantau (read-only) daftar ternak, riwayat bobot, dan kartu mutasi.
 * - Admin/Kasir: pantau + stok awal, update bobot berkala (append-only),
 *   pindah kandang, dan ubah status kesehatan (tersedia <-> sakit_karantina).
 */
(function (global) {
  'use strict';

  var LABEL_STATUS = {
    tersedia: 'Tersedia',
    booking: 'Booking',
    terjual: 'Terjual',
    sakit_karantina: 'Sakit / Karantina',
  };

  var CLASS_STATUS = {
    tersedia: 'badge-tersedia',
    booking: 'badge-booking',
    terjual: 'badge-terjual',
    sakit_karantina: 'badge-karantina',
  };

  var LABEL_MUTASI = {
    masuk: 'Masuk',
    pindah_kandang: 'Pindah Kandang',
    ubah_status: 'Ubah Status',
    keluar: 'Keluar',
  };

  function tanggalHariIniLokal() {
    var d = new Date();
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  }

  document.addEventListener('DOMContentLoaded', async function () {
    var user = await global.TernakLayout.init({
      activeMenu: 'stok',
      pageTitle: function (u) {
        return u.peran === 'pemilik' ? 'Monitoring Stok Ternak' : 'Katalog & Stok Ternak';
      },
      allowedRoles: ['admin_kasir', 'pemilik'],
    });
    if (!user) return;

    var API = global.TernakAPI;
    var UI = global.TernakLayout;
    var esc = API.escapeHtml;
    var bolehKelola = user.peran === 'admin_kasir';

    var kpiTotal = document.getElementById('kpi-total-kandang');
    var kpiRincian = document.getElementById('kpi-rincian-status');
    var kpiTersedia = document.getElementById('kpi-tersedia');
    var kpiTersediaNote = document.getElementById('kpi-tersedia-note');
    var kpiPerolehan = document.getElementById('kpi-nilai-perolehan');
    var kpiPasar = document.getElementById('kpi-nilai-pasar');

    var filterQ = document.getElementById('filter-q');
    var filterRas = document.getElementById('filter-ras');
    var filterKandang = document.getElementById('filter-kandang');
    var filterStatus = document.getElementById('filter-status');
    var filterKurban = document.getElementById('filter-kurban');
    var btnTambahStokAwal = document.getElementById('btn-tambah-stok-awal');

    var tbody = document.getElementById('stok-tbody');
    var galleryEl = document.getElementById('stok-gallery');
    var tableWrap = document.getElementById('stok-table-wrap');
    var btnViewCards = document.getElementById('btn-view-cards');
    var btnViewTable = document.getElementById('btn-view-table');
    var summaryInfo = document.getElementById('stok-summary-info');
    var detailActionBar = document.getElementById('detail-action-bar');
    var viewMode = 'cards';

    document.getElementById('icon-search-slot').innerHTML = UI.ICONS.search;
    document.getElementById('icon-plus-slot').innerHTML = UI.ICONS.plus;
    var sk1 = document.getElementById('stok-kpi-icon-1');
    var sk2 = document.getElementById('stok-kpi-icon-2');
    var sk3 = document.getElementById('stok-kpi-icon-3');
    var sk4 = document.getElementById('stok-kpi-icon-4');
    if (sk1) sk1.innerHTML = UI.ICONS.clipboard;
    if (sk2) sk2.innerHTML = UI.ICONS.checkCircle;
    if (sk3) sk3.innerHTML = UI.ICONS.tag;
    if (sk4) sk4.innerHTML = UI.ICONS.wallet;

    if (bolehKelola) {
      btnTambahStokAwal.hidden = false;
    }

    // Referensi modal
    var detailDialog = document.getElementById('detail-dialog');
    var stokAwalDialog = document.getElementById('stok-awal-dialog');
    var bobotDialog = document.getElementById('bobot-dialog');
    var pindahDialog = document.getElementById('pindah-dialog');
    var statusDialog = document.getElementById('status-dialog');

    [detailDialog, stokAwalDialog, bobotDialog, pindahDialog, statusDialog].forEach(function (dlg) {
      var closeBtn = dlg.querySelector('.tp-dialog-close');
      if (closeBtn) closeBtn.innerHTML = UI.ICONS.x;
      UI.bindDialog(dlg);
    });

    // Tab di modal detail
    var tabMutasi = document.getElementById('tab-mutasi');
    var tabBobot = document.getElementById('tab-bobot');
    var panelMutasi = document.getElementById('panel-mutasi');
    var panelBobot = document.getElementById('panel-bobot');

    function pilihTab(namaTab) {
      var isMutasi = namaTab === 'mutasi';
      tabMutasi.setAttribute('aria-selected', isMutasi ? 'true' : 'false');
      tabBobot.setAttribute('aria-selected', isMutasi ? 'false' : 'true');
      panelMutasi.hidden = !isMutasi;
      panelBobot.hidden = isMutasi;
    }

    tabMutasi.addEventListener('click', function () { pilihTab('mutasi'); });
    tabBobot.addEventListener('click', function () { pilihTab('bobot'); });

    var daftarLembu = [];
    var masterRas = [];
    var masterKandang = [];
    var masterPemasok = [];

    function badgeStatusHtml(status) {
      var cls = CLASS_STATUS[status] || 'badge-netral';
      var lbl = LABEL_STATUS[status] || status;
      return '<span class="badge ' + cls + '">' + esc(lbl) + '</span>';
    }

    function badgeKurbanHtml(item) {
      if (Number(item.untuk_kurban) !== 1) return '';
      var lbl = item.status === 'tersedia' ? 'Tersedia untuk Kurban' : 'Untuk Kurban';
      return '<span class="badge badge-kurban">' + esc(lbl) + '</span>';
    }

    function setErrorAlert(boxEl, textEl, pesan) {
      if (!pesan) {
        boxEl.hidden = true;
        textEl.textContent = '';
      } else {
        textEl.textContent = pesan;
        boxEl.hidden = false;
      }
    }

    async function muatMasterReferensi() {
      try {
        var hasil = await Promise.all([
          API.request('/ras.php'),
          API.request('/kandang.php'),
          API.request('/pemasok.php'),
        ]);
        masterRas = hasil[0].data.items || [];
        masterKandang = hasil[1].data.items || [];
        masterPemasok = hasil[2].data.items || [];

        // Isi dropdown filter
        filterRas.innerHTML = '<option value="">Semua Ras</option>' + masterRas.map(function (r) {
          return '<option value="' + r.id + '">' + esc(r.nama_ras) + '</option>';
        }).join('');

        filterKandang.innerHTML = '<option value="">Semua Kandang</option>' + masterKandang.map(function (k) {
          return '<option value="' + k.id + '">' + esc(k.nama_kandang) + '</option>';
        }).join('');

        // Isi dropdown form Stok Awal (hanya master aktif)
        var rasAktif = masterRas.filter(function (r) { return r.status_aktif === 1; });
        var kandangAktif = masterKandang.filter(function (k) { return k.status_aktif === 1; });
        var pemasokAktif = masterPemasok.filter(function (p) { return p.status_aktif === 1; });

        document.getElementById('sa-ras').innerHTML = rasAktif.map(function (r) {
          return '<option value="' + r.id + '">' + esc(r.nama_ras) + ' (' + esc(r.kode_ras) + ')</option>';
        }).join('');

        document.getElementById('sa-kandang').innerHTML = kandangAktif.map(function (k) {
          return '<option value="' + k.id + '">' + esc(k.nama_kandang) + ' (sisa ' + esc(k.sisa_kapasitas) + ' slot)</option>';
        }).join('');

        document.getElementById('sa-pemasok').innerHTML = pemasokAktif.map(function (p) {
          return '<option value="' + p.id + '">' + esc(p.nama_pemasok) + '</option>';
        }).join('');
      } catch (err) {
        API.showToast(err.message || 'Gagal memuat referensi master.', 'error');
      }
    }

    function renderRingkasan(r) {
      if (!r) return;
      kpiTotal.textContent = API.formatAngka(r.total_di_kandang) + ' Ekor';
      kpiRincian.textContent =
        r.tersedia + ' Tersedia, ' +
        r.booking + ' Booking, ' +
        r.sakit_karantina + ' Karantina';
      kpiTersedia.textContent = API.formatAngka(r.tersedia) + ' Ekor';
      if (kpiTersediaNote) {
        var jmlKurban = Number(r.kurban_tersedia || 0);
        kpiTersediaNote.textContent = jmlKurban > 0
          ? jmlKurban + ' ekor tersedia untuk kurban'
          : 'Siap dijual atau dibooking';
      }
      kpiPerolehan.textContent = API.formatRupiah(r.nilai_perolehan_kandang);
      kpiPasar.textContent = API.formatRupiah(r.estimasi_pasar_kandang);
    }

    function renderCards() {
      if (daftarLembu.length === 0) {
        galleryEl.innerHTML =
          '<div class="empty-state" style="grid-column: 1 / -1;">' +
            '<p>Belum ada data ternak lembu yang sesuai dengan filter.</p>' +
          '</div>';
        return;
      }

      galleryEl.innerHTML = daftarLembu.map(function (item) {
        var kelaminLabel = item.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
        var foto = API.getFotoRas(item.kode_ras, item.nama_ras);
        var btnTimbang = bolehKelola && item.status !== 'terjual'
          ? '<button type="button" class="btn btn-secondary btn-sm" data-action="bobot" data-id="' + item.id + '">' + UI.ICONS.scales + '<span>Timbang</span></button>'
          : '';
        var btnJualCepat = bolehKelola && item.status === 'tersedia'
          ? '<a class="btn btn-primary btn-sm" href="penjualan.html?mode=langsung&lembu_id=' + esc(item.id) + '">Beli Langsung</a>' +
            '<a class="btn btn-tonal btn-sm" href="penjualan.html?mode=booking&lembu_id=' + esc(item.id) + '">Booking DP</a>'
          : '';

        return (
          '<article class="cattle-card">' +
            '<button type="button" class="cattle-card-media cattle-card-media-btn" data-action="detail" data-id="' + item.id + '" aria-label="Lihat detail ' + esc(item.nama_ras + ' ' + item.ear_tag) + '">' +
              '<img class="cattle-card-img" src="' + esc(foto) + '" alt="' + esc(item.nama_ras + ' ' + item.ear_tag) + '" loading="lazy">' +
              '<div class="cattle-card-badges">' +
                badgeStatusHtml(item.status) +
                '<span class="cattle-ear-chip">' + esc(item.ear_tag) + '</span>' +
              '</div>' +
              '<span class="cattle-card-media-hint" aria-hidden="true">' + UI.ICONS.eye + '<span>Lihat Detail</span></span>' +
            '</button>' +
            '<div class="cattle-card-body">' +
              '<h3 class="cattle-card-title">' + esc(item.nama_ras) + '</h3>' +
              '<div class="cattle-card-meta">' + esc(kelaminLabel) + ' &middot; ' + esc(item.umur_bulan) + ' bln &middot; ' + esc(item.nama_kandang) + '</div>' +
              (Number(item.untuk_kurban) === 1 ? '<div class="cattle-card-tags">' + badgeKurbanHtml(item) + '</div>' : '') +
              '<div class="cattle-card-metrics">' +
                '<span class="cattle-metric-bobot">' + esc(API.formatAngka(item.bobot_terkini_kg)) + ' kg</span>' +
                '<span class="cattle-metric-harga">' + esc(API.formatRupiah(item.estimasi_nilai_pasar)) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="cattle-card-footer">' +
              btnJualCepat +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="detail" data-id="' + item.id + '">' + UI.ICONS.eye + '<span>' + (bolehKelola ? 'Detail' : 'Lihat Detail') + '</span></button>' +
              btnTimbang +
            '</div>' +
          '</article>'
        );
      }).join('');
    }

    function renderRows() {
      renderCards();
      if (daftarLembu.length === 0) {
        UI.renderTableState(tbody, 7, 'empty', 'Belum ada data ternak lembu yang sesuai dengan filter.');
        return;
      }

      tbody.innerHTML = daftarLembu.map(function (item) {
        var kelaminLabel = item.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina';
        var sumberLabel = item.no_nota_pembelian
          ? 'Nota ' + item.no_nota_pembelian
          : 'Stok Awal';
        var selisih = item.selisih_bobot_kg;
        var selisihText = selisih > 0
          ? '+' + API.formatAngka(selisih) + ' kg sejak masuk'
          : (selisih < 0 ? API.formatAngka(selisih) + ' kg sejak masuk' : 'Bobot awal');

        var aksiButtons = '';
        if (bolehKelola && item.status === 'tersedia') {
          aksiButtons +=
            '<a class="btn btn-primary btn-sm" href="penjualan.html?mode=langsung&lembu_id=' + esc(item.id) + '">Beli Langsung</a>' +
            '<a class="btn btn-tonal btn-sm" href="penjualan.html?mode=booking&lembu_id=' + esc(item.id) + '">Booking DP</a>';
        }
        aksiButtons +=
          '<button type="button" class="btn btn-secondary btn-sm" data-action="detail" data-id="' + item.id + '">' +
            UI.ICONS.eye + '<span>Kartu Stok</span>' +
          '</button>';

        if (bolehKelola && item.status !== 'terjual') {
          aksiButtons +=
            '<button type="button" class="btn btn-secondary btn-sm" data-action="bobot" data-id="' + item.id + '">' +
              UI.ICONS.scales + '<span>Timbang</span>' +
            '</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="pindah" data-id="' + item.id + '">' +
              UI.ICONS.arrows + '<span>Pindah</span>' +
            '</button>';

          if (item.status === 'tersedia' || item.status === 'sakit_karantina') {
            var labelKesehatan = item.status === 'tersedia' ? 'Karantina' : 'Pulihkan';
            aksiButtons +=
              '<button type="button" class="btn btn-ghost btn-sm" data-action="status" data-id="' + item.id + '">' +
                UI.ICONS.medical + '<span>' + labelKesehatan + '</span>' +
              '</button>';
          }

          var labelKurbanBtn = Number(item.untuk_kurban) === 1 ? 'Hapus Kurban' : 'Tandai Kurban';
          aksiButtons +=
            '<button type="button" class="btn btn-ghost btn-sm" data-action="kurban" data-id="' + item.id + '">' +
              UI.ICONS.tag + '<span>' + labelKurbanBtn + '</span>' +
            '</button>';
        }

        return (
          '<tr>' +
            '<td class="cell-code" data-label="Ear Tag">' +
              '<span class="font-mono cell-primary">' + esc(item.ear_tag) + '</span>' +
              '<span class="cell-sub">' + esc(sumberLabel) + '</span>' +
            '</td>' +
            '<td data-label="Ras &amp; Profil">' +
              '<span class="cell-primary">' + esc(item.nama_ras) + '</span>' +
              '<span class="cell-sub">' + esc(kelaminLabel) + ' &middot; ' + esc(item.umur_bulan) + ' bln &middot; ' + esc(item.nama_pemasok) + '</span>' +
            '</td>' +
            '<td data-label="Kandang">' +
              '<span class="cell-primary">' + esc(item.nama_kandang) + '</span>' +
              '<span class="cell-sub font-mono">' + esc(item.kode_kandang) + '</span>' +
            '</td>' +
            '<td class="tabular-nums" data-label="Bobot Terkini">' +
              '<span class="cell-primary">' + esc(API.formatAngka(item.bobot_terkini_kg)) + ' kg</span>' +
              '<span class="cell-sub">' + esc(selisihText) + '</span>' +
            '</td>' +
            '<td class="tabular-nums" data-label="Perolehan / Pasar">' +
              '<span class="cell-primary">' + esc(API.formatRupiah(item.harga_beli)) + '</span>' +
              '<span class="cell-sub">Pasar: ' + esc(API.formatRupiah(item.estimasi_nilai_pasar)) + '</span>' +
            '</td>' +
            '<td data-label="Status"><div class="status-badge-stack">' + badgeStatusHtml(item.status) + badgeKurbanHtml(item) + '</div></td>' +
            '<td class="td-actions" data-label="Aksi"><div class="table-actions">' + aksiButtons + '</div></td>' +
          '</tr>'
        );
      }).join('');
    }

    async function muatData() {
      UI.renderTableState(tbody, 7, 'loading', 'Memuat daftar stok ternak...');
      var params = new URLSearchParams();
      if (filterQ.value.trim()) params.set('q', filterQ.value.trim());
      if (filterRas.value) params.set('ras_id', filterRas.value);
      if (filterKandang.value) params.set('kandang_id', filterKandang.value);
      if (filterStatus.value) params.set('status', filterStatus.value);
      if (filterKurban && filterKurban.value !== '') params.set('untuk_kurban', filterKurban.value);

      try {
        var res = await API.request('/lembu.php?' + params.toString());
        daftarLembu = res.data.items || [];
        renderRingkasan(res.data.ringkasan);
        summaryInfo.textContent = daftarLembu.length + ' ekor ditampilkan';
        renderRows();
      } catch (err) {
        UI.renderTableState(tbody, 7, 'error', err.message, muatData);
      }
    }

    async function bukaDetail(lembuId, triggerEl) {
      var loadingEl = document.getElementById('detail-loading');
      var alertEl = document.getElementById('detail-alert');
      var alertText = document.getElementById('detail-alert-text');
      var contentEl = document.getElementById('detail-content');

      document.getElementById('detail-dialog-title').textContent = 'Kartu Stok Lembu';
      setErrorAlert(alertEl, alertText, '');
      loadingEl.hidden = false;
      contentEl.hidden = true;
      pilihTab('mutasi');
      UI.openDialog(detailDialog, triggerEl);

      try {
        var res = await API.request('/lembu.php?id=' + lembuId);
        var l = res.data.lembu;
        var mutasi = res.data.mutasi || [];
        var bobot = res.data.riwayat_bobot || [];

        document.getElementById('detail-dialog-title').textContent = 'Kartu Stok: ' + l.ear_tag;
        var heroImg = document.getElementById('detail-hero-img');
        heroImg.src = API.getFotoRas(l.kode_ras, l.nama_ras);
        heroImg.alt = l.nama_ras + ' - ' + l.ear_tag;
        heroImg.hidden = false;

        if (detailActionBar) {
          if (bolehKelola && l.status !== 'terjual') {
            var htmlBar = '';
            if (l.status === 'tersedia') {
              htmlBar +=
                '<a class="btn btn-primary btn-sm" href="penjualan.html?mode=langsung&lembu_id=' + esc(l.id) + '">Beli Langsung</a>' +
                '<a class="btn btn-tonal btn-sm" href="penjualan.html?mode=booking&lembu_id=' + esc(l.id) + '">Booking (DP)</a>';
            }
            htmlBar +=
              '<button type="button" class="btn btn-secondary btn-sm" data-action="bobot" data-id="' + l.id + '">' + UI.ICONS.scales + '<span>Timbang Bobot</span></button>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="pindah" data-id="' + l.id + '">' + UI.ICONS.arrows + '<span>Pindah Kandang</span></button>';
            if (l.status === 'tersedia' || l.status === 'sakit_karantina') {
              htmlBar += '<button type="button" class="btn btn-ghost btn-sm" data-action="status" data-id="' + l.id + '">' + UI.ICONS.medical + '<span>' + (l.status === 'tersedia' ? 'Karantina' : 'Pulihkan') + '</span></button>';
            }
            htmlBar += '<button type="button" class="btn btn-ghost btn-sm" data-action="kurban" data-id="' + l.id + '">' + UI.ICONS.tag + '<span>' + (Number(l.untuk_kurban) === 1 ? 'Hapus Tanda Kurban' : 'Tandai untuk Kurban') + '</span></button>';
            detailActionBar.innerHTML = htmlBar;
          } else {
            detailActionBar.innerHTML = '';
          }
        }

        var profilItems = [
          ['Ear Tag', l.ear_tag],
          ['Jenis & Ras', l.nama_ras + ' (' + l.kode_ras + ')'],
          ['Status Saat Ini', LABEL_STATUS[l.status] || l.status],
          ['Ketersediaan Kurban', Number(l.untuk_kurban) === 1 ? (l.status === 'tersedia' ? 'Ya (Tersedia untuk Kurban)' : 'Ya (Untuk Kurban)') : 'Reguler (Bukan Kurban)'],
          ['Kelamin & Umur', (l.jenis_kelamin === 'jantan' ? 'Jantan' : 'Betina') + ', ' + l.umur_bulan + ' bulan'],
          ['Kandang Saat Ini', l.nama_kandang + ' (' + l.kode_kandang + ')'],
          ['Tanggal Masuk', l.tanggal_masuk],
          ['Pemasok Asal', l.nama_pemasok],
          ['Sumber Pengadaan', l.no_nota_pembelian ? 'Pembelian ' + l.no_nota_pembelian : 'Stok Awal Kandang'],
          ['Bobot Awal / Terkini', API.formatAngka(l.bobot_awal_kg) + ' kg -> ' + API.formatAngka(l.bobot_terkini_kg) + ' kg'],
          ['Nilai Perolehan', API.formatRupiah(l.harga_beli)],
          ['Estimasi Nilai Pasar', API.formatRupiah(l.estimasi_nilai_pasar)],
          ['Catatan', l.catatan || '-'],
        ];

        document.getElementById('detail-profil-grid').innerHTML = profilItems.map(function (pair) {
          return (
            '<div class="detail-item">' +
              '<span class="detail-item-label">' + esc(pair[0]) + '</span>' +
              '<span class="detail-item-val">' + esc(pair[1]) + '</span>' +
            '</div>'
          );
        }).join('');

        document.getElementById('count-mutasi').textContent = String(mutasi.length);
        document.getElementById('count-bobot').textContent = String(bobot.length);

        var mutasiList = document.getElementById('mutasi-list');
        if (mutasi.length === 0) {
          mutasiList.innerHTML = '<li class="timeline-item"><span>Belum ada catatan mutasi.</span></li>';
        } else {
          mutasiList.innerHTML = mutasi.map(function (m) {
            var jalurKandang = '';
            if (m.nama_kandang_asal && m.nama_kandang_tujuan && m.kandang_asal_id !== m.kandang_tujuan_id) {
              jalurKandang = 'Kandang: ' + m.nama_kandang_asal + ' -> ' + m.nama_kandang_tujuan;
            } else if (m.nama_kandang_tujuan) {
              jalurKandang = 'Lokasi: ' + m.nama_kandang_tujuan;
            }

            var jalurStatus = '';
            if (m.status_sebelum && m.status_sesudah && m.status_sebelum !== m.status_sesudah) {
              jalurStatus = (LABEL_STATUS[m.status_sebelum] || m.status_sebelum) + ' -> ' + (LABEL_STATUS[m.status_sesudah] || m.status_sesudah);
            } else if (m.status_sesudah) {
              jalurStatus = 'Status: ' + (LABEL_STATUS[m.status_sesudah] || m.status_sesudah);
            }

            return (
              '<li class="timeline-item">' +
                '<div class="timeline-top">' +
                  '<strong>' + esc(LABEL_MUTASI[m.jenis_mutasi] || m.jenis_mutasi) + '</strong>' +
                  '<span class="timeline-meta font-mono">' + esc(m.waktu_mutasi) + '</span>' +
                '</div>' +
                '<div>' + esc(m.keterangan || '-') + '</div>' +
                '<div class="timeline-meta">' +
                  esc([jalurStatus, jalurKandang, 'Petugas: ' + m.nama_petugas].filter(Boolean).join(' | ')) +
                '</div>' +
              '</li>'
            );
          }).join('');
        }

        var bobotList = document.getElementById('bobot-list');
        if (bobot.length === 0) {
          bobotList.innerHTML = '<li class="timeline-item"><span>Belum ada riwayat penimbangan.</span></li>';
        } else {
          bobotList.innerHTML = bobot.map(function (rb, idx) {
            var pembanding = bobot[idx + 1];
            var deltaHtml = '';
            if (pembanding) {
              var diff = Number((rb.bobot_kg - pembanding.bobot_kg).toFixed(2));
              var tanda = diff > 0 ? '+' : '';
              deltaHtml = ' (' + tanda + API.formatAngka(diff) + ' kg)';
            }

            return (
              '<li class="timeline-item">' +
                '<div class="timeline-top">' +
                  '<strong class="tabular-nums">' + esc(API.formatAngka(rb.bobot_kg)) + ' kg' + esc(deltaHtml) + '</strong>' +
                  '<span class="timeline-meta font-mono">' + esc(rb.tanggal_ukur) + '</span>' +
                '</div>' +
                '<div>' + esc(rb.catatan || 'Penimbangan berkala') + '</div>' +
                '<div class="timeline-meta">Petugas: ' + esc(rb.nama_petugas) + '</div>' +
              '</li>'
            );
          }).join('');
        }

        loadingEl.hidden = true;
        contentEl.hidden = false;
      } catch (err) {
        loadingEl.hidden = true;
        setErrorAlert(alertEl, alertText, err.message || 'Gagal memuat kartu stok.');
      }
    }

    // Event khusus Admin/Kasir
    if (bolehKelola) {
      var stokAwalForm = document.getElementById('stok-awal-form');
      var stokAwalAlert = document.getElementById('stok-awal-alert');
      var stokAwalAlertText = document.getElementById('stok-awal-alert-text');
      var btnSimpanStokAwal = document.getElementById('btn-simpan-stok-awal');

      btnTambahStokAwal.addEventListener('click', function () {
        setErrorAlert(stokAwalAlert, stokAwalAlertText, '');
        stokAwalForm.reset();
        document.getElementById('sa-tanggal').value = tanggalHariIniLokal();
        UI.openDialog(stokAwalDialog, btnTambahStokAwal);
        document.getElementById('sa-eartag').focus();
      });

      stokAwalForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        setErrorAlert(stokAwalAlert, stokAwalAlertText, '');

        btnSimpanStokAwal.disabled = true;
        btnSimpanStokAwal.textContent = 'Menyimpan...';
        try {
          var res = await API.request('/lembu.php', {
            method: 'POST',
            body: {
              action: 'stok_awal',
              ear_tag: document.getElementById('sa-eartag').value.trim().toUpperCase(),
              ras_id: document.getElementById('sa-ras').value,
              jenis_kelamin: document.getElementById('sa-kelamin').value,
              umur_bulan: document.getElementById('sa-umur').value,
              bobot_awal_kg: document.getElementById('sa-bobot').value,
              harga_beli: document.getElementById('sa-harga').value,
              kandang_id: document.getElementById('sa-kandang').value,
              pemasok_id: document.getElementById('sa-pemasok').value,
              tanggal_masuk: document.getElementById('sa-tanggal').value,
              untuk_kurban: document.getElementById('sa-kurban').checked ? 1 : 0,
              catatan: document.getElementById('sa-catatan').value.trim(),
            },
          });
          stokAwalDialog.close();
          API.showToast(res.message, 'success');
          await muatMasterReferensi();
          await muatData();
        } catch (err) {
          setErrorAlert(stokAwalAlert, stokAwalAlertText, err.message);
        } finally {
          btnSimpanStokAwal.disabled = false;
          btnSimpanStokAwal.textContent = 'Simpan Stok Awal';
        }
      });

      // Form Update Bobot
      var bobotForm = document.getElementById('bobot-form');
      var bobotAlert = document.getElementById('bobot-alert');
      var bobotAlertText = document.getElementById('bobot-alert-text');
      var btnSimpanBobot = document.getElementById('btn-simpan-bobot');

      bobotForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        setErrorAlert(bobotAlert, bobotAlertText, '');

        btnSimpanBobot.disabled = true;
        btnSimpanBobot.textContent = 'Menyimpan...';
        try {
          var res = await API.request('/lembu.php', {
            method: 'POST',
            body: {
              action: 'update_bobot',
              id: Number(document.getElementById('bobot-lembu-id').value),
              tanggal_ukur: document.getElementById('bobot-tanggal').value,
              bobot_kg: document.getElementById('bobot-nilai').value,
              catatan: document.getElementById('bobot-catatan').value.trim(),
            },
          });
          bobotDialog.close();
          API.showToast(res.message, 'success');
          await muatData();
        } catch (err) {
          setErrorAlert(bobotAlert, bobotAlertText, err.message);
        } finally {
          btnSimpanBobot.disabled = false;
          btnSimpanBobot.textContent = 'Simpan Timbangan';
        }
      });

      // Form Pindah Kandang
      var pindahForm = document.getElementById('pindah-form');
      var pindahAlert = document.getElementById('pindah-alert');
      var pindahAlertText = document.getElementById('pindah-alert-text');
      var btnSimpanPindah = document.getElementById('btn-simpan-pindah');

      pindahForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        setErrorAlert(pindahAlert, pindahAlertText, '');

        btnSimpanPindah.disabled = true;
        btnSimpanPindah.textContent = 'Memindahkan...';
        try {
          var res = await API.request('/lembu.php', {
            method: 'POST',
            body: {
              action: 'pindah_kandang',
              id: Number(document.getElementById('pindah-lembu-id').value),
              kandang_tujuan_id: document.getElementById('pindah-kandang-tujuan').value,
              keterangan: document.getElementById('pindah-keterangan').value.trim(),
            },
          });
          pindahDialog.close();
          API.showToast(res.message, 'success');
          await muatMasterReferensi();
          await muatData();
        } catch (err) {
          setErrorAlert(pindahAlert, pindahAlertText, err.message);
        } finally {
          btnSimpanPindah.disabled = false;
          btnSimpanPindah.textContent = 'Simpan Perpindahan';
        }
      });

      // Form Ubah Status Kesehatan
      var statusForm = document.getElementById('status-form');
      var statusAlert = document.getElementById('status-alert');
      var statusAlertText = document.getElementById('status-alert-text');
      var btnSimpanStatus = document.getElementById('btn-simpan-status');

      statusForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        setErrorAlert(statusAlert, statusAlertText, '');

        btnSimpanStatus.disabled = true;
        btnSimpanStatus.textContent = 'Menyimpan...';
        try {
          var res = await API.request('/lembu.php', {
            method: 'POST',
            body: {
              action: 'ubah_status',
              id: Number(document.getElementById('status-lembu-id').value),
              status_baru: document.getElementById('status-tujuan').value,
              keterangan: document.getElementById('status-keterangan').value.trim(),
            },
          });
          statusDialog.close();
          API.showToast(res.message, 'success');
          await muatData();
        } catch (err) {
          setErrorAlert(statusAlert, statusAlertText, err.message);
        } finally {
          btnSimpanStatus.disabled = false;
          btnSimpanStatus.textContent = 'Simpan Status';
        }
      });
    }

    function tanganiAksiLembu(event) {
      var btn = event.target.closest('button[data-action]');
      if (!btn) return;
      var id = Number(btn.dataset.id);
      var item = daftarLembu.find(function (l) { return l.id === id; });
      if (!item) return;

      if (event.currentTarget === detailActionBar && detailDialog.open) {
        detailDialog.close();
      }

      if (btn.dataset.action === 'detail') {
        bukaDetail(item.id, btn);
        return;
      }

      if (!bolehKelola) return;

      if (btn.dataset.action === 'bobot') {
        setErrorAlert(document.getElementById('bobot-alert'), document.getElementById('bobot-alert-text'), '');
        document.getElementById('bobot-lembu-id').value = String(item.id);
        document.getElementById('bobot-info').textContent =
          item.ear_tag + ' (' + item.nama_ras + ') | Bobot terkini: ' + API.formatAngka(item.bobot_terkini_kg) + ' kg';
        document.getElementById('bobot-tanggal').value = tanggalHariIniLokal();
        document.getElementById('bobot-nilai').value = String(item.bobot_terkini_kg);
        document.getElementById('bobot-catatan').value = '';
        UI.openDialog(bobotDialog, btn);
        document.getElementById('bobot-nilai').focus();
      } else if (btn.dataset.action === 'pindah') {
        setErrorAlert(document.getElementById('pindah-alert'), document.getElementById('pindah-alert-text'), '');
        document.getElementById('pindah-lembu-id').value = String(item.id);
        document.getElementById('pindah-info').textContent =
          item.ear_tag + ' saat ini berada di ' + item.nama_kandang + ' (' + item.kode_kandang + ').';

        var kandidat = masterKandang.filter(function (k) {
          return k.status_aktif === 1 && k.id !== item.kandang_id;
        });
        var selectTujuan = document.getElementById('pindah-kandang-tujuan');
        if (kandidat.length === 0) {
          selectTujuan.innerHTML = '<option value="">Tidak ada kandang tujuan lain yang aktif</option>';
        } else {
          selectTujuan.innerHTML = kandidat.map(function (k) {
            return '<option value="' + k.id + '">' + esc(k.nama_kandang) + ' (sisa ' + esc(k.sisa_kapasitas) + ' slot)</option>';
          }).join('');
        }
        document.getElementById('pindah-keterangan').value = '';
        UI.openDialog(pindahDialog, btn);
        selectTujuan.focus();
      } else if (btn.dataset.action === 'status') {
        setErrorAlert(document.getElementById('status-alert'), document.getElementById('status-alert-text'), '');
        document.getElementById('status-lembu-id').value = String(item.id);
        document.getElementById('status-info').textContent =
          item.ear_tag + ' | Status saat ini: ' + (LABEL_STATUS[item.status] || item.status);
        document.getElementById('status-tujuan').value =
          item.status === 'tersedia' ? 'sakit_karantina' : 'tersedia';
        document.getElementById('status-keterangan').value = '';
        UI.openDialog(statusDialog, btn);
        document.getElementById('status-keterangan').focus();
      } else if (btn.dataset.action === 'kurban') {
        var nilaiBaru = Number(item.untuk_kurban) === 1 ? 0 : 1;
        btn.disabled = true;
        API.request('/lembu.php', {
          method: 'POST',
          body: {
            action: 'ubah_kurban',
            id: item.id,
            untuk_kurban: nilaiBaru,
          },
        })
          .then(function (res) {
            API.showToast(res.message, 'success');
            return muatData();
          })
          .catch(function (err) {
            API.showToast(err.message || 'Gagal memperbarui status kurban.', 'error');
            btn.disabled = false;
          });
      }
    }

    tbody.addEventListener('click', tanganiAksiLembu);
    galleryEl.addEventListener('click', tanganiAksiLembu);
    if (detailActionBar) {
      detailActionBar.addEventListener('click', tanganiAksiLembu);
    }

    function setViewMode(mode) {
      viewMode = mode === 'table' ? 'table' : 'cards';
      var isCards = viewMode === 'cards';
      galleryEl.hidden = !isCards;
      tableWrap.hidden = isCards;
      btnViewCards.setAttribute('aria-pressed', isCards ? 'true' : 'false');
      btnViewTable.setAttribute('aria-pressed', isCards ? 'false' : 'true');
    }

    btnViewCards.addEventListener('click', function () { setViewMode('cards'); });
    btnViewTable.addEventListener('click', function () { setViewMode('table'); });

    filterQ.addEventListener('input', API.debounce(muatData, 250));
    filterRas.addEventListener('change', muatData);
    filterKandang.addEventListener('change', muatData);
    filterStatus.addEventListener('change', muatData);
    if (filterKurban) {
      filterKurban.addEventListener('change', muatData);
    }

    await muatMasterReferensi();
    await muatData();

    // Buka otomatis kartu detail jika datang dari klik slider Dashboard (?detail=<id>)
    var urlParams = new URLSearchParams(global.location.search);
    var detailIdParam = Number(urlParams.get('detail'));
    if (detailIdParam > 0) {
      bukaDetail(detailIdParam, null);
      if (global.history && typeof global.history.replaceState === 'function') {
        global.history.replaceState(null, '', global.location.pathname);
      }
    }
  });
})(window);
