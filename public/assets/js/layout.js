/**
 * Layout utama bersama Harahap Simataniari (sidebar Forest Green sesuai peran,
 * logo resmi Peternakan Lembu Harahap, topbar glassmorphism dengan pencarian cepat,
 * drawer mobile responsif, dialog konfirmasi, dan pembantu tabel).
 */
(function (global) {
  'use strict';

  var LABEL_PERAN = {
    pemilik: 'Pemilik',
    admin_kasir: 'Admin / Kasir',
  };

  var SIDEBAR_SCROLL_KEY = 'ternakpos_sidebar_scroll';
  var sidebarPagehideBound = false;

  function bacaScrollSidebar() {
    try {
      var raw = global.sessionStorage.getItem(SIDEBAR_SCROLL_KEY);
      if (raw === null || raw === '') return null;
      var val = Number(raw);
      return Number.isFinite(val) && val >= 0 ? val : null;
    } catch (_e) {
      return null;
    }
  }

  function simpanScrollSidebar() {
    var nav = document.querySelector('#app-sidebar .sidebar-nav');
    if (!nav) return;
    try {
      global.sessionStorage.setItem(SIDEBAR_SCROLL_KEY, String(Math.round(nav.scrollTop)));
    } catch (_e) {
      // Abaikan bila sessionStorage tidak tersedia
    }
  }

  function hapusScrollSidebar() {
    try {
      global.sessionStorage.removeItem(SIDEBAR_SCROLL_KEY);
    } catch (_e) {
      // Abaikan
    }
  }

  function pulihkanScrollSidebar() {
    var nav = document.querySelector('#app-sidebar .sidebar-nav');
    if (!nav) return;
    var saved = bacaScrollSidebar();
    if (saved !== null) {
      nav.scrollTop = saved;
    }
    var activeLink = nav.querySelector('.nav-link.is-active');
    if (activeLink) {
      var navRect = nav.getBoundingClientRect();
      var itemRect = activeLink.getBoundingClientRect();
      if (navRect.height > 0 && (itemRect.top < navRect.top || itemRect.bottom > navRect.bottom)) {
        activeLink.scrollIntoView({ block: 'nearest' });
        simpanScrollSidebar();
      }
    }
  }

  // Seluruh ikon dari koleksi Phosphor (ph:*) melalui better-icons
  var ICONS = {
    dashboard: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M104 40H56a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V56a16 16 0 0 0-16-16m0 64H56V56h48zm96-64h-48a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V56a16 16 0 0 0-16-16m0 64h-48V56h48zm-96 32H56a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16v-48a16 16 0 0 0-16-16m0 64H56v-48h48zm96-64h-48a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16v-48a16 16 0 0 0-16-16m0 64h-48v-48h48z"/></svg>',
    tag: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M243.31 136L144 36.69A15.86 15.86 0 0 0 132.69 32H40a8 8 0 0 0-8 8v92.69A15.86 15.86 0 0 0 36.69 144L136 243.31a16 16 0 0 0 22.63 0l84.68-84.68a16 16 0 0 0 0-22.63m-96 96L48 132.69V48h84.69L232 147.31ZM96 84a12 12 0 1 1-12-12a12 12 0 0 1 12 12"/></svg>',
    home: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M240 184h-8V57.9l9.67-2.08a8 8 0 1 0-3.35-15.64l-224 48A8 8 0 0 0 16 104a8 8 0 0 0 1.69-.18l6.31-1.35V184h-8a8 8 0 0 0 0 16h224a8 8 0 0 0 0-16M40 99l176-37.67V184h-24v-56a8 8 0 0 0-8-8H72a8 8 0 0 0-8 8v56H40Zm136 53H80v-16h96Zm-96 16h96v16H80Z"/></svg>',
    truck: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="m255.42 117l-14-35a15.93 15.93 0 0 0-14.84-10H192v-8a8 8 0 0 0-8-8H32a16 16 0 0 0-16 16v112a16 16 0 0 0 16 16h17a32 32 0 0 0 62 0h50a32 32 0 0 0 62 0h17a16 16 0 0 0 16-16v-64a7.9 7.9 0 0 0-.58-3M192 88h34.58l9.6 24H192ZM32 72h144v64H32Zm48 136a16 16 0 1 1 16-16a16 16 0 0 1-16 16m81-24h-50a32 32 0 0 0-62 0H32v-32h144v12.31A32.1 32.1 0 0 0 161 184m31 24a16 16 0 1 1 16-16a16 16 0 0 1-16 16m48-24h-17a32.06 32.06 0 0 0-31-24v-32h48Z"/></svg>',
    users: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M117.25 157.92a60 60 0 1 0-66.5 0a95.83 95.83 0 0 0-47.22 37.71a8 8 0 1 0 13.4 8.74a80 80 0 0 1 134.14 0a8 8 0 0 0 13.4-8.74a95.83 95.83 0 0 0-47.22-37.71M40 108a44 44 0 1 1 44 44a44.05 44.05 0 0 1-44-44m210.14 98.7a8 8 0 0 1-11.07-2.33A79.83 79.83 0 0 0 172 168a8 8 0 0 1 0-16a44 44 0 1 0-16.34-84.87a8 8 0 1 1-5.94-14.85a60 60 0 0 1 55.53 105.64a95.83 95.83 0 0 1 47.22 37.71a8 8 0 0 1-2.33 11.07"/></svg>',
    clipboard: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M168 152a8 8 0 0 1-8 8H96a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8m-8-40H96a8 8 0 0 0 0 16h64a8 8 0 0 0 0-16m56-64v168a16 16 0 0 1-16 16H56a16 16 0 0 1-16-16V48a16 16 0 0 1 16-16h36.26a47.92 47.92 0 0 1 71.48 0H200a16 16 0 0 1 16 16M96 64h64a32 32 0 0 0-64 0m104-16h-26.75A47.9 47.9 0 0 1 176 64v8a8 8 0 0 1-8 8H88a8 8 0 0 1-8-8v-8a47.9 47.9 0 0 1 2.75-16H56v168h144Z"/></svg>',
    cartIn: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M104 216a16 16 0 1 1-16-16a16 16 0 0 1 16 16m88-16a16 16 0 1 0 16 16a16 16 0 0 0-16-16m47.71-125.86l-25.64 92.28A24.06 24.06 0 0 1 191 184H92.16A24.06 24.06 0 0 1 69 166.42L33.92 40H16a8 8 0 0 1 0-16h24a8 8 0 0 1 7.71 5.86L57.19 64H232a8 8 0 0 1 7.71 10.14M221.47 80H61.64l22.81 82.14a8 8 0 0 0 7.71 5.86H191a8 8 0 0 0 7.71-5.86Z"/></svg>',
    cartOut: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M72 104a8 8 0 0 1 8-8h96a8 8 0 0 1 0 16H80a8 8 0 0 1-8-8m8 40h96a8 8 0 0 0 0-16H80a8 8 0 0 0 0 16m152-88v152a8 8 0 0 1-11.58 7.15L192 200.94l-28.42 14.21a8 8 0 0 1-7.16 0L128 200.94l-28.42 14.21a8 8 0 0 1-7.16 0L64 200.94l-28.42 14.21A8 8 0 0 1 24 208V56a16 16 0 0 1 16-16h176a16 16 0 0 1 16 16m-16 0H40v139.06l20.42-10.22a8 8 0 0 1 7.16 0L96 199.06l28.42-14.22a8 8 0 0 1 7.16 0L160 199.06l28.42-14.22a8 8 0 0 1 7.16 0L216 195.06Z"/></svg>',
    wallet: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M216 64H56a8 8 0 0 1 0-16h136a8 8 0 0 0 0-16H56a24 24 0 0 0-24 24v128a24 24 0 0 0 24 24h160a16 16 0 0 0 16-16V80a16 16 0 0 0-16-16m0 128H56a8 8 0 0 1-8-8V78.63A23.8 23.8 0 0 0 56 80h160Zm-48-60a12 12 0 1 1 12 12a12 12 0 0 1-12-12"/></svg>',
    chart: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M224 200h-8V40a8 8 0 0 0-8-8h-56a8 8 0 0 0-8 8v40H96a8 8 0 0 0-8 8v40H48a8 8 0 0 0-8 8v64h-8a8 8 0 0 0 0 16h192a8 8 0 0 0 0-16M160 48h40v152h-40Zm-56 48h40v104h-40Zm-48 48h32v56H56Z"/></svg>',
    settings: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M128 80a48 48 0 1 0 48 48a48.05 48.05 0 0 0-48-48m0 80a32 32 0 1 1 32-32a32 32 0 0 1-32 32m109.94-52.79a8 8 0 0 0-3.89-5.4l-29.83-17l-.12-33.62a8 8 0 0 0-2.83-6.08a111.9 111.9 0 0 0-36.72-20.67a8 8 0 0 0-6.46.59L128 41.85L97.88 25a8 8 0 0 0-6.47-.6a112.1 112.1 0 0 0-36.68 20.75a8 8 0 0 0-2.83 6.07l-.15 33.65l-29.83 17a8 8 0 0 0-3.89 5.4a106.5 106.5 0 0 0 0 41.56a8 8 0 0 0 3.89 5.4l29.83 17l.12 33.62a8 8 0 0 0 2.83 6.08a111.9 111.9 0 0 0 36.72 20.67a8 8 0 0 0 6.46-.59L128 214.15L158.12 231a7.9 7.9 0 0 0 3.9 1a8.1 8.1 0 0 0 2.57-.42a112.1 112.1 0 0 0 36.68-20.73a8 8 0 0 0 2.83-6.07l.15-33.65l29.83-17a8 8 0 0 0 3.89-5.4a106.5 106.5 0 0 0-.03-41.52m-15 34.91l-28.57 16.25a8 8 0 0 0-3 3c-.58 1-1.19 2.06-1.81 3.06a7.94 7.94 0 0 0-1.22 4.21l-.15 32.25a95.9 95.9 0 0 1-25.37 14.3L134 199.13a8 8 0 0 0-3.91-1h-3.83a8.1 8.1 0 0 0-4.1 1l-28.84 16.1A96 96 0 0 1 67.88 201l-.11-32.2a8 8 0 0 0-1.22-4.22c-.62-1-1.23-2-1.8-3.06a8.1 8.1 0 0 0-3-3.06l-28.6-16.29a90.5 90.5 0 0 1 0-28.26l28.52-16.28a8 8 0 0 0 3-3c.58-1 1.19-2.06 1.81-3.06a7.94 7.94 0 0 0 1.22-4.21l.15-32.25a95.9 95.9 0 0 1 25.37-14.3L122 56.87a8 8 0 0 0 4.1 1h3.64a8.1 8.1 0 0 0 4.1-1l28.84-16.1A96 96 0 0 1 188.12 55l.11 32.2a8 8 0 0 0 1.22 4.22c.62 1 1.23 2 1.8 3.06a8.1 8.1 0 0 0 3 3.06l28.6 16.29a90.5 90.5 0 0 1 .05 28.29Z"/></svg>',
    menu: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M224 128a8 8 0 0 1-8 8H40a8 8 0 0 1 0-16h176a8 8 0 0 1 8 8M40 72h176a8 8 0 0 0 0-16H40a8 8 0 0 0 0 16m176 112H40a8 8 0 0 0 0 16h176a8 8 0 0 0 0-16"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M205.66 194.34a8 8 0 0 1-11.32 11.32L128 139.31l-66.34 66.35a8 8 0 0 1-11.32-11.32L116.69 128L50.34 61.66a8 8 0 0 1 11.32-11.32L128 116.69l66.34-66.35a8 8 0 0 1 11.32 11.32L139.31 128Z"/></svg>',
    logout: '<svg width="18" height="18" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M120 216a8 8 0 0 1-8 8H48a8 8 0 0 1-8-8V40a8 8 0 0 1 8-8h64a8 8 0 0 1 0 16H56v160h56a8 8 0 0 1 8 8m109.66-93.66l-40-40a8 8 0 0 0-11.32 11.32L204.69 120H112a8 8 0 0 0 0 16h92.69l-26.35 26.34a8 8 0 0 0 11.32 11.32l40-40a8 8 0 0 0 0-11.32"/></svg>',
    plus: '<svg width="18" height="18" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M224 128a8 8 0 0 1-8 8h-80v80a8 8 0 0 1-16 0v-80H40a8 8 0 0 1 0-16h80V40a8 8 0 0 1 16 0v80h80a8 8 0 0 1 8 8"/></svg>',
    search: '<svg width="18" height="18" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="m229.66 218.34l-50.07-50.06a88.11 88.11 0 1 0-11.31 11.31l50.06 50.07a8 8 0 0 0 11.32-11.32M40 112a72 72 0 1 1 72 72a72.08 72.08 0 0 1-72-72"/></svg>',
    edit: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="m227.31 73.37l-44.68-44.69a16 16 0 0 0-22.63 0L36.69 152A15.86 15.86 0 0 0 32 163.31V208a16 16 0 0 0 16 16h44.69a15.86 15.86 0 0 0 11.31-4.69L227.31 96a16 16 0 0 0 0-22.63M92.69 208H48v-44.69l88-88L180.69 120ZM192 108.68L147.31 64l24-24L216 84.68Z"/></svg>',
    power: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M120 128V48a8 8 0 0 1 16 0v80a8 8 0 0 1-16 0m60.37-78.7a8 8 0 0 0-8.74 13.4C194.74 77.77 208 101.57 208 128a80 80 0 0 1-160 0c0-26.43 13.26-50.23 36.37-65.3a8 8 0 0 0-8.74-13.4C47.9 67.38 32 96.06 32 128a96 96 0 0 0 192 0c0-31.94-15.9-60.62-43.63-78.7"/></svg>',
    x: '<svg width="18" height="18" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M205.66 194.34a8 8 0 0 1-11.32 11.32L128 139.31l-66.34 66.35a8 8 0 0 1-11.32-11.32L116.69 128L50.34 61.66a8 8 0 0 1 11.32-11.32L128 116.69l66.34-66.35a8 8 0 0 1 11.32 11.32L139.31 128Z"/></svg>',
    scales: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="m239.43 133l-32-80a8 8 0 0 0-9.16-4.84L136 62V40a8 8 0 0 0-16 0v25.58L54.26 80.19A8 8 0 0 0 48.57 85v.06l-32 79.94a7.9 7.9 0 0 0-.57 3c0 23.31 24.54 32 40 32s40-8.69 40-32a7.9 7.9 0 0 0-.57-3L66.92 93.77L120 82v126h-16a8 8 0 0 0 0 16h48a8 8 0 0 0 0-16h-16V78.42l51-11.32l-26.43 65.9a7.9 7.9 0 0 0-.57 3c0 23.31 24.54 32 40 32s40-8.69 40-32a7.9 7.9 0 0 0-.57-3M56 184c-7.53 0-22.76-3.61-23.93-14.64L56 109.54l23.93 59.82C78.76 180.39 63.53 184 56 184m144-32c-7.53 0-22.76-3.61-23.93-14.64L200 77.54l23.93 59.82C222.76 148.39 207.53 152 200 152"/></svg>',
    arrows: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="m213.66 181.66l-32 32a8 8 0 0 1-11.32-11.32L188.69 184H48a8 8 0 0 1 0-16h140.69l-18.35-18.34a8 8 0 0 1 11.32-11.32l32 32a8 8 0 0 1 0 11.32m-139.32-64a8 8 0 0 0 11.32-11.32L67.31 88H208a8 8 0 0 0 0-16H67.31l18.35-18.34a8 8 0 0 0-11.32-11.32l-32 32a8 8 0 0 0 0 11.32Z"/></svg>',
    eye: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M247.31 124.76c-.35-.79-8.82-19.58-27.65-38.41C194.57 61.26 162.88 48 128 48S61.43 61.26 36.34 86.35C17.51 105.18 9 124 8.69 124.76a8 8 0 0 0 0 6.5c.35.79 8.82 19.57 27.65 38.4C61.43 194.74 93.12 208 128 208s66.57-13.26 91.66-38.34c18.83-18.83 27.3-37.61 27.65-38.4a8 8 0 0 0 0-6.5M128 192c-30.78 0-57.67-11.19-79.93-33.25A133.5 133.5 0 0 1 25 128a133.3 133.3 0 0 1 23.07-30.75C70.33 75.19 97.22 64 128 64s57.67 11.19 79.93 33.25A133.5 133.5 0 0 1 231.05 128c-7.21 13.46-38.62 64-103.05 64m0-112a48 48 0 1 0 48 48a48.05 48.05 0 0 0-48-48m0 80a32 32 0 1 1 32-32a32 32 0 0 1-32 32"/></svg>',
    medical: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M216 56h-40v-8a24 24 0 0 0-24-24h-48a24 24 0 0 0-24 24v8H40a16 16 0 0 0-16 16v128a16 16 0 0 0 16 16h176a16 16 0 0 0 16-16V72a16 16 0 0 0-16-16M96 48a8 8 0 0 1 8-8h48a8 8 0 0 1 8 8v8H96Zm120 152H40V72h176zm-56-64a8 8 0 0 1-8 8h-16v16a8 8 0 0 1-16 0v-16h-16a8 8 0 0 1 0-16h16v-16a8 8 0 0 1 16 0v16h16a8 8 0 0 1 8 8"/></svg>',
    printer: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M214.67 72H200V40a8 8 0 0 0-8-8H64a8 8 0 0 0-8 8v32H41.33C27.36 72 16 82.77 16 96v80a8 8 0 0 0 8 8h32v32a8 8 0 0 0 8 8h128a8 8 0 0 0 8-8v-32h32a8 8 0 0 0 8-8V96c0-13.23-11.36-24-25.33-24M72 48h112v24H72Zm112 160H72v-48h112Zm40-40h-24v-16a8 8 0 0 0-8-8H64a8 8 0 0 0-8 8v16H32V96c0-4.41 4.19-8 9.33-8h173.34c5.14 0 9.33 3.59 9.33 8Zm-24-52a12 12 0 1 1-12-12a12 12 0 0 1 12 12"/></svg>',
    trash: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M216 48h-40v-8a24 24 0 0 0-24-24h-48a24 24 0 0 0-24 24v8H40a8 8 0 0 0 0 16h8v144a16 16 0 0 0 16 16h128a16 16 0 0 0 16-16V64h8a8 8 0 0 0 0-16M96 40a8 8 0 0 1 8-8h48a8 8 0 0 1 8 8v8H96Zm96 168H64V64h128Zm-80-104v64a8 8 0 0 1-16 0v-64a8 8 0 0 1 16 0m48 0v64a8 8 0 0 1-16 0v-64a8 8 0 0 1 16 0"/></svg>',
    currency: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24m0 192a88 88 0 1 1 88-88a88.1 88.1 0 0 1-88 88m40-68a28 28 0 0 1-28 28h-4v8a8 8 0 0 1-16 0v-8h-16a8 8 0 0 1 0-16h36a12 12 0 0 0 0-24h-24a28 28 0 0 1 0-56h4v-8a8 8 0 0 1 16 0v8h16a8 8 0 0 1 0 16h-36a12 12 0 0 0 0 24h24a28 28 0 0 1 28 28"/></svg>',
    xCircle: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M165.66 101.66L139.31 128l26.35 26.34a8 8 0 0 1-11.32 11.32L128 139.31l-26.34 26.35a8 8 0 0 1-11.32-11.32L116.69 128l-26.35-26.34a8 8 0 0 1 11.32-11.32L128 116.69l26.34-26.35a8 8 0 0 1 11.32 11.32M232 128A104 104 0 1 1 128 24a104.11 104.11 0 0 1 104 104m-16 0a88 88 0 1 0-88 88a88.1 88.1 0 0 0 88-88"/></svg>',
    fileText: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="m213.66 82.34l-56-56A8 8 0 0 0 152 24H56a16 16 0 0 0-16 16v176a16 16 0 0 0 16 16h144a16 16 0 0 0 16-16V88a8 8 0 0 0-2.34-5.66M160 51.31L188.69 80H160ZM200 216H56V40h88v48a8 8 0 0 0 8 8h48zm-32-80a8 8 0 0 1-8 8H96a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8m0 32a8 8 0 0 1-8 8H96a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8"/></svg>',
    checkCircle: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M173.66 98.34a8 8 0 0 1 0 11.32l-56 56a8 8 0 0 1-11.32 0l-24-24a8 8 0 0 1 11.32-11.32L112 148.69l50.34-50.35a8 8 0 0 1 11.32 0M232 128A104 104 0 1 1 128 24a104.11 104.11 0 0 1 104 104m-16 0a88 88 0 1 0-88 88a88.1 88.1 0 0 0 88-88"/></svg>',
    warning: '<svg width="18" height="18" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M236.8 188.09L149.35 36.22a24.76 24.76 0 0 0-42.7 0L19.2 188.09a23.51 23.51 0 0 0 0 23.72A24.35 24.35 0 0 0 40.55 224h174.9a24.35 24.35 0 0 0 21.33-12.19a23.51 23.51 0 0 0 .02-23.72m-13.87 15.71a8.5 8.5 0 0 1-7.48 4.2H40.55a8.5 8.5 0 0 1-7.48-4.2a7.59 7.59 0 0 1 0-7.72l87.45-151.87a8.75 8.75 0 0 1 15 0l87.45 151.87a7.59 7.59 0 0 1-.04 7.72M120 144v-40a8 8 0 0 1 16 0v40a8 8 0 0 1-16 0m20 36a12 12 0 1 1-12-12a12 12 0 0 1 12 12"/></svg>',
    download: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M224 144v64a8 8 0 0 1-8 8H40a8 8 0 0 1-8-8v-64a8 8 0 0 1 16 0v56h160v-56a8 8 0 0 1 16 0m-101.66 5.66a8 8 0 0 0 11.32 0l40-40a8 8 0 0 0-11.32-11.32L136 124.69V32a8 8 0 0 0-16 0v92.69L93.66 98.34a8 8 0 0 0-11.32 11.32Z"/></svg>',
    calendar: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M208 32h-24v-8a8 8 0 0 0-16 0v8H88v-8a8 8 0 0 0-16 0v8H48a16 16 0 0 0-16 16v160a16 16 0 0 0 16 16h160a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16M72 48v8a8 8 0 0 0 16 0v-8h80v8a8 8 0 0 0 16 0v-8h24v32H48V48Zm136 160H48V96h160z"/></svg>',
    bell: '<svg width="20" height="20" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M221.8 175.94C216.25 166.38 208 139.33 208 104a80 80 0 1 0-160 0c0 35.34-8.26 62.38-13.81 71.94A16 16 0 0 0 48 200h40.81a40 40 0 0 0 78.38 0H208a16 16 0 0 0 13.8-24.06M128 216a24 24 0 0 1-22.62-16h45.24A24 24 0 0 1 128 216m-80-32c7.7-13.24 16-43.92 16-80a64 64 0 1 1 128 0c0 36.05 8.28 66.73 16 80Z"/></svg>',
    chevronDown: '<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M213.66 101.66l-80 80a8 8 0 0 1-11.32 0l-80-80a8 8 0 0 1 11.32-11.32L128 164.69l74.34-74.35a8 8 0 0 1 11.32 11.32"/></svg>',
    textSize: '<svg width="18" height="18" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M224 184a8 8 0 0 1-8 8h-12.19a44 44 0 0 1-39.81-25.27A44 44 0 0 1 124 192c-22.06 0-40-16.15-40-36s17.94-36 40-36a43.4 43.4 0 0 1 28 10.17V128a24 24 0 0 0-44.71-12a8 8 0 1 1-13.86-8A40 40 0 0 1 168 128v40a28 28 0 0 0 28 28h20a8 8 0 0 1 8 8m-72-28a20 20 0 0 0-20-20c-13.23 0-24 9-24 20s10.77 20 24 20s20-9 20-20M88.57 181.25l-44-112a8 8 0 0 0-14.9 0l-44 112a8 8 0 0 0 14.9 5.84L10.35 160h53.5l9.68 27.09a8 8 0 0 0 15-5.84M16.64 144L37.1 88.24L57.56 144Z"/></svg>',
  };

  var notifState = {
    items: null,
    loading: false,
    loaded: false,
  };

  function konversiPengingatKeNotif(pengingat, peran) {
    var API = global.TernakAPI;
    var hasil = [];
    if (!pengingat) return hasil;
    var bookingHref = peran === 'pemilik' ? 'laporan.html' : 'penjualan.html';

    (pengingat.booking_segera || []).forEach(function (b) {
      var telat = Number(b.selisih_hari) < 0;
      var badge = telat
        ? ('Lewat ' + Math.abs(Number(b.selisih_hari)) + ' hr')
        : (Number(b.selisih_hari) === 0 ? 'Hari Ini' : b.selisih_hari + ' hr lagi');
      hasil.push({
        judul: 'Booking ' + b.no_faktur + ' (' + b.nama_pelanggan + ')',
        deskripsi: b.total_ekor + ' ekor · Ambil: ' + b.tanggal_rencana_ambil + (b.sisa_pembayaran > 0 ? ' · Sisa ' + API.formatRupiah(b.sisa_pembayaran) : ' · Lunas'),
        badge: badge,
        badgeClass: telat ? 'badge-karantina' : 'badge-booking',
        href: bookingHref,
      });
    });

    (pengingat.stok_menipis || []).forEach(function (r) {
      hasil.push({
        judul: 'Stok Menipis: ' + r.nama_ras,
        deskripsi: 'Tersedia ' + r.jml_tersedia + ' ekor (minimal ' + r.ambang_stok_minimal + ' ekor).',
        badge: 'Menipis',
        badgeClass: 'badge-booking',
        href: 'stok.html',
      });
    });

    (pengingat.karantina || []).forEach(function (k) {
      hasil.push({
        judul: 'Karantina: ' + k.ear_tag + ' (' + k.nama_ras + ')',
        deskripsi: 'Kandang ' + k.nama_kandang + ' · Perlu pantauan kesehatan.',
        badge: 'Karantina',
        badgeClass: 'badge-karantina',
        href: 'stok.html',
      });
    });

    return hasil;
  }

  function renderNotifikasiPanel(items) {
    var badgeEl = document.getElementById('topbar-notif-count');
    var listEl = document.getElementById('topbar-notif-list');
    var subEl = document.getElementById('topbar-notif-sub');
    if (!listEl || !badgeEl) return;

    var esc = global.TernakAPI.escapeHtml;
    var daftar = Array.isArray(items) ? items : [];

    if (daftar.length > 0) {
      badgeEl.textContent = daftar.length > 9 ? '9+' : String(daftar.length);
      badgeEl.hidden = false;
      if (subEl) subEl.textContent = daftar.length + ' perlu perhatian';
    } else {
      badgeEl.textContent = '0';
      badgeEl.hidden = true;
      if (subEl) subEl.textContent = 'Semua terkendali';
    }

    if (!daftar.length) {
      listEl.innerHTML =
        '<li class="topbar-notif-item">' +
          '<div>' +
            '<strong>Operasional Terkendali</strong>' +
            '<span>Belum ada stok menipis, karantina, atau booking mendesak.</span>' +
          '</div>' +
          '<span class="badge badge-aktif">Aman</span>' +
        '</li>';
      return;
    }

    listEl.innerHTML = daftar.slice(0, 8).map(function (it) {
      var tagOpen = it.href ? '<a class="topbar-notif-item" href="' + esc(it.href) + '">' : '<div class="topbar-notif-item">';
      var tagClose = it.href ? '</a>' : '</div>';
      return (
        '<li>' +
          tagOpen +
            '<div>' +
              '<strong>' + esc(it.judul) + '</strong>' +
              '<span>' + esc(it.deskripsi) + '</span>' +
            '</div>' +
            '<span class="badge ' + esc(it.badgeClass || 'badge-booking') + '">' + esc(it.badge || 'Info') + '</span>' +
          tagClose +
        '</li>'
      );
    }).join('');
  }

  function setNotifications(items) {
    notifState.items = Array.isArray(items) ? items : [];
    notifState.loaded = true;
    renderNotifikasiPanel(notifState.items);
  }

  function pasangPanelNotifikasi(user) {
    var btn = document.getElementById('btn-notif-bell');
    var panel = document.getElementById('topbar-notif-panel');
    var wrap = document.getElementById('topbar-notif-wrap');
    var footLink = document.getElementById('topbar-notif-foot-link');
    if (!btn || !panel || !wrap) return;

    if (footLink) {
      footLink.setAttribute('href', user && user.peran === 'pemilik' ? 'laporan.html' : 'stok.html');
      footLink.textContent = user && user.peran === 'pemilik' ? 'Buka Laporan & Ringkasan' : 'Cek Stok & Booking';
    }

    if (notifState.items !== null) {
      renderNotifikasiPanel(notifState.items);
    }

    async function muatNotifRingkas() {
      if (notifState.loaded || notifState.loading) return;
      notifState.loading = true;
      try {
        var res = await global.TernakAPI.request('/dashboard.php?periode=bulan_ini');
        if (!notifState.loaded && res && res.data) {
          setNotifications(konversiPengingatKeNotif(res.data.pengingat || {}, user && user.peran));
        }
      } catch (_err) {
        // Jangan ganggu pengguna jika fetch latar belakang gagal
      } finally {
        notifState.loading = false;
      }
    }

    function tutupPanel(kembalikanFokus) {
      if (panel.hidden) return;
      panel.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (kembalikanFokus) btn.focus();
    }

    btn.addEventListener('click', function () {
      var akanBuka = panel.hidden;
      if (akanBuka) {
        var userMenu = document.getElementById('topbar-user-menu');
        var userBtn = document.getElementById('btn-user-menu');
        if (userMenu && !userMenu.hidden) {
          userMenu.hidden = true;
          if (userBtn) userBtn.setAttribute('aria-expanded', 'false');
        }
      }
      panel.hidden = !akanBuka;
      btn.setAttribute('aria-expanded', akanBuka ? 'true' : 'false');
      if (akanBuka) {
        muatNotifRingkas();
      }
    });

    document.addEventListener('click', function (event) {
      if (!panel.hidden && !wrap.contains(event.target)) {
        tutupPanel(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !panel.hidden) {
        tutupPanel(true);
      }
    });

    // Muat hitungan notifikasi di latar belakang untuk halaman selain dashboard
    global.setTimeout(function () {
      if (!notifState.loaded) {
        muatNotifRingkas();
      }
    }, 650);
  }

  var LARGE_TEXT_KEY_PREFIX = 'ternakpos_large_text_';

  function keyPreferensiTeks(peran) {
    return LARGE_TEXT_KEY_PREFIX + (peran || 'umum');
  }

  function bacaPreferensiTeksBesar(peran) {
    try {
      var raw = global.localStorage.getItem(keyPreferensiTeks(peran));
      if (raw === '1') return true;
      if (raw === '0') return false;
    } catch (_e) {
      // Abaikan bila localStorage tidak tersedia
    }
    return peran === 'pemilik';
  }

  function terapkanPreferensiTeks(user) {
    var aktif = bacaPreferensiTeksBesar(user && user.peran);
    document.body.classList.toggle('ui-large-text', aktif);
    if (user && user.peran) {
      document.body.classList.toggle('role-pemilik', user.peran === 'pemilik');
      document.body.classList.toggle('role-admin_kasir', user.peran === 'admin_kasir');
    }
    var btn = document.getElementById('btn-text-scale');
    if (btn) {
      btn.setAttribute('aria-pressed', aktif ? 'true' : 'false');
    }
    return aktif;
  }

  /**
   * Matriks menu sidebar sesuai peran yang disetujui:
   * - Pemilik: Dashboard, Monitoring Stok, Laporan, Pengguna, Pengaturan.
   * - Admin/Kasir: Dashboard, Master Operasional, Stok Ternak, Pembelian, Penjualan & Booking, Pengeluaran.
   */
  function daftarMenuPerPeran(peran) {
    if (peran === 'pemilik') {
      return [
        {
          grup: 'Pemantauan Usaha',
          items: [
            { id: 'dashboard', label: 'Ringkasan Hari Ini', href: 'dashboard.html', icon: 'dashboard', ready: true, kataKunci: 'dashboard ringkasan omzet grafik' },
            { id: 'stok', label: 'Stok & Kondisi Sapi', href: 'stok.html', icon: 'clipboard', ready: true, kataKunci: 'monitoring stok lembu ear tag kandang bobot mutasi' },
            { id: 'laporan', label: 'Laporan Keuangan & Stok', href: 'laporan.html', icon: 'chart', ready: true, kataKunci: 'laporan stok pembelian penjualan pengeluaran keuangan pdf excel' },
          ],
        },
        {
          grup: 'Pengaturan',
          items: [
            { id: 'pengguna', label: 'Akun Kasir & Pemilik', href: 'pengguna.html', icon: 'users', ready: true, kataKunci: 'manajemen pengguna akun kasir pemilik hak akses' },
            { id: 'pengaturan', label: 'Info Usaha & Batas Stok', href: 'pengaturan.html', icon: 'settings', ready: true, kataKunci: 'pengaturan sistem ambang stok usaha kop' },
          ],
        },
      ];
    }

    return [
      {
        grup: 'Transaksi & Kandang',
        items: [
          { id: 'dashboard', label: 'Dashboard', href: 'dashboard.html', icon: 'dashboard', ready: true, kataKunci: 'ringkasan beranda' },
          { id: 'penjualan', label: 'Beli Langsung & Booking', href: 'penjualan.html', icon: 'cartOut', ready: true, kataKunci: 'penjualan dp booking beli langsung pelunasan faktur kwitansi surat jalan' },
          { id: 'stok', label: 'Stok & Kondisi Sapi', href: 'stok.html', icon: 'clipboard', ready: true, kataKunci: 'katalog stok lembu ear tag bobot mutasi foto' },
          { id: 'pembelian', label: 'Pembelian Sapi Masuk', href: 'pembelian.html', icon: 'cartIn', ready: true, kataKunci: 'ternak masuk nota pembelian' },
          { id: 'pengeluaran', label: 'Biaya Operasional', href: 'pengeluaran.html', icon: 'wallet', ready: true, kataKunci: 'pengeluaran pakan obat kandang' },
        ],
      },
      {
        grup: 'Data Master',
        items: [
          { id: 'ras', label: 'Jenis & Ras Sapi', href: 'master-ras.html', icon: 'tag', ready: true, kataKunci: 'limousin simental brahman bali po harga' },
          { id: 'kandang', label: 'Kandang / Blok', href: 'master-kandang.html', icon: 'home', ready: true, kataKunci: 'lokasi kapasitas karantina' },
          { id: 'pemasok', label: 'Pemasok', href: 'master-pemasok.html', icon: 'truck', ready: true, kataKunci: 'peternak mitra supplier' },
          { id: 'pelanggan', label: 'Pelanggan / Pembeli', href: 'master-pelanggan.html', icon: 'users', ready: true, kataKunci: 'pembeli kurban pedagang daging' },
        ],
      },
    ];
  }

  function pasangMenuAkun() {
    var wrap = document.getElementById('topbar-user-wrap');
    var btn = document.getElementById('btn-user-menu');
    var menu = document.getElementById('topbar-user-menu');
    if (!wrap || !btn || !menu) return;

    function tutupMenu(kembalikanFokus) {
      if (menu.hidden) return;
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (kembalikanFokus) btn.focus();
    }

    btn.addEventListener('click', function () {
      var akanBuka = menu.hidden;
      if (akanBuka) {
        var notifPanel = document.getElementById('topbar-notif-panel');
        var notifBtn = document.getElementById('btn-notif-bell');
        if (notifPanel && !notifPanel.hidden) {
          notifPanel.hidden = true;
          if (notifBtn) notifBtn.setAttribute('aria-expanded', 'false');
        }
      }
      menu.hidden = !akanBuka;
      btn.setAttribute('aria-expanded', akanBuka ? 'true' : 'false');
    });

    document.addEventListener('click', function (event) {
      if (!menu.hidden && !wrap.contains(event.target)) {
        tutupMenu(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !menu.hidden) {
        tutupMenu(true);
      }
    });
  }

  function buatInisial(nama) {
    var bagian = String(nama || 'U').trim().split(/\s+/);
    if (bagian.length === 1) {
      return bagian[0].slice(0, 2).toUpperCase();
    }
    return (bagian[0].charAt(0) + bagian[bagian.length - 1].charAt(0)).toUpperCase();
  }

  function renderNavHtml(user, activeMenu) {
    var esc = global.TernakAPI.escapeHtml;
    var grupDaftar = daftarMenuPerPeran(user.peran);

    return grupDaftar.map(function (grup) {
      var listHtml = grup.items.map(function (item) {
        var isActive = item.id === activeMenu;
        var ikonSvg = ICONS[item.icon] || '';

        if (item.ready) {
          var cls = 'nav-link' + (isActive ? ' is-active' : '');
          var ariaCurrent = isActive ? ' aria-current="page"' : '';
          return (
            '<li>' +
              '<a class="' + cls + '" href="' + esc(item.href) + '"' + ariaCurrent + '>' +
                '<span class="nav-link-main">' + ikonSvg + '<span>' + esc(item.label) + '</span></span>' +
              '</a>' +
            '</li>'
          );
        }

        return (
          '<li>' +
            '<span class="nav-link is-upcoming" aria-disabled="true" title="Tersedia pada ' + esc(item.tahap) + '">' +
              '<span class="nav-link-main">' + ikonSvg + '<span>' + esc(item.label) + '</span></span>' +
              '<span class="nav-tag">' + esc(item.tahap) + '</span>' +
            '</span>' +
          '</li>'
        );
      }).join('');

      return (
        '<div class="nav-group">' +
          '<div class="nav-group-label">' + esc(grup.grup) + '</div>' +
          '<ul class="nav-list">' + listHtml + '</ul>' +
        '</div>'
      );
    }).join('');
  }

  /**
   * Pencarian cepat menu & halaman yang aktif untuk peran saat ini (Ctrl+K).
   */
  function pasangQuickSearch(user) {
    var input = document.getElementById('topbar-quick-search');
    var resultsBox = document.getElementById('topbar-search-results');
    if (!input || !resultsBox) return;

    var esc = global.TernakAPI.escapeHtml;
    var semuaItem = [];
    daftarMenuPerPeran(user.peran).forEach(function (g) {
      g.items.forEach(function (it) {
        if (it.ready) {
          semuaItem.push({
            label: it.label,
            grup: g.grup,
            href: it.href,
            teksCari: (it.label + ' ' + g.grup + ' ' + (it.kataKunci || '')).toLowerCase(),
          });
        }
      });
    });

    function tutupHasil() {
      resultsBox.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }

    function renderHasil(query) {
      var q = String(query || '').trim().toLowerCase();
      var cocok = q === ''
        ? semuaItem
        : semuaItem.filter(function (item) { return item.teksCari.indexOf(q) !== -1; });

      if (cocok.length === 0) {
        resultsBox.innerHTML = '<div class="search-result-empty">Tidak ada halaman yang cocok dengan "' + esc(query) + '".</div>';
      } else {
        resultsBox.innerHTML = cocok.map(function (item) {
          return (
            '<a class="search-result-item" href="' + esc(item.href) + '">' +
              '<span>' + esc(item.label) + '</span>' +
              '<span class="search-result-meta">' + esc(item.grup) + '</span>' +
            '</a>'
          );
        }).join('');
      }

      resultsBox.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }

    input.addEventListener('focus', function () {
      renderHasil(input.value);
    });

    input.addEventListener('input', function () {
      renderHasil(input.value);
    });

    input.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        tutupHasil();
        input.blur();
      } else if (event.key === 'Enter') {
        var firstLink = resultsBox.querySelector('a.search-result-item');
        if (firstLink) {
          event.preventDefault();
          global.location.href = firstLink.getAttribute('href');
        }
      }
    });

    document.addEventListener('click', function (event) {
      if (!event.target.closest('.topbar-search')) {
        tutupHasil();
      }
    });

    document.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        input.focus();
        input.select();
      }
    });
  }

  function pasangKontrolDrawer(sidebar, backdrop, openBtn, closeBtn, workspace) {
    var mqMobile = global.matchMedia('(max-width: 1023.98px)');
    var sedangTerbuka = false;

    function sinkronAtributMode() {
      if (mqMobile.matches) {
        sidebar.setAttribute('role', 'dialog');
        sidebar.setAttribute('aria-label', 'Menu navigasi utama');
        if (!sedangTerbuka) {
          sidebar.removeAttribute('aria-modal');
          workspace.inert = false;
        }
      } else {
        sedangTerbuka = false;
        sidebar.classList.remove('is-open');
        backdrop.classList.remove('is-open');
        sidebar.removeAttribute('role');
        sidebar.removeAttribute('aria-modal');
        workspace.inert = false;
        openBtn.setAttribute('aria-expanded', 'false');
      }
    }

    function bukaDrawer() {
      if (!mqMobile.matches) return;
      sedangTerbuka = true;
      sidebar.classList.add('is-open');
      backdrop.classList.add('is-open');
      sidebar.setAttribute('aria-modal', 'true');
      workspace.inert = true;
      openBtn.setAttribute('aria-expanded', 'true');
      closeBtn.focus({ preventScroll: true });
    }

    function tutupDrawer(kembalikanFokus) {
      if (!sedangTerbuka) return;
      sedangTerbuka = false;
      sidebar.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      sidebar.removeAttribute('aria-modal');
      workspace.inert = false;
      openBtn.setAttribute('aria-expanded', 'false');
      if (kembalikanFokus) {
        openBtn.focus();
      }
    }

    openBtn.addEventListener('click', bukaDrawer);
    closeBtn.addEventListener('click', function () {
      tutupDrawer(true);
    });
    backdrop.addEventListener('click', function () {
      tutupDrawer(true);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && sedangTerbuka) {
        tutupDrawer(true);
      }
    });

    if (typeof mqMobile.addEventListener === 'function') {
      mqMobile.addEventListener('change', sinkronAtributMode);
    }
    sinkronAtributMode();
  }

  function renderShellMarkup(shell, user, activeMenu, pageTitle, allowedRoles, kontenAwal) {
    var esc = global.TernakAPI.escapeHtml;
    var resolvedTitle = typeof pageTitle === 'function' ? pageTitle(user) : (pageTitle || 'Dashboard');
    var labelPeran = LABEL_PERAN[user.peran] || user.peran;
    var inisial = buatInisial(user.nama_lengkap);
    var logoSrc = global.TernakAPI.PUBLIC_BASE + '/assets/img/logo-harahap.jpg';

    shell.innerHTML =
      '<a class="skip-link" href="#main-content">Lewati ke konten utama</a>' +
      '<div class="sidebar-backdrop" id="sidebar-backdrop"></div>' +
      '<aside class="sidebar" id="app-sidebar" aria-label="Navigasi utama">' +
        '<div class="sidebar-header">' +
          '<div class="brand-lockup">' +
            '<span class="brand-logo-frame">' +
              '<img class="brand-logo-img" src="' + esc(logoSrc) + '" alt="Logo Peternakan Lembu Harahap Simataniari" width="42" height="42">' +
            '</span>' +
            '<div>' +
              '<div class="brand-name">Harahap Simataniari</div>' +
              '<div class="brand-sub">Peternakan Lembu</div>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="sidebar-close-btn" id="sidebar-close-btn" aria-label="Tutup menu navigasi">' +
            ICONS.close +
          '</button>' +
        '</div>' +
        '<nav class="sidebar-nav" aria-label="Menu aplikasi">' +
          renderNavHtml(user, activeMenu) +
        '</nav>' +
        '<div class="sidebar-footer">' +
          '<div class="sidebar-brand-card">' +
            '<span class="sidebar-brand-badge" aria-hidden="true">' + ICONS.home + '</span>' +
            '<strong class="sidebar-brand-title">Peternakan Lembu Harahap Simataniari</strong>' +
            '<span class="sidebar-brand-tagline">Bersama Membangun Peternakan Modern</span>' +
          '</div>' +
        '</div>' +
      '</aside>' +
      '<div class="app-workspace" id="app-workspace">' +
        '<header class="topbar">' +
          '<div class="topbar-left">' +
            '<button type="button" class="menu-toggle-btn" id="menu-toggle-btn" aria-label="Buka menu navigasi" aria-expanded="false" aria-controls="app-sidebar">' +
              ICONS.menu +
              '<span class="menu-toggle-label">Menu</span>' +
            '</button>' +
            '<h1 class="page-title">' + esc(resolvedTitle) + '</h1>' +
          '</div>' +
          '<div class="topbar-search">' +
            '<label class="sr-only" for="topbar-quick-search">Lompat cepat ke halaman</label>' +
            '<span class="topbar-search-icon" aria-hidden="true">' + ICONS.search + '</span>' +
            '<input type="search" id="topbar-quick-search" class="topbar-search-input" placeholder="Buka menu atau modul..." autocomplete="off" aria-expanded="false" aria-controls="topbar-search-results">' +
            '<span class="topbar-shortcut" aria-hidden="true">Ctrl + K</span>' +
            '<div id="topbar-search-results" class="topbar-search-results" hidden></div>' +
          '</div>' +
          '<div class="topbar-right">' +
            '<button type="button" class="topbar-text-toggle" id="btn-text-scale" aria-pressed="false" title="Perbesar ukuran huruf agar lebih mudah dibaca">' +
              ICONS.textSize +
              '<span class="topbar-text-toggle-label">Teks Besar</span>' +
            '</button>' +
            '<div class="topbar-notif-wrap" id="topbar-notif-wrap">' +
              '<button type="button" class="topbar-notif-btn" id="btn-notif-bell" aria-label="Pengingat dan notifikasi operasional" aria-expanded="false" aria-controls="topbar-notif-panel">' +
                ICONS.bell +
                '<span class="topbar-notif-badge" id="topbar-notif-count" hidden>0</span>' +
              '</button>' +
              '<div class="topbar-notif-panel" id="topbar-notif-panel" role="region" aria-label="Daftar pengingat operasional" hidden>' +
                '<div class="topbar-notif-head">' +
                  '<span>Pengingat Operasional</span>' +
                  '<span class="td-meta" id="topbar-notif-sub">Memuat...</span>' +
                '</div>' +
                '<ul class="topbar-notif-list" id="topbar-notif-list">' +
                  '<li class="topbar-notif-item"><div><strong>Memuat pengingat...</strong><span>Mengambil data stok dan booking terkini.</span></div></li>' +
                '</ul>' +
                '<div class="topbar-notif-foot">' +
                  '<a class="btn btn-tonal btn-sm" id="topbar-notif-foot-link" href="stok.html">Lihat Stok &amp; Booking</a>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="topbar-user-wrap" id="topbar-user-wrap">' +
              '<button type="button" class="topbar-user-btn" id="btn-user-menu" aria-haspopup="menu" aria-expanded="false" aria-controls="topbar-user-menu">' +
                '<span class="topbar-user-avatar" aria-hidden="true">' + esc(inisial) + '</span>' +
                '<span class="topbar-user-info">' +
                  '<span class="topbar-user-name">' + esc(user.nama_lengkap) + '</span>' +
                  '<span class="topbar-user-role">' + esc(labelPeran) + '</span>' +
                '</span>' +
                '<span class="topbar-user-chevron" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
              '</button>' +
              '<div class="topbar-user-menu" id="topbar-user-menu" role="menu" aria-label="Menu akun pengguna" hidden>' +
                '<div class="topbar-user-menu-head">' +
                  '<strong>' + esc(user.nama_lengkap) + '</strong>' +
                  '<span>' + esc(labelPeran) + (user.username ? ' · @' + esc(user.username) : '') + '</span>' +
                '</div>' +
                '<div class="topbar-user-menu-body">' +
                  (user.peran === 'pemilik'
                    ? '<a class="topbar-user-menu-item" role="menuitem" href="pengaturan.html">' + ICONS.settings + '<span>Info Usaha &amp; Batas Stok</span></a>' +
                      '<a class="topbar-user-menu-item" role="menuitem" href="pengguna.html">' + ICONS.users + '<span>Akun Kasir &amp; Pemilik</span></a>'
                    : '<a class="topbar-user-menu-item" role="menuitem" href="dashboard.html">' + ICONS.dashboard + '<span>Ringkasan Dashboard</span></a>') +
                '</div>' +
                '<div class="topbar-user-menu-foot">' +
                  '<button type="button" class="topbar-user-menu-item is-danger" role="menuitem" id="btn-logout">' +
                    ICONS.logout +
                    '<span>Keluar dari Aplikasi</span>' +
                  '</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</header>' +
        '<main class="main-content" id="main-content" tabindex="-1"></main>' +
      '</div>';

    var mainEl = document.getElementById('main-content');
    if (allowedRoles && allowedRoles.indexOf(user.peran) === -1) {
      mainEl.innerHTML =
        '<section class="card">' +
          '<div class="card-body empty-state">' +
            '<h2>Akses tidak tersedia</h2>' +
            '<p>Peran akun Anda (' + esc(labelPeran) + ') tidak memiliki izin membuka halaman ini.</p>' +
            '<a class="btn btn-primary" href="dashboard.html">Kembali ke Dashboard</a>' +
          '</div>' +
        '</section>';
    } else {
      mainEl.innerHTML = kontenAwal;
    }

    pulihkanScrollSidebar();
    terapkanPreferensiTeks(user);
  }

  function ikatInteraksiShell(user) {
    var sidebarNav = document.querySelector('#app-sidebar .sidebar-nav');
    if (sidebarNav) {
      sidebarNav.addEventListener('scroll', simpanScrollSidebar, { passive: true });
      sidebarNav.addEventListener('click', function (event) {
        if (event.target.closest('a.nav-link')) {
          simpanScrollSidebar();
        }
      });
    }
    if (!sidebarPagehideBound) {
      sidebarPagehideBound = true;
      global.addEventListener('pagehide', simpanScrollSidebar);
    }

    pasangKontrolDrawer(
      document.getElementById('app-sidebar'),
      document.getElementById('sidebar-backdrop'),
      document.getElementById('menu-toggle-btn'),
      document.getElementById('sidebar-close-btn'),
      document.getElementById('app-workspace')
    );

    pasangQuickSearch(user);
    pasangPanelNotifikasi(user);
    pasangMenuAkun();

    var btnTextScale = document.getElementById('btn-text-scale');
    if (btnTextScale) {
      btnTextScale.addEventListener('click', function () {
        var sekarang = document.body.classList.contains('ui-large-text');
        var baru = !sekarang;
        try {
          global.localStorage.setItem(keyPreferensiTeks(user && user.peran), baru ? '1' : '0');
        } catch (_e) {
          // Abaikan bila storage tidak tersedia
        }
        terapkanPreferensiTeks(user);
      });
    }

    var btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
      btnLogout.addEventListener('click', async function () {
        btnLogout.disabled = true;
        btnLogout.textContent = 'Keluar...';
        hapusScrollSidebar();
        try {
          await global.TernakAPI.logout();
        } catch (_logoutErr) {
          // Tetap arahkan ke halaman login bila sesi sudah habis
        }
        global.location.replace(global.TernakAPI.PUBLIC_BASE + '/login.html?alasan=keluar');
      });
    }
  }

  /**
   * Menginisialisasi layout aplikasi pada halaman terautentikasi.
   * Merender shell secara instan dari cache UI sessionStorage saat berpindah halaman
   * sambil tetap memverifikasi sesi resmi & CSRF token ke server.
   */
  async function init(options) {
    var opts = options || {};
    var activeMenu = opts.activeMenu || 'dashboard';
    var pageTitle = opts.pageTitle || 'Dashboard';
    var allowedRoles = Array.isArray(opts.allowedRoles) ? opts.allowedRoles : null;

    var shell = document.getElementById('app-shell');
    var pageContentNode = document.getElementById('page-content');
    var kontenAwal = pageContentNode ? pageContentNode.innerHTML : '';

    var cachedUser = typeof global.TernakAPI.getCachedUser === 'function'
      ? global.TernakAPI.getCachedUser()
      : null;
    var sudahRenderOptimis = false;
    var loadingTimer = null;

    if (shell) {
      if (cachedUser) {
        renderShellMarkup(shell, cachedUser, activeMenu, pageTitle, allowedRoles, kontenAwal);
        sudahRenderOptimis = true;
      } else {
        shell.innerHTML = '';
        loadingTimer = global.setTimeout(function () {
          if (!sudahRenderOptimis) {
            shell.innerHTML =
              '<div class="page-loading" role="status" aria-live="polite" style="grid-column: 1 / -1;">' +
                '<span class="btn-spinner" aria-hidden="true"></span>' +
                '<p>Memeriksa sesi masuk...</p>' +
              '</div>';
          }
        }, 180);
      }
    }

    var res;
    try {
      res = await global.TernakAPI.me();
    } catch (_err) {
      if (loadingTimer) {
        global.clearTimeout(loadingTimer);
      }
      return null;
    }

    if (loadingTimer) {
      global.clearTimeout(loadingTimer);
    }

    var user = res.data;
    var perluRenderUlang = !sudahRenderOptimis
      || !cachedUser
      || String(cachedUser.id) !== String(user.id)
      || cachedUser.peran !== user.peran
      || cachedUser.nama_lengkap !== user.nama_lengkap;

    if (shell) {
      if (perluRenderUlang) {
        renderShellMarkup(shell, user, activeMenu, pageTitle, allowedRoles, kontenAwal);
      }
      ikatInteraksiShell(user);
    }

    return user;
  }

  function renderTableState(tbodyEl, colSpan, jenis, pesan, onRetry) {
    if (!tbodyEl) return;
    var esc = global.TernakAPI.escapeHtml;

    if (jenis === 'loading') {
      tbodyEl.innerHTML =
        '<tr><td class="table-state-cell" colspan="' + colSpan + '">' +
          '<div class="table-state-wrap" role="status" aria-live="polite">' +
            '<span class="btn-spinner" aria-hidden="true"></span>' +
            '<span>' + esc(pesan || 'Memuat data...') + '</span>' +
          '</div>' +
        '</td></tr>';
      return;
    }

    if (jenis === 'error') {
      tbodyEl.innerHTML =
        '<tr><td class="table-state-cell" colspan="' + colSpan + '">' +
          '<div class="table-state-wrap" role="alert">' +
            '<span>' + esc(pesan || 'Gagal memuat data.') + '</span>' +
            (onRetry ? '<button type="button" class="btn btn-secondary btn-sm" id="tp-retry-btn">Muat Ulang</button>' : '') +
          '</div>' +
        '</td></tr>';
      if (onRetry) {
        var retryBtn = tbodyEl.querySelector('#tp-retry-btn');
        if (retryBtn) {
          retryBtn.addEventListener('click', onRetry);
        }
      }
      return;
    }

    tbodyEl.innerHTML =
      '<tr><td class="table-state-cell" colspan="' + colSpan + '">' +
        '<div class="table-state-wrap">' +
          '<span>' + esc(pesan || 'Belum ada data.') + '</span>' +
        '</div>' +
      '</td></tr>';
  }

  function bindDialog(dialogEl) {
    if (!dialogEl || dialogEl.dataset.bound === '1') return;
    dialogEl.dataset.bound = '1';

    var triggerEl = null;

    dialogEl.addEventListener('click', function (event) {
      if (event.target === dialogEl) {
        dialogEl.close();
      }
    });

    dialogEl.addEventListener('close', function () {
      if (triggerEl && typeof triggerEl.focus === 'function') {
        triggerEl.focus();
      }
      triggerEl = null;
    });

    var closeButtons = dialogEl.querySelectorAll('[data-dialog-close]');
    closeButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        dialogEl.close();
      });
    });

    dialogEl._setTrigger = function (el) {
      triggerEl = el || document.activeElement;
    };
  }

  function openDialog(dialogEl, triggerEl) {
    if (!dialogEl) return;
    bindDialog(dialogEl);
    dialogEl._setTrigger(triggerEl);
    dialogEl.showModal();
  }

  function confirmDialog(opsi) {
    var cfg = opsi || {};
    var esc = global.TernakAPI.escapeHtml;
    var dialog = document.getElementById('tp-confirm-dialog');

    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'tp-confirm-dialog';
      dialog.className = 'tp-dialog tp-dialog-sm';
      dialog.setAttribute('aria-labelledby', 'tp-confirm-title');
      dialog.innerHTML =
        '<div class="tp-dialog-shell">' +
          '<div class="tp-dialog-header">' +
            '<h2 id="tp-confirm-title" class="tp-dialog-title"></h2>' +
            '<button type="button" class="tp-dialog-close" data-dialog-close aria-label="Tutup konfirmasi">' + ICONS.x + '</button>' +
          '</div>' +
          '<div class="tp-dialog-body">' +
            '<p id="tp-confirm-message"></p>' +
          '</div>' +
          '<div class="tp-dialog-footer">' +
            '<button type="button" class="btn btn-secondary" data-dialog-close id="tp-confirm-cancel">Batal</button>' +
            '<button type="button" class="btn btn-primary" id="tp-confirm-ok">Ya, Lanjutkan</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(dialog);
      bindDialog(dialog);
    }

    dialog.querySelector('#tp-confirm-title').textContent = cfg.judul || 'Konfirmasi Tindakan';
    dialog.querySelector('#tp-confirm-message').innerHTML = esc(cfg.pesan || 'Lanjutkan tindakan ini?');

    var okBtn = dialog.querySelector('#tp-confirm-ok');
    okBtn.textContent = cfg.labelSetuju || 'Ya, Lanjutkan';
    okBtn.className = 'btn ' + (cfg.bahaya ? 'btn-danger' : 'btn-primary');

    return new Promise(function (resolve) {
      var selesai = false;

      function onOk() {
        selesai = true;
        cleanup();
        dialog.close();
        resolve(true);
      }

      function onClose() {
        cleanup();
        if (!selesai) {
          resolve(false);
        }
      }

      function cleanup() {
        okBtn.removeEventListener('click', onOk);
        dialog.removeEventListener('close', onClose);
      }

      okBtn.addEventListener('click', onOk);
      dialog.addEventListener('close', onClose);
      openDialog(dialog, cfg.triggerEl);
    });
  }

  global.TernakLayout = {
    init: init,
    LABEL_PERAN: LABEL_PERAN,
    ICONS: ICONS,
    renderTableState: renderTableState,
    bindDialog: bindDialog,
    openDialog: openDialog,
    confirmDialog: confirmDialog,
    setNotifications: setNotifications,
    konversiPengingatKeNotif: konversiPengingatKeNotif,
  };
})(window);
