/*
 * app.js
 * ---------------------------------------------------------------
 * Arayüz katmanı: yönlendirme, ekranlar, form ve modal pencereler.
 * Veri işlemleri için Records, Search ve Backup modüllerini kullanır;
 * LocalStorage'a doğrudan erişmez.
 */
(function () {
  'use strict';

  var icerik = document.getElementById('icerik');
  var modalKok = document.getElementById('modalKok');
  var bildirimKok = document.getElementById('bildirimKok');

  // =================================================================
  // Yardımcılar
  // =================================================================
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }

  function ikiHane(n) { return (n < 10 ? '0' : '') + n; }

  function tarihGoster(iso) {
    if (!iso) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) { var p = iso.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
    var t = new Date(iso);
    if (isNaN(t.getTime())) return '';
    return ikiHane(t.getDate()) + '.' + ikiHane(t.getMonth() + 1) + '.' + t.getFullYear();
  }

  function tarihSaatGoster(iso) {
    var t = new Date(iso);
    if (!iso || isNaN(t.getTime())) return '';
    return tarihGoster(iso) + ' ' + ikiHane(t.getHours()) + ':' + ikiHane(t.getMinutes());
  }

  function gunFarki(iso) {
    var t = new Date(iso);
    if (!iso || isNaN(t.getTime())) return null;
    return Math.floor((Date.now() - t.getTime()) / 86400000);
  }

  function goreceTarih(iso) {
    var g = gunFarki(iso);
    if (g === null) return 'hiç alınmadı';
    if (g <= 0) return 'bugün';
    if (g === 1) return 'dün';
    return g + ' gün önce';
  }

  function kisalt(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function sayiBicim(n) { return Number(n).toLocaleString('tr-TR'); }

  function boyutBicim(b) {
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1).replace('.', ',') + ' KB';
    return (b / 1024 / 1024).toFixed(2).replace('.', ',') + ' MB';
  }

  function geciktir(fn, ms) {
    var z;
    return function () {
      var a = arguments, t = this;
      clearTimeout(z);
      z = setTimeout(function () { fn.apply(t, a); }, ms);
    };
  }

  /** Geniş ekran mı? (Mobilde klavye/seçim listesi kendiliğinden açılmasın.) */
  function masaustu() { return window.innerWidth > 900; }

  function konumMetni(k) {
    if (!Records.arsivMi(k)) return 'Arşiv dışı: ' + k.konumAdi;
    return 'Oda ' + k.odaNo + ' · Dolap ' + k.dolapNo + ' · Raf ' + k.rafNo + ' · Sıra ' + k.klasorNo;
  }

  /** Klasörün fiziksel arşiv ekranındaki yeri (raf ya da arşiv dışı konum) */
  function rafAdresi(k, vurgu) {
    var v = vurgu ? '&vurgu=' + encodeURIComponent(k.id) : '';
    if (!Records.arsivMi(k)) return '#/fiziksel?konum=' + encodeURIComponent(k.konumAdi) + v;
    return '#/fiziksel?oda=' + k.odaNo + '&dolap=' + k.dolapNo + '&raf=' + k.rafNo + v;
  }

  var IKON = {
    ara: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>',
    arti: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    indir: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 17v3h16v-3"/></svg>',
    yukle: '<svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M4 17v3h16v-3"/></svg>',
    kapat: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    raf: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 9h16M4 15h16M10 6h4M10 12h4M10 18h4"/></svg>',
    filtre: '<svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>',
    bayrak: '<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>'
  };

  // =================================================================
  // Bildirim
  // =================================================================
  function bildir(mesaj, tur, sure) {
    var el = document.createElement('div');
    el.className = 'bildirim ' + (tur || 'bilgi');
    el.textContent = mesaj;
    bildirimKok.appendChild(el);
    setTimeout(function () { el.remove(); }, sure || (tur === 'hata' ? 6000 : 3500));
  }

  // =================================================================
  // Kopyalama (internet ve izin gerektirmeyen yedek yöntemle)
  // =================================================================
  function eskiYontemleKopyala(metin) {
    var ta = document.createElement('textarea');
    ta.value = metin;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function kopyala(metin) {
    function tamam() { bildir(metin + ' panoya kopyalandı.', 'basari', 2000); }
    function basarisiz() { bildir('Kopyalanamadı. Numarayı elle seçip kopyalayın: ' + metin, 'hata'); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(metin).then(tamam, function () {
        if (eskiYontemleKopyala(metin)) tamam(); else basarisiz();
      });
    } else if (eskiYontemleKopyala(metin)) {
      tamam();
    } else {
      basarisiz();
    }
  }

  // =================================================================
  // Modal pencereler
  // =================================================================
  var modalYigini = [];

  /**
   * opts: { baslik, govde (html), butonlar:[{metin, deger, sinif}], genis, dogrula(deger, kok), acildi(kok) }
   * Promise: tıklanan butonun değeri (kapatılırsa null)
   */
  function modalAc(opts) {
    return new Promise(function (resolve) {
      var butonlar = opts.butonlar || [];
      var ortu = document.createElement('div');
      ortu.className = 'modal-ortu';
      ortu.innerHTML =
        '<div class="modal' + (opts.genis ? ' genis' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.baslik) + '">' +
        '<div class="modal-baslik"><h2>' + esc(opts.baslik) + '</h2>' +
        '<button type="button" class="modal-kapat" data-modal-deger="__kapat" aria-label="Kapat">' + IKON.kapat + '</button></div>' +
        '<div class="modal-govde">' + opts.govde + '</div>' +
        (butonlar.length ? '<div class="modal-alt">' + butonlar.map(function (b) {
          return '<button type="button" class="dugme ' + (b.sinif || '') + '" data-modal-deger="' + esc(b.deger) + '">' + esc(b.metin) + '</button>';
        }).join('') + '</div>' : '') +
        '</div>';

      var kayit = { ortu: ortu, kapandi: false };
      kayit.kapat = function (deger) {
        if (kayit.kapandi) return;
        kayit.kapandi = true;
        ortu.remove();
        var i = modalYigini.indexOf(kayit);
        if (i !== -1) modalYigini.splice(i, 1);
        resolve(deger);
      };

      ortu.addEventListener('click', function (e) {
        var b = e.target.closest('[data-modal-deger]');
        if (!b) return;
        var d = b.getAttribute('data-modal-deger');
        if (d === '__kapat') { kayit.kapat(null); return; }
        if (opts.dogrula && !opts.dogrula(d, ortu)) return;
        kayit.kapat(d);
      });

      // Giriş alanında Enter → ana (son) buton
      ortu.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT' && butonlar.length) {
          e.preventDefault();
          var son = ortu.querySelector('.modal-alt .dugme:last-child');
          if (son) son.click();
        }
      });

      modalKok.appendChild(ortu);
      modalYigini.push(kayit);
      if (opts.acildi) opts.acildi(ortu, kayit.kapat);
      var odak = ortu.querySelector('.modal-govde input, .modal-govde select') || ortu.querySelector('.modal-alt .dugme:last-child') || ortu.querySelector('.modal-kapat');
      if (odak) setTimeout(function () { odak.focus(); }, 0);
    });
  }

  function tumModallariKapat() {
    modalYigini.slice().forEach(function (m) { m.kapat(null); });
  }

  /** Onay penceresi. yaziliOnay verilirse kullanıcının o metni yazması gerekir. */
  function onay(baslik, mesajHtml, secenek) {
    secenek = secenek || {};
    var govde = mesajHtml;
    if (secenek.yaziliOnay) {
      govde += '<div class="alan" style="margin-top:14px"><label for="yaziliOnay">Onaylamak için <b>' + esc(secenek.yaziliOnay) +
        '</b> yazın</label><input class="girdi" id="yaziliOnay" autocomplete="off">' +
        '<div class="alan-hata gizli" id="yaziliOnayHata">Yazdığınız metin eşleşmiyor.</div></div>';
    }
    return modalAc({
      baslik: baslik,
      govde: govde,
      butonlar: [
        { metin: 'Vazgeç', deger: 'hayir' },
        { metin: secenek.onayMetni || 'Onayla', deger: 'evet', sinif: secenek.tehlikeli ? 'tehlike-dolu' : 'ana' }
      ],
      dogrula: function (d, kok) {
        if (d !== 'evet' || !secenek.yaziliOnay) return true;
        var deger = $('#yaziliOnay', kok).value.trim().toLocaleUpperCase('tr-TR');
        if (deger === secenek.yaziliOnay.toLocaleUpperCase('tr-TR')) return true;
        $('#yaziliOnayHata', kok).classList.remove('gizli');
        return false;
      }
    }).then(function (d) { return d === 'evet'; });
  }

  /**
   * Tek alanlı giriş penceresi. kaydet(deger) hata fırlatırsa pencere açık kalır ve hata gösterilir.
   * Promise: kaydet'in dönüş değeri (vazgeçilirse null)
   */
  function girdiIste(o) {
    var sonuc = null;
    return modalAc({
      baslik: o.baslik,
      govde: (o.aciklama ? '<p class="kucuk-metin">' + o.aciklama + '</p>' : '') +
        '<div class="alan"><label for="modalGirdi">' + esc(o.etiket) + '</label>' +
        '<input class="girdi" id="modalGirdi" maxlength="150" autocomplete="off" value="' + esc(o.varsayilan || '') + '">' +
        '<div class="alan-hata gizli" id="modalGirdiHata"></div></div>',
      butonlar: [{ metin: 'Vazgeç', deger: 'hayir' }, { metin: o.dugme || 'Kaydet', deger: 'evet', sinif: 'ana' }],
      acildi: function (kok) { var i = $('#modalGirdi', kok); setTimeout(function () { i.select(); }, 10); },
      dogrula: function (d, kok) {
        if (d !== 'evet') return true;
        try {
          sonuc = o.kaydet($('#modalGirdi', kok).value);
          return true;
        } catch (e) {
          var h = $('#modalGirdiHata', kok);
          h.textContent = e.message;
          h.classList.remove('gizli');
          $('#modalGirdi', kok).focus();
          return false;
        }
      }
    }).then(function (d) { return d === 'evet' ? sonuc : null; });
  }

  // =================================================================
  // Yönlendirme
  // =================================================================
  var aktifRota = '';
  var oncekiRota = '';
  var GORUNUMLER = {};

  function rotaCoz() {
    var h = location.hash.replace(/^#\/?/, '');
    var parca = h.split('?');
    var p = {};
    if (parca[1]) {
      parca[1].split('&').forEach(function (cift) {
        var i = cift.indexOf('=');
        var a = decodeURIComponent(i === -1 ? cift : cift.slice(0, i));
        var b = i === -1 ? '' : decodeURIComponent(cift.slice(i + 1).replace(/\+/g, ' '));
        if (a) p[a] = b;
      });
    }
    return { ad: parca[0] || 'panel', p: p };
  }

  function yonlendir() {
    var r = rotaCoz();
    var gorunum = GORUNUMLER[r.ad] || GORUNUMLER.panel;
    tumModallariKapat();
    menuKapat();
    if (location.hash !== aktifRota) { oncekiRota = aktifRota; aktifRota = location.hash; }
    var menuAdi = r.ad === 'duzenle' ? '' : r.ad;
    $$('.menu a, .alt-menu a').forEach(function (a) { a.classList.toggle('aktif', a.getAttribute('data-rota') === menuAdi); });
    try {
      gorunum(r.p);
    } catch (e) {
      console.error(e);
      icerik.innerHTML = '<div class="hata-kutusu"><b>Ekran yüklenirken bir hata oluştu.</b><br>' + esc(e.message) + '</div>';
    }
    yanAltGuncelle();
    secimCubuguGuncelle();
    window.scrollTo(0, 0);
  }

  function git(yol) {
    var h = '#/' + yol;
    if (location.hash === h) yonlendir(); else location.hash = h;
  }

  /** Geçerli ekranı (durumu koruyarak) yeniden çizer. */
  function yenidenCiz() {
    var r = rotaCoz();
    if (r.ad === 'duzenle' && !Records.klasor(r.p.id)) { git('liste'); return; }
    var y = window.scrollY;
    tumModallariKapat();
    (GORUNUMLER[r.ad] || GORUNUMLER.panel)(r.p);
    yanAltGuncelle();
    window.scrollTo(0, y);
  }

  function geriDon() {
    if (oncekiRota && !/^#\/(yeni|duzenle)/.test(oncekiRota)) location.hash = oncekiRota;
    else git('liste');
  }

  // Mobil menü
  function menuKapat() {
    $('#yanMenu').classList.remove('acik');
    $('#menuOrtu').classList.remove('acik');
  }
  $('#menuDugme').addEventListener('click', function () {
    $('#yanMenu').classList.toggle('acik');
    $('#menuOrtu').classList.toggle('acik');
  });
  $('#menuOrtu').addEventListener('click', menuKapat);
  $('#altMenuDugme').addEventListener('click', function () {
    $('#yanMenu').classList.add('acik');
    $('#menuOrtu').classList.add('acik');
  });

  function yanAltGuncelle() {
    var v = Storage.veri();
    $('#yanAlt').innerHTML =
      '<div>' + sayiBicim(v.klasorler.length) + ' klasör kayıtlı</div>' +
      '<div>Son yedek: ' + esc(goreceTarih(v.ayarlar.sonYedekTarihi)) + '</div>';
  }

  // =================================================================
  // Ortak bileşenler
  // =================================================================
  function secenekler(liste, secili, bosMetin) {
    return '<option value="">' + esc(bosMetin) + '</option>' + liste.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === secili ? ' selected' : '') + '>' + esc(x.ad) + '</option>';
    }).join('');
  }

  /**
   * Birbirine bağlı daire → şube → kategori seçim listelerini kurar.
   * Daire seçilmeden şube, şube seçilmeden kategori seçilemez.
   */
  function orgSecimleriKur(dS, sS, cS, deger, bosMetinler, degisti) {
    deger = deger || {};
    var bm = bosMetinler || ['Tümü', 'Tümü', 'Tümü'];
    function subeDoldur(secili) {
      var dId = dS.value;
      sS.innerHTML = secenekler(dId ? Records.subeler(dId) : [], secili, dId ? bm[1] : 'Önce daire seçin');
      sS.disabled = !dId;
    }
    function kategoriDoldur(secili) {
      if (!cS) return;
      var sId = sS.value;
      cS.innerHTML = secenekler(sId ? Records.kategoriler(sId) : [], secili, sId ? bm[2] : 'Önce şube seçin');
      cS.disabled = !sId;
    }
    function hepsi(d) {
      dS.innerHTML = secenekler(Records.daireler(), d.daireId, bm[0]);
      subeDoldur(d.subeId);
      kategoriDoldur(d.kategoriId);
    }
    hepsi(deger);
    dS.addEventListener('change', function () { subeDoldur(''); kategoriDoldur(''); if (degisti) degisti(); });
    sS.addEventListener('change', function () { kategoriDoldur(''); if (degisti) degisti(); });
    if (cS) cS.addEventListener('change', function () { if (degisti) degisti(); });
    return { yenile: hepsi };
  }

  /**
   * Seçim listesini yazılabilir hale getirir (yazdıkça süzülür).
   * Asıl değer gizli <select> içinde kalır; diğer kodlar onu kullanmaya devam eder.
   * secenek.olustur(ad): verilirse, listede olmayan ad için "+ ekle" seçeneği gösterilir.
   */
  function comboBagla(sel, secenek) {
    secenek = secenek || {};
    if (sel.closest('.combo')) return;
    var kap = document.createElement('div');
    kap.className = 'combo';
    sel.parentNode.insertBefore(kap, sel);
    kap.appendChild(sel);
    sel.classList.add('combo-gizli');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'girdi combo-girdi';
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('role', 'combobox');
    if (sel.id) {
      inp.id = sel.id + '_yaz';
      var lbl = document.querySelector('label[for="' + sel.id + '"]');
      if (lbl) lbl.htmlFor = inp.id;
    }
    var liste = document.createElement('div');
    liste.className = 'combo-liste';
    liste.hidden = true;
    kap.appendChild(inp);
    kap.appendChild(liste);

    var ogeler = [], aktif = -1;

    function seciliMetin() {
      var o = sel.options[sel.selectedIndex];
      return o && o.value ? o.text : '';
    }
    function esitle() {
      if (document.activeElement === inp && !liste.hidden) return;
      inp.value = seciliMetin();
      var ilk = sel.options[0];
      inp.placeholder = sel.disabled ? (ilk ? ilk.text : '') : (secenek.olustur ? 'Yazın veya seçin…' : (ilk ? ilk.text : 'Yazın veya seçin…'));
      inp.disabled = sel.disabled;
    }
    function ac(filtre) {
      var ham = String(filtre || '').trim();
      var q = Search.normalize(ham);
      var secenekler = Array.prototype.filter.call(sel.options, function (o) { return o.value; });
      var eslesen = q ? secenekler.filter(function (o) { return Search.normalize(o.text).indexOf(q) !== -1; }) : secenekler;
      ogeler = eslesen.map(function (o) { return { tur: 'sec', deger: o.value, metin: o.text }; });
      var tam = secenekler.some(function (o) { return Search.normalize(o.text) === q; });
      if (secenek.olustur && q && !tam) ogeler.push({ tur: 'ekle', metin: ham });
      if (!secenek.olustur && !q && sel.options[0] && !sel.options[0].value) ogeler.unshift({ tur: 'sec', deger: '', metin: sel.options[0].text });
      // Tam eşleşen kayıt varsa o vurgulanır
      var tamIndeks = -1;
      ogeler.forEach(function (o, i) { if (tamIndeks === -1 && o.tur === 'sec' && o.deger && Search.normalize(o.metin) === q) tamIndeks = i; });
      aktif = tamIndeks !== -1 ? tamIndeks : (ogeler.length ? 0 : -1);
      ciz();
    }
    function ciz() {
      if (!ogeler.length) {
        liste.innerHTML = '<div class="combo-bos">' + (secenek.olustur ? 'Henüz kayıt yok. Adını yazarak ekleyebilirsiniz.' : 'Eşleşen kayıt yok') + '</div>';
      } else {
        liste.innerHTML = ogeler.map(function (o, i) {
          return '<div class="combo-oge' + (i === aktif ? ' aktif' : '') + (o.tur === 'ekle' ? ' ekle' : '') + '" data-i="' + i + '">' +
            (o.tur === 'ekle' ? '+ “' + esc(o.metin) + '” ekle' : esc(o.metin)) + '</div>';
        }).join('');
      }
      liste.hidden = false;
      var a = liste.querySelector('.aktif');
      if (a && a.scrollIntoView) a.scrollIntoView({ block: 'nearest' });
    }
    function kapat() { liste.hidden = true; esitle(); }
    function degerAta(deger) {
      if (sel.value === deger) return;
      sel.value = deger;
      sel.dispatchEvent(new Event('change'));
    }
    function olustur(ad, ileri) {
      try { secenek.olustur(ad, ileri); } catch (e) { bildir(e.message, 'hata'); }
    }
    function sec(i) {
      var o = ogeler[i];
      if (!o) return;
      liste.hidden = true;
      if (o.tur === 'sec') degerAta(o.deger);
      else olustur(o.metin, true);
      esitle();
    }
    /**
     * Kullanıcı listeden seçmeden kutudan çıktığında yazdığını uygular:
     * tam eşleşen kayıt varsa seçilir; yoksa (ekleme açıksa) yeni kayıt olarak eklenir.
     * Yazılan metin hiçbir zaman sessizce silinmez.
     */
    function yazilaniUygula() {
      var ham = inp.value.replace(/\s+/g, ' ').trim();
      if (ham === seciliMetin()) return;
      if (!ham) { degerAta(''); return; }
      var q = Search.normalize(ham);
      var secenekler = Array.prototype.filter.call(sel.options, function (o) { return o.value; });
      var tam = secenekler.filter(function (o) { return Search.normalize(o.text) === q; })[0];
      if (tam) { degerAta(tam.value); return; }
      if (secenek.olustur) { olustur(ham, false); return; }
      var kismi = secenekler.filter(function (o) { return Search.normalize(o.text).indexOf(q) !== -1; });
      if (kismi.length === 1) degerAta(kismi[0].value);
      else bildir('"' + ham + '" için ' + (kismi.length ? 'birden fazla eşleşme var, listeden seçin.' : 'eşleşen kayıt bulunamadı.'), 'uyari');
    }

    inp.addEventListener('focus', function () { inp.select(); });
    inp.addEventListener('click', function () { if (liste.hidden) ac(''); });
    inp.addEventListener('input', function () { ac(inp.value); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (liste.hidden) { ac(''); return; }
        aktif = Math.min(aktif + 1, ogeler.length - 1); ciz();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        aktif = Math.max(aktif - 1, 0); ciz();
      } else if (e.key === 'Enter' && !liste.hidden && aktif >= 0) {
        e.preventDefault(); sec(aktif);
      } else if (e.key === 'Escape') {
        if (!liste.hidden) { e.stopPropagation(); kapat(); }
      } else if (e.key === 'Enter') {
        // liste kapalıyken Enter: yazılanı uygula
        if (inp.value.trim() !== seciliMetin()) { e.preventDefault(); yazilaniUygula(); esitle(); }
      } else if (e.key === 'Tab') {
        liste.hidden = true;
        yazilaniUygula();
        esitle();
      }
    });
    liste.addEventListener('mousedown', function (e) {
      e.preventDefault();
      var o = e.target.closest('.combo-oge');
      if (o) sec(+o.getAttribute('data-i'));
    });
    inp.addEventListener('blur', function () {
      setTimeout(function () {
        if (document.activeElement === inp) return;
        liste.hidden = true;
        yazilaniUygula();
        esitle();
      }, 150);
    });
    new MutationObserver(esitle).observe(sel, { childList: true, attributes: true, attributeFilter: ['disabled'] });
    sel.addEventListener('change', esitle);
    esitle();
  }

  /** Kullanıcı başka bir alana geçmediyse true (odak bu seçim kutusunda veya boşta). */
  function odakBurada(sel) {
    var a = document.activeElement;
    var c = sel.closest && sel.closest('.combo');
    return !a || a === document.body || (c && c.contains(a));
  }

  /** Seçim listesi yazılabilir kutuya dönüştürüldüyse o kutuya odaklanır. */
  function odakla(el) {
    var c = el.closest && el.closest('.combo');
    (c ? c.querySelector('.combo-girdi') : el).focus();
  }

  function siralamaBasligi(siralama, alan, metin) {
    if (!siralama) return '<th>' + metin + '</th>';
    var ok = siralama.alan === alan ? '<span class="ok">' + (siralama.yon === 1 ? '▲' : '▼') + '</span>' : '';
    return '<th data-sirala="' + alan + '" title="Sıralamak için tıklayın">' + metin + ok + '</th>';
  }

  /** Klasör sonuç tablosu. liste: Search sonuç nesneleri {k, daireAd, subeAd, kategoriAd} */
  // ---------------------------------------------------------------
  // Klasör seçimi (toplu taşıma için). Seçim ekranlar arasında korunur.
  // ---------------------------------------------------------------
  var secim = {};
  function seciliIdler() {
    return Object.keys(secim).filter(function (id) { return secim[id] && Records.klasor(id); });
  }
  function secimKutusu(id) {
    return '<label class="sec-kutu" title="Seç"><input type="checkbox" data-sec="' + esc(id) + '"' + (secim[id] ? ' checked' : '') + '></label>';
  }
  function tumunuSecKutusu() {
    return '<label class="onay-kutusu tumunu-sec"><input type="checkbox" data-sec-tumu> Görünenlerin tümünü seç</label>';
  }
  function secimCubuguGuncelle() {
    var cubuk = document.getElementById('secimCubugu');
    if (!cubuk) {
      cubuk = document.createElement('div');
      cubuk.id = 'secimCubugu';
      cubuk.className = 'secim-cubugu';
      document.body.appendChild(cubuk);
    }
    var n = seciliIdler().length;
    var gizle = !n || rotaCoz().ad === 'tasi';
    cubuk.classList.toggle('gizli', gizle);
    if (gizle) return;
    cubuk.innerHTML = '<span><b>' + n + '</b> klasör seçildi</span>' +
      '<button type="button" class="dugme ana" data-secim="tasi">Taşı</button>' +
      '<button type="button" class="dugme" data-secim="temizle">Seçimi temizle</button>';
  }
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute('data-sec')) {
      var id = t.getAttribute('data-sec');
      if (t.checked) secim[id] = true; else delete secim[id];
      var tr = t.closest('tr, .sik-satir');
      if (tr) tr.classList.toggle('secili', t.checked);
      secimCubuguGuncelle();
    } else if (t.hasAttribute && t.hasAttribute('data-sec-tumu')) {
      var kap = t.closest('.secim-alani') || icerik;
      $$('input[data-sec]', kap).forEach(function (cb) {
        cb.checked = t.checked;
        var id2 = cb.getAttribute('data-sec');
        if (t.checked) secim[id2] = true; else delete secim[id2];
        var tr2 = cb.closest('tr, .sik-satir');
        if (tr2) tr2.classList.toggle('secili', t.checked);
      });
      secimCubuguGuncelle();
    }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-secim]');
    if (!b) return;
    if (b.getAttribute('data-secim') === 'tasi') git('tasi');
    else { secim = {}; $$('input[data-sec]').forEach(function (cb) { cb.checked = false; }); $$('.secili').forEach(function (x) { x.classList.remove('secili'); }); secimCubuguGuncelle(); }
  });

  function klasorTablosu(liste, o) {
    o = o || {};
    var s = o.siralama;
    var bas = '<div class="tablo-kap kartli-kap"><table class="tablo kartli"><thead><tr>' +
      siralamaBasligi(s, 'numara', 'Klasör No') +
      siralamaBasligi(s, 'daire', 'Daire Başkanlığı') +
      siralamaBasligi(s, 'sube', 'Şube Müdürlüğü') +
      siralamaBasligi(s, 'kategori', 'Kategori') +
      siralamaBasligi(s, 'ad', 'Klasör Adı') +
      siralamaBasligi(s, 'konum', 'Fiziksel Konum') +
      siralamaBasligi(s, 'kayit', 'Kayıt Tarihi') +
      '<th style="text-align:right">İşlemler</th></tr></thead><tbody>';
    var satirlar = liste.map(function (x) {
      var k = x.k;
      var sinif = (o.vurgu === k.id ? 'vurgulu ' : '') + (o.secim && secim[k.id] ? 'secili' : '');
      return '<tr data-id="' + esc(k.id) + '"' + (sinif ? ' class="' + sinif + '"' : '') + '>' +
        '<td class="no-hucre">' + (o.secim ? secimKutusu(k.id) : '') +
        '<button type="button" class="numara-rozet" data-islem="kopyala" data-no="' + esc(k.tamNumara) + '" title="Kopyalamak için tıklayın">' + esc(k.tamNumara) + '</button>' +
        (k.gecmis && k.gecmis.length ? '<div class="eski-no">eski: ' + esc(k.gecmis[k.gecmis.length - 1].eskiNumara) + '</div>' : '') + '</td>' +
        '<td class="org-hucre m-gizle">' + esc(x.daireAd) + '</td>' +
        '<td class="org-hucre" data-etiket="Şube">' + esc(x.subeAd) + '</td>' +
        '<td class="org-hucre" data-etiket="Kategori">' + esc(x.kategoriAd) + '</td>' +
        '<td class="ad-hucre"><b>' + esc(Records.adGoster(k)) + '</b>' + (k.aciklama ? '<div class="org-yol">' + esc(kisalt(k.aciklama, 90)) + '</div>' : '') + '</td>' +
        '<td data-etiket="Konum"><a class="konum-metni" href="' + rafAdresi(k, true) + '" title="Rafta göster">' + esc(konumMetni(k)) + '</a></td>' +
        '<td class="sayi m-gizle">' + esc(tarihGoster(k.kayitTarihi)) + '</td>' +
        '<td class="islemler">' +
        '<button type="button" class="dugme kucuk" data-islem="detay" data-id="' + esc(k.id) + '">Detay</button>' +
        '<button type="button" class="dugme kucuk" data-islem="duzenle" data-id="' + esc(k.id) + '">Düzenle</button>' +
        '<button type="button" class="dugme kucuk" data-islem="kopyala" data-no="' + esc(k.tamNumara) + '" title="Numarayı kopyala">Kopyala</button>' +
        (o.sil ? '<button type="button" class="dugme kucuk tehlike" data-islem="sil" data-id="' + esc(k.id) + '">Sil</button>' : '') +
        '</td></tr>';
    }).join('');
    return '<div class="secim-alani">' + (o.secim ? tumunuSecKutusu() : '') + bas + satirlar + '</tbody></table></div></div>';
  }

  function bosDurum(baslik, metin, dugmeHtml) {
    return '<div class="bos-durum"><strong>' + esc(baslik) + '</strong>' + (metin ? '<div>' + metin + '</div>' : '') + (dugmeHtml || '') + '</div>';
  }

  function detayGoster(id) {
    var x = Search.bilgi(id);
    if (!x) { bildir('Kayıt bulunamadı.', 'hata'); return; }
    var k = x.k;
    var tarihAraligi = (k.baslangicTarihi || k.bitisTarihi)
      ? (tarihGoster(k.baslangicTarihi) || '…') + ' – ' + (tarihGoster(k.bitisTarihi) || '…') : '—';
    var govde =
      '<div style="text-align:center;margin-bottom:18px">' +
      '<button type="button" class="numara-rozet buyuk" data-islem="kopyala" data-no="' + esc(k.tamNumara) + '">' + esc(k.tamNumara) + '</button>' +
      '<div class="kucuk-metin" style="margin-top:6px">Kopyalamak için numaraya tıklayın</div></div>' +
      '<dl class="detay">' +
      '<dt>Klasör adı</dt><dd><b>' + esc(Records.adGoster(k)) + '</b></dd>' +
      '<dt>Fiziksel konum</dt><dd>' + esc(konumMetni(k)) + (Records.arsivMi(k) ? '' : ' <span class="etiket-rozet uyari">arşiv dışı</span>') + '</dd>' +
      '<dt>Daire başkanlığı</dt><dd>' + esc(x.daireAd) + '</dd>' +
      '<dt>Şube müdürlüğü</dt><dd>' + esc(x.subeAd) + '</dd>' +
      '<dt>Kategori</dt><dd>' + esc(x.kategoriAd) + '</dd>' +
      '<dt>Açıklama</dt><dd>' + (k.aciklama ? esc(k.aciklama) : '<span class="soluk">—</span>') + '</dd>' +
      '<dt>Dosya tarih aralığı</dt><dd>' + esc(tarihAraligi) + '</dd>' +
      '<dt>Ek notlar</dt><dd>' + (k.notlar ? esc(k.notlar) : '<span class="soluk">—</span>') + '</dd>' +
      (k.gecmis && k.gecmis.length ? '<dt>Önceki numaraları</dt><dd>' + k.gecmis.slice().reverse().map(function (g) {
        return '<b>' + esc(g.eskiNumara) + '</b> <span class="kucuk-metin">(' + esc(g.eskiKonum) + ' · ' + esc(tarihGoster(g.tarih)) + ' tarihine kadar)</span>';
      }).join('<br>') + '</dd>' : '') +
      '<dt>Kayıt tarihi</dt><dd>' + esc(tarihSaatGoster(k.kayitTarihi)) + '</dd>' +
      '<dt>Son güncelleme</dt><dd>' + esc(tarihSaatGoster(k.guncellemeTarihi)) + '</dd>' +
      '</dl>' +
      '<div class="dugme-grup dugme-izgara" style="margin-top:20px;justify-content:flex-end">' +
      '<button type="button" class="dugme tehlike" data-islem="sil" data-id="' + esc(k.id) + '">Sil</button>' +
      '<a class="dugme" href="' + rafAdresi(k, true) + '">' + (Records.arsivMi(k) ? 'Rafta göster' : 'Konumda göster') + '</a>' +
      '<button type="button" class="dugme" data-islem="kopyala" data-no="' + esc(k.tamNumara) + '">Numarayı kopyala</button>' +
      '<button type="button" class="dugme" data-islem="tasi" data-id="' + esc(k.id) + '">Taşı</button>' +
      '<button type="button" class="dugme ana" data-islem="duzenle" data-id="' + esc(k.id) + '">Düzenle</button>' +
      '</div>';
    modalAc({ baslik: 'Klasör Detayı', govde: govde, genis: true });
  }

  function klasorSilAkisi(id) {
    var k = Records.klasor(id);
    if (!k) { bildir('Kayıt bulunamadı.', 'hata'); return; }
    onay('Klasör kaydını sil',
      '<p><b>' + esc(k.tamNumara) + '</b> – ' + esc(Records.adGoster(k)) + ' kaydı silinecek.</p>' +
      '<p class="kucuk-metin">Yalnızca dijital kayıt silinir. Silinen numara kayıt altında tutulur; ' +
      'bu numara tekrar kullanılmak istenirse sizden ayrıca onay istenir.</p>',
      { onayMetni: 'Kaydı sil', tehlikeli: true }
    ).then(function (ok) {
      if (!ok) return;
      try {
        Records.klasorSil(id);
        bildir(k.tamNumara + ' numaralı kayıt silindi.', 'basari');
        yenidenCiz();
      } catch (e) {
        bildir(e.message, 'hata');
      }
    });
  }

  function jsonYedekAl() {
    try {
      Backup.jsonDisaAktar();
      bildir('JSON yedeği indirildi. Dosyayı güvenli bir yere (USB bellek, ağ klasörü) kopyalayın.', 'basari', 5000);
      yanAltGuncelle();
    } catch (e) {
      bildir('Yedek alınamadı: ' + e.message, 'hata');
    }
  }

  // Bütün ekranlar için ortak tıklama işlemleri
  document.addEventListener('click', function (e) {
    if (e.target.closest('.sec-kutu, .tumunu-sec')) return;   // seçim kutusu satırın detayını açmasın
    var el = e.target.closest('[data-islem]');
    if (!el) return;
    var id = el.getAttribute('data-id');
    switch (el.getAttribute('data-islem')) {
      case 'kopyala': e.preventDefault(); kopyala(el.getAttribute('data-no')); break;
      case 'detay': detayGoster(id); break;
      case 'duzenle': git('duzenle?id=' + encodeURIComponent(id)); break;
      case 'sil': klasorSilAkisi(id); break;
      case 'json-yedek': jsonYedekAl(); break;
      case 'tasi': secim = {}; secim[id] = true; git('tasi'); break;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modalYigini.length) modalYigini[modalYigini.length - 1].kapat(null);
  });

  // =================================================================
  // 1. Ana panel
  // =================================================================
  GORUNUMLER.panel = function () {
    var st = Records.istatistik();
    var v = Storage.veri();
    var kartlar = [
      ['klasor', 'Toplam klasör', true], ['daire', 'Daire başkanlığı'], ['sube', 'Şube müdürlüğü'],
      ['kategori', 'Kategori'], ['oda', 'Oda'], ['dolap', 'Dolap'], ['raf', 'Raf'], ['disarida', 'Arşiv dışı klasör']
    ].map(function (x) {
      return '<div class="istatistik' + (x[2] ? ' vurgu' : '') + '"><div class="deger">' + sayiBicim(st[x[0]]) + '</div><div class="etiket">' + x[1] + '</div></div>';
    }).join('');

    var yedekUyarisi = '';
    var gun = gunFarki(v.ayarlar.sonYedekTarihi);
    if (st.klasor > 0 && (gun === null || gun >= 7)) {
      yedekUyarisi = '<div class="uyari-kutusu"><span><b>Yedek hatırlatması:</b> Son JSON yedeği ' + esc(goreceTarih(v.ayarlar.sonYedekTarihi)) +
        '. Veriler yalnızca bu tarayıcıda saklandığı için düzenli yedek almanız önerilir.</span>' +
        '<button type="button" class="dugme" data-islem="json-yedek">' + IKON.indir + 'Şimdi yedek al</button></div>';
    }

    var baslangic = '';
    if (!st.daire) {
      baslangic = '<div class="bilgi-kutusu"><b>Hoş geldiniz.</b> Başlamak için önce bir <a href="#/daireler">daire başkanlığı</a> ekleyin; ' +
        'ardından şube müdürlüğü ve kategori tanımlayıp klasör kaydına geçebilirsiniz. Bu adımları yeni klasör formundaki ' +
        '<b>+ Yeni</b> düğmeleriyle de yapabilirsiniz.</div>';
    }

    function kucukTablo(liste, tarihAlani, bosMetin) {
      if (!liste.length) return '<p class="kucuk-metin">' + bosMetin + '</p>';
      return '<div class="tablo-kap"><table class="tablo"><thead><tr><th>Klasör No</th><th>Klasör Adı</th><th class="m-gizle">Kategori</th><th class="m-gizle">Tarih</th><th></th></tr></thead><tbody>' +
        liste.map(function (k) {
          var x = Search.bilgi(k.id);
          return '<tr><td><button type="button" class="numara-rozet" data-islem="kopyala" data-no="' + esc(k.tamNumara) + '">' + esc(k.tamNumara) + '</button></td>' +
            '<td>' + esc(kisalt(Records.adGoster(k), 50)) + '</td><td class="soluk m-gizle">' + esc(x ? x.kategoriAd : '') + '</td>' +
            '<td class="sayi soluk m-gizle">' + esc(tarihSaatGoster(k[tarihAlani])) + '</td>' +
            '<td class="islemler"><button type="button" class="dugme kucuk" data-islem="detay" data-id="' + esc(k.id) + '">Detay</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>Ana Panel</h1><p>Arşiv kayıtlarının genel görünümü</p></div></div>' +
      '<div class="hizli-islemler">' +
      '<a class="hizli-islem ana" href="#/yeni">' + IKON.arti + '<span>Yeni Klasör</span></a>' +
      '<a class="hizli-islem" href="#/ara">' + IKON.ara + '<span>Klasör Ara</span></a>' +
      '<a class="hizli-islem" href="#/fiziksel">' + IKON.raf + '<span>Fiziksel Arşiv</span></a>' +
      '<a class="hizli-islem" href="#/kaldim">' + IKON.bayrak + '<span>Nerede Kaldım?</span></a>' +
      '<button type="button" class="hizli-islem" data-islem="json-yedek">' + IKON.indir + '<span>Yedek Al</span></button>' +
      '</div>' +
      baslangic + yedekUyarisi +
      '<form class="arama-buyuk" id="panelArama" role="search">' + IKON.ara +
      '<input id="panelAramaKutu" type="search" placeholder="Hızlı arama: klasör numarası (ör. 1-1-12-220), klasör adı, şube, kategori…" autocomplete="off"></form>' +
      '<div class="istatistikler">' + kartlar + '</div>' +
      '<div class="izgara-2">' +
      '<div class="kart"><div class="kart-baslik"><h2>Son eklenen 10 klasör</h2><a href="#/liste" class="kucuk-metin">Tümünü gör</a></div>' +
      kucukTablo(Records.sonEklenenler(10), 'kayitTarihi', 'Henüz klasör kaydı yok.') + '</div>' +
      '<div class="kart"><div class="kart-baslik"><h2>Son düzenlenen kayıtlar</h2></div>' +
      kucukTablo(Records.sonDuzenlenenler(10), 'guncellemeTarihi', 'Henüz düzenlenmiş kayıt yok.') + '</div>' +
      '</div>';

    $('#panelArama').addEventListener('submit', function (e) {
      e.preventDefault();
      var q = $('#panelAramaKutu').value.trim();
      araDurum.q = q;
      git('ara');
    });
    if (masaustu()) $('#panelAramaKutu').focus();
  };

  // =================================================================
  // 2. Klasör arama
  // =================================================================
  var bosFiltre = function () { return { daireId: '', subeId: '', kategoriId: '', odaNo: '', dolapNo: '', rafNo: '', klasorNo: '' }; };
  var araDurum = { q: '', filtre: bosFiltre(), siralama: { alan: 'numara', yon: 1 } };
  var ARAMA_SINIRI = 300;

  GORUNUMLER.ara = function (p) {
    if (p.q !== undefined) araDurum.q = p.q;
    var f = araDurum.filtre;
    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>Klasör Ara</h1><p>Sonuçlar siz yazdıkça güncellenir. Türkçe karakter ve büyük/küçük harf fark etmez.</p></div></div>' +
      '<div class="arama-buyuk">' + IKON.ara +
      '<input id="araKutu" type="search" autocomplete="off" placeholder="Klasör numarası, adı, daire, şube, kategori veya açıklama…"></div>' +
      '<div class="alan-ipucu" style="margin:-6px 0 14px">Örnekler: <b>1-1-12-220</b> (tam numara) · <b>1-3</b> (oda 1, dolap 3) · <b>kamulaştırma 2020</b> (birden fazla kelime). ' +
      'Tek sonuç varsa Enter ile detayını açabilirsiniz.</div>' +
      '<button type="button" class="dugme m-goster gizli-masaustu" id="filtreAc" style="margin-bottom:10px">' + IKON.filtre + '<span id="filtreEtiket">Filtreler</span></button>' +
      '<div class="kart filtre-kart" id="filtreKart" style="padding:14px 16px"><div class="filtreler">' +
      '<div class="alan"><label for="fdDaire">Daire başkanlığı</label><select class="girdi" id="fdDaire"></select></div>' +
      '<div class="alan"><label for="fdSube">Şube müdürlüğü</label><select class="girdi" id="fdSube"></select></div>' +
      '<div class="alan"><label for="fdKategori">Kategori</label><select class="girdi" id="fdKategori"></select></div>' +
      '<div class="alan"><label for="fdOda">Oda</label><input class="girdi" id="fdOda" inputmode="numeric" maxlength="6" data-filtre="odaNo"></div>' +
      '<div class="alan"><label for="fdDolap">Dolap</label><input class="girdi" id="fdDolap" inputmode="numeric" maxlength="6" data-filtre="dolapNo"></div>' +
      '<div class="alan"><label for="fdRaf">Raf</label><input class="girdi" id="fdRaf" inputmode="numeric" maxlength="6" data-filtre="rafNo"></div>' +
      '<div class="alan"><label for="fdSira">Sıra No</label><input class="girdi" id="fdSira" inputmode="numeric" maxlength="6" data-filtre="klasorNo"></div>' +
      '<div class="alan"><button type="button" class="dugme" id="filtreTemizle">Temizle</button></div>' +
      '</div></div>' +
      '<div id="sonuclar"></div>';

    var kutu = $('#araKutu');
    kutu.value = araDurum.q;
    $$('[data-filtre]').forEach(function (i) { i.value = f[i.getAttribute('data-filtre')]; });

    var org = orgSecimleriKur($('#fdDaire'), $('#fdSube'), $('#fdKategori'), f, ['Tümü', 'Tümü', 'Tümü'], function () {
      f.daireId = $('#fdDaire').value; f.subeId = $('#fdSube').value; f.kategoriId = $('#fdKategori').value;
      sonuclariCiz();
      filtreSayaci();
    });
    ['#fdDaire', '#fdSube', '#fdKategori'].forEach(function (x) { comboBagla($(x)); });

    function filtreSayaci() {
      var n = Object.keys(f).filter(function (a) { return f[a]; }).length;
      $('#filtreEtiket').textContent = n ? 'Filtreler (' + n + ' etkin)' : 'Filtreler';
      if (n) $('#filtreKart').classList.add('acik');
    }
    $('#filtreAc').addEventListener('click', function () { $('#filtreKart').classList.toggle('acik'); });
    var eskiCiz = sonuclariCiz;
    var gecikmeli = geciktir(function () { eskiCiz(); filtreSayaci(); }, 60);
    kutu.addEventListener('input', function () { araDurum.q = kutu.value; gecikmeli(); });
    kutu.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var tek = $$('#sonuclar tbody tr');
        if (tek.length === 1) detayGoster(tek[0].getAttribute('data-id'));
      }
    });
    $$('[data-filtre]').forEach(function (i) {
      i.addEventListener('input', function () {
        i.value = i.value.replace(/\D/g, '');
        f[i.getAttribute('data-filtre')] = i.value;
        gecikmeli();
      });
    });
    $('#filtreTemizle').addEventListener('click', function () {
      araDurum.q = '';
      araDurum.filtre = f = bosFiltre();
      kutu.value = '';
      $$('[data-filtre]').forEach(function (i) { i.value = ''; });
      org.yenile(f);
      sonuclariCiz();
      filtreSayaci();
      kutu.focus();
    });
    $('#sonuclar').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-sirala]');
      if (!th) return;
      var alan = th.getAttribute('data-sirala');
      if (alan === 'konum') alan = 'numara';
      if (araDurum.siralama.alan === alan) araDurum.siralama.yon *= -1;
      else araDurum.siralama = { alan: alan, yon: 1 };
      sonuclariCiz();
    });

    sonuclariCiz();
    filtreSayaci();
    kutu.focus();
    kutu.setSelectionRange(kutu.value.length, kutu.value.length);
  };

  function sonuclariCiz() {
    var kap = $('#sonuclar');
    if (!kap) return;
    if (!Storage.veri().klasorler.length) {
      kap.innerHTML = bosDurum('Henüz kayıtlı klasör yok', 'Aramaya başlamak için önce klasör kaydedin.',
        '<a class="dugme ana" href="#/yeni">' + IKON.arti + 'Yeni klasör kaydı</a>');
      return;
    }
    var liste = Search.ara(araDurum.q, araDurum.filtre);
    liste = Search.sirala(liste, araDurum.siralama.alan, araDurum.siralama.yon);
    var aramaVar = araDurum.q.trim() || Object.keys(araDurum.filtre).some(function (a) { return araDurum.filtre[a]; });
    var bilgi = '<div class="sonuc-bilgi"><span><b>' + sayiBicim(liste.length) + '</b> sonuç' +
      (aramaVar ? '' : ' (bütün klasörler)') + '</span>' +
      (liste.length > ARAMA_SINIRI ? '<span>İlk ' + ARAMA_SINIRI + ' sonuç gösteriliyor. Aramayı daraltabilirsiniz.</span>' : '') + '</div>';
    if (!liste.length) {
      kap.innerHTML = bilgi + '<div class="kart">' + bosDurum('Sonuç bulunamadı', 'Farklı bir numara veya kelime deneyin ya da filtreleri temizleyin.') + '</div>';
      return;
    }
    kap.innerHTML = bilgi + klasorTablosu(liste.slice(0, ARAMA_SINIRI), { siralama: araDurum.siralama, secim: true });
  }

  // =================================================================
  // 3. Yeni klasör / düzenleme formu
  // =================================================================
  var NUMARA_ALANLARI = [
    { a: 'odaNo', etiket: 'Oda No' },
    { a: 'dolapNo', etiket: 'Dolap No' },
    { a: 'rafNo', etiket: 'Raf No' },
    { a: 'klasorNo', etiket: 'Klasör Sıra No' }
  ];

  GORUNUMLER.duzenle = function (p) { GORUNUMLER.yeni(p, true); };

  GORUNUMLER.yeni = function (p, duzenlemeModu) {
    var mevcut = duzenlemeModu ? Records.klasor(p.id) : null;
    if (duzenlemeModu && !mevcut) {
      icerik.innerHTML = '<div class="kart">' + bosDurum('Kayıt bulunamadı', 'Bu klasör kaydı silinmiş olabilir.',
        '<a class="dugme" href="#/liste">Klasör listesine dön</a>') + '</div>';
      return;
    }
    var duzenleme = !!mevcut;
    var ayar = Storage.veri().ayarlar;

    var bas;
    if (duzenleme) {
      bas = mevcut;
    } else {
      var ss = ayar.hizliKayit ? ayar.sonSecim : {};
      var konumKoru = ayar.hizliKayit && ayar.konumKoru;
      bas = {
        daireId: ss.daireId || '', subeId: ss.subeId || '', kategoriId: ss.kategoriId || '',
        odaNo: konumKoru && ss.odaNo !== '' && ss.odaNo !== undefined ? ss.odaNo : '',
        dolapNo: konumKoru && ss.dolapNo !== '' && ss.dolapNo !== undefined ? ss.dolapNo : '',
        rafNo: konumKoru && ss.rafNo !== '' && ss.rafNo !== undefined ? ss.rafNo : '',
        klasorNo: '',
        konumTuru: ayar.hizliKayit && ss.konumTuru === 'birim' ? 'birim' : 'arsiv',
        konumAdi: konumKoru ? (ss.konumAdi || '') : '',
        onEk: konumKoru ? (ss.onEk || '') : ''
      };
      if (p.oda !== undefined) { bas.konumTuru = 'arsiv'; bas.odaNo = p.oda; bas.dolapNo = p.dolap || ''; bas.rafNo = p.raf || ''; }
      if (p.konum !== undefined) { bas.konumTuru = 'birim'; bas.konumAdi = p.konum; bas.onEk = p.onek || bas.onEk; }
      if (p.kat) {
        var pk = Records.kategori(p.kat);
        if (pk) { bas.daireId = pk.daireId; bas.subeId = pk.subeId; bas.kategoriId = pk.id; }
      }
    }

    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>' + (duzenleme ? 'Klasör Kaydını Düzenle' : 'Yeni Klasör Kaydı') + '</h1>' +
      '<p>' + (duzenleme
        ? 'Kayıt tarihi: ' + esc(tarihSaatGoster(mevcut.kayitTarihi)) + ' · Son güncelleme: ' + esc(tarihSaatGoster(mevcut.guncellemeTarihi))
        : 'Numaraları arşivdeki mevcut düzene göre kendiniz girin. Uygulama numara üretmez veya değiştirmez.') + '</p></div>' +
      (duzenleme ? '' : '<span class="kucuk-metin"><a href="#/toplu"><b>Kağıttan toplu kayıt →</b></a> · Hızlı kayıt: <b>' + (ayar.hizliKayit ? 'Açık' : 'Kapalı') + '</b> · <a href="#/ayarlar">değiştir</a></span>') +
      '</div>' +
      '<div id="sonKayitKutusu"></div>' +
      '<div id="formHatalari"></div>' +
      '<form class="kart" id="klasorForm" novalidate autocomplete="off">' +

      '<section class="form-bolum"><h2>1. Organizasyon bilgileri</h2><div class="form-izgara-3">' +
      '<div class="alan" data-alan="daireId"><label for="fDaire">Daire Başkanlığı <span class="zorunlu">*</span></label>' +
      '<select class="girdi" id="fDaire" name="daireId"></select></div>' +
      '<div class="alan" data-alan="subeId"><label for="fSube">Şube Müdürlüğü <span class="zorunlu">*</span></label>' +
      '<select class="girdi" id="fSube" name="subeId"></select></div>' +
      '<div class="alan" data-alan="kategoriId"><label for="fKategori">Kategori <span class="zorunlu">*</span></label>' +
      '<select class="girdi" id="fKategori" name="kategoriId"></select></div>' +
      '</div></section>' +

      '<section class="form-bolum"><h2>2. Fiziksel konum</h2>' +
      '<div class="tur-secici" role="radiogroup" aria-label="Klasör nerede?">' +
      '<label><input type="radio" name="konumTuru" value="arsiv"><span><b>Arşivde</b><small>Oda · Dolap · Raf · Sıra (ör. 1-3-1-10)</small></span></label>' +
      '<label><input type="radio" name="konumTuru" value="birim"><span><b>Arşiv dışında</b><small>Ör. şube müdürü odası · numara isg-1</small></span></label>' +
      '</div>' +
      '<div id="arsivAlanlari">' +
      '<div class="numara-girisleri">' +
      NUMARA_ALANLARI.map(function (n) {
        return '<div class="alan" data-alan="' + n.a + '"><label for="f_' + n.a + '">' + n.etiket + ' <span class="zorunlu">*</span></label>' +
          '<input class="girdi" id="f_' + n.a + '" name="' + n.a + '" inputmode="numeric" maxlength="6" data-numara></div>';
      }).join('') +
      '<div class="numara-onizleme"><small>Tam klasör numarası</small><span class="no bos" id="numaraOnizleme">—</span></div>' +
      '</div>' +
      '<div class="alan-ipucu m-gizle">İpucu: Alanlar arasında <b>-</b>, <b>.</b> veya <b>/</b> tuşuyla geçebilir; "1-3-1-10" biçimindeki numarayı oda alanına yapıştırabilirsiniz.</div>' +
      '</div>' +
      '<div id="birimAlanlari" class="gizli">' +
      '<div class="numara-girisleri birim-girisleri">' +
      '<div class="alan" data-alan="konumAdi"><label for="fKonumAdi">Bulunduğu yer <span class="zorunlu">*</span></label>' +
      '<input class="girdi" id="fKonumAdi" name="konumAdi" list="konumListesi" maxlength="150" placeholder="Ör. Şube Müdürü Odası"></div>' +
      '<div class="alan" data-alan="onEk"><label for="fOnEk">Ön ek <span class="zorunlu">*</span></label>' +
      '<input class="girdi" id="fOnEk" name="onEk" list="onEkListesi" maxlength="15" placeholder="isg" autocapitalize="off"></div>' +
      '<div class="alan" data-alan="klasorNo"><label for="fBSira">Sıra No <span class="zorunlu">*</span></label>' +
      '<input class="girdi" id="fBSira" name="bKlasorNo" inputmode="numeric" maxlength="6" data-numara></div>' +
      '<div class="numara-onizleme"><small>Klasör numarası</small><span class="no bos" id="bNumaraOnizleme">—</span></div>' +
      '</div>' +
      '<datalist id="konumListesi">' + Records.kullanilanlar('konumAdi').map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>' +
      '<datalist id="onEkListesi">' + Records.kullanilanlar('onEk').map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>' +
      '<div class="alan-ipucu">Ön eke "isg" yazıp <b>-</b> tuşuna basınca sıra numarasına geçilir. Numaralar arşivdekilerden ayrı tutulur; aynı kategoride arşivde 1 numara olsa da isg-1 kaydedilebilir.</div>' +
      '</div>' +
      '<div class="durum-satiri" id="cakismaDurumu"></div>' +
      (!duzenleme && ayar.hizliKayit
        ? '<label class="onay-kutusu" style="margin-top:12px"><input type="checkbox" id="konumKoru"' + (ayar.konumKoru ? ' checked' : '') +
          '> Kayıttan sonra konum bilgilerini koru (oda/dolap/raf veya yer/ön ek)</label>' : '') +
      '</section>' +

      '<section class="form-bolum"><h2>3. Klasör bilgileri</h2>' +
      '<div class="alan" data-alan="klasorAdi"><label for="fAd">Klasör adı <span class="kucuk-metin">(isteğe bağlı)</span></label>' +
      '<input class="girdi" id="fAd" name="klasorAdi" maxlength="300"></div>' +
      '<div class="alan" data-alan="aciklama"><label for="fAciklama">Açıklama</label>' +
      '<textarea class="girdi" id="fAciklama" name="aciklama" maxlength="3000" rows="2"></textarea></div>' +
      '<div class="form-izgara-3">' +
      '<div class="alan" data-alan="baslangicTarihi"><label for="fBas">Dosya başlangıç tarihi</label><input class="girdi" type="date" id="fBas" name="baslangicTarihi"></div>' +
      '<div class="alan" data-alan="bitisTarihi"><label for="fBit">Dosya bitiş tarihi</label><input class="girdi" type="date" id="fBit" name="bitisTarihi"></div>' +
      '<div class="alan"><label for="fKayit">Kayıt tarihi</label><input class="girdi" id="fKayit" readonly value="' +
      esc(duzenleme ? tarihSaatGoster(mevcut.kayitTarihi) : 'Kaydedildiğinde otomatik') + '"></div>' +
      '</div>' +
      '<div class="alan" data-alan="notlar"><label for="fNot">Ek notlar</label>' +
      '<textarea class="girdi" id="fNot" name="notlar" maxlength="3000" rows="2"></textarea></div>' +
      '</section>' +

      '<div class="form-alt"><span class="kucuk-metin m-gizle">Kaydetmek için <b>Enter</b> (açıklama alanındayken <b>Ctrl+Enter</b>)</span>' +
      '<div class="dugme-grup">' +
      (duzenleme
        ? '<button type="button" class="dugme tehlike" data-islem="sil" data-id="' + esc(mevcut.id) + '">Sil</button>' +
          '<button type="button" class="dugme" id="formIptal">İptal</button>'
        : '<button type="button" class="dugme" id="formTemizle">Formu temizle</button>') +
      '<button type="submit" class="dugme ana buyuk" id="formKaydet">' + (duzenleme ? 'Değişiklikleri kaydet' : 'Kaydet') + '</button>' +
      '</div></div>' +
      '</form>';

    var form = $('#klasorForm');
    var dS = $('#fDaire'), sS = $('#fSube'), cS = $('#fKategori');
    var el = form.elements;

    var org = orgSecimleriKur(dS, sS, cS, bas, ['Daire başkanlığı seçin…', 'Şube müdürlüğü seçin…', 'Kategori seçin…'], konumGuncelle);

    var birimMi = bas.konumTuru === 'birim';
    var turRadyolari = $$('input[name="konumTuru"]', form);
    turRadyolari.forEach(function (rd) { rd.checked = rd.value === (birimMi ? 'birim' : 'arsiv'); });
    var fKonumAdi = $('#fKonumAdi'), fOnEk = $('#fOnEk'), fBSira = $('#fBSira');
    if (birimMi) {
      fKonumAdi.value = bas.konumAdi || '';
      fOnEk.value = bas.onEk || '';
      fBSira.value = bas.klasorNo === null || bas.klasorNo === undefined ? '' : bas.klasorNo;
    } else {
      NUMARA_ALANLARI.forEach(function (n) { el[n.a].value = bas[n.a] === null || bas[n.a] === undefined ? '' : bas[n.a]; });
    }
    function tur() { return birimMi ? 'birim' : 'arsiv'; }
    function turGoster() {
      $('#arsivAlanlari').classList.toggle('gizli', birimMi);
      $('#birimAlanlari').classList.toggle('gizli', !birimMi);
    }
    turGoster();
    turRadyolari.forEach(function (rd) {
      rd.addEventListener('change', function () {
        birimMi = rd.value === 'birim' && rd.checked;
        turGoster();
        konumGuncelle();
        var ilkBos = birimMi ? [fKonumAdi, fOnEk, fBSira].filter(function (x) { return !x.value; })[0]
          : numaraGirisleri.filter(function (x) { return !x.value; })[0];
        if (ilkBos) ilkBos.focus();
      });
    });
    if (duzenleme) {
      el.klasorAdi.value = mevcut.klasorAdi;
      el.aciklama.value = mevcut.aciklama || '';
      el.baslangicTarihi.value = mevcut.baslangicTarihi || '';
      el.bitisTarihi.value = mevcut.bitisTarihi || '';
      el.notlar.value = mevcut.notlar || '';
    }

    // --- Numara alanları: yalnızca rakam, hızlı geçiş, yapıştırma
    var numaraGirisleri = NUMARA_ALANLARI.map(function (n) { return el[n.a]; });
    numaraGirisleri.forEach(function (inp, i) {
      inp.addEventListener('input', function () {
        var temiz = inp.value.replace(/\D/g, '');
        if (temiz !== inp.value) inp.value = temiz;
        konumGuncelle();
      });
      inp.addEventListener('keydown', function (e) {
        if (['-', '.', '/', ' ', ','].indexOf(e.key) !== -1 || e.key === 'Subtract' || e.key === 'Decimal') {
          e.preventDefault();
          var sonraki = numaraGirisleri[i + 1] || el.klasorAdi;
          sonraki.focus();
          if (sonraki.select) sonraki.select();
        }
      });
      inp.addEventListener('paste', function (e) {
        var metin = (e.clipboardData || window.clipboardData).getData('text');
        if (/^\s*\d+(\s*[-./\\ ]\s*\d+){1,3}\s*$/.test(metin)) {
          e.preventDefault();
          var parcalar = metin.trim().split(/\s*[-./\\ ]\s*/);
          for (var j = 0; j < parcalar.length && i + j < numaraGirisleri.length; j++) numaraGirisleri[i + j].value = parcalar[j];
          konumGuncelle();
          (numaraGirisleri[Math.min(i + parcalar.length, 3)] || el.klasorAdi).focus();
        }
      });
    });

    fBSira.addEventListener('input', function () {
      var temiz = fBSira.value.replace(/\D/g, '');
      if (temiz !== fBSira.value) fBSira.value = temiz;
      konumGuncelle();
    });
    fKonumAdi.addEventListener('input', konumGuncelle);
    fOnEk.addEventListener('input', function () {
      // "isg-12" yazılırsa/yapıştırılırsa ön ek ve sıraya ayır
      var m = fOnEk.value.match(/^\s*([^\s\-]+)\s*-\s*(\d*)\s*$/);
      if (m) { fOnEk.value = m[1]; if (m[2]) fBSira.value = m[2]; fBSira.focus(); }
      konumGuncelle();
    });
    fOnEk.addEventListener('keydown', function (e) {
      if (e.key === '-' || e.key === 'Subtract' || e.key === ' ') { e.preventDefault(); fBSira.focus(); fBSira.select(); }
    });
    fKonumAdi.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); fOnEk.focus(); }
    });

    function durumYaz(c, tam, siraNo) {
      var durum = $('#cakismaDurumu');
      var numaraDegisti = !duzenleme || Records.numaraAnahtari(mevcut.tamNumara) !== Records.numaraAnahtari(tam);
      var mesaj, sinif;
      if (c.fiziksel) {
        var bx = Search.bilgi(c.fiziksel.id);
        sinif = 'hata';
        mesaj = '<b>⚠ ' + esc(c.fiziksel.tamNumara) + ' numarası zaten kayıtlı:</b> "' + esc(Records.adGoster(c.fiziksel)) + '" (' + esc(bx ? bx.kategoriAd : '') + '). ' +
          '<button type="button" class="baglanti" data-islem="detay" data-id="' + esc(c.fiziksel.id) + '">Kaydı görüntüle</button>';
      } else if (c.organizasyon) {
        sinif = 'hata';
        mesaj = '<b>⚠ Bu kategoride ' + siraNo + ' sıra numarası zaten kullanılıyor:</b> ' + esc(c.organizasyon.tamNumara) +
          ' – "' + esc(Records.adGoster(c.organizasyon)) + '". ' +
          '<button type="button" class="baglanti" data-islem="detay" data-id="' + esc(c.organizasyon.id) + '">Kaydı görüntüle</button>';
      } else if (c.silinmis && numaraDegisti) {
        sinif = 'uyari';
        mesaj = '<b>Dikkat:</b> ' + esc(tam) + ' numarası daha önce silinmiş "' + esc(Records.adGoster(c.silinmis)) + '" klasörüne aitti (' +
          esc(tarihGoster(c.silinmis.silinmeTarihi)) + '). Kaydederken onayınız istenecek.';
      } else {
        sinif = 'tamam';
        mesaj = '✓ ' + esc(tam) + ' numarası kullanılabilir.';
      }
      durum.className = 'durum-satiri gorunur ' + sinif;
      durum.innerHTML = mesaj;
    }

    function birimGuncelle() {
      var onEk = fOnEk.value.trim(), siraHam = fBSira.value.trim(), sira = Records.sayiAl(siraHam);
      var oniz = $('#bNumaraOnizleme'), durum = $('#cakismaDurumu');
      durum.className = 'durum-satiri'; durum.innerHTML = '';
      if (!onEk && !siraHam) { oniz.textContent = '—'; oniz.classList.add('bos'); return; }
      oniz.textContent = (onEk || '?') + '-' + (siraHam || '?');
      var onEkTamam = Records.ONEK_DESENI.test(onEk);
      oniz.classList.toggle('bos', !onEkTamam || sira === null);
      if (onEk && !onEkTamam) {
        durum.className = 'durum-satiri gorunur hata';
        durum.textContent = 'Ön ek harfle başlamalı; boşluk ve tire içermemeli (ör. isg).';
        return;
      }
      if (!onEkTamam || sira === null) return;
      var t = { daireId: dS.value, subeId: sS.value, kategoriId: cS.value, konumTuru: 'birim', onEk: onEk, klasorNo: sira };
      durumYaz(Records.cakismalar(t, duzenleme ? mevcut.id : null), Records.birimNumara(onEk, sira), sira);
    }

    // --- Canlı numara önizleme ve çakışma kontrolü
    function konumGuncelle() {
      if (birimMi) { birimGuncelle(); return; }
      var ham = numaraGirisleri.map(function (x) { return x.value.trim(); });
      var sayi = ham.map(Records.sayiAl);
      var onizleme = $('#numaraOnizleme');
      var durum = $('#cakismaDurumu');
      if (ham.every(function (x) { return x === ''; })) {
        onizleme.textContent = '—';
        onizleme.classList.add('bos');
      } else {
        onizleme.textContent = ham.map(function (x, i) { return x === '' ? '?' : (sayi[i] === null ? '✕' : sayi[i]); }).join('-');
        onizleme.classList.toggle('bos', sayi.some(function (x) { return x === null; }));
      }
      durum.className = 'durum-satiri';
      durum.innerHTML = '';
      if (sayi.some(function (x) { return x === null; })) return;

      var c = Records.cakismalar({
        daireId: dS.value, subeId: sS.value, kategoriId: cS.value, konumTuru: 'arsiv',
        odaNo: sayi[0], dolapNo: sayi[1], rafNo: sayi[2], klasorNo: sayi[3]
      }, duzenleme ? mevcut.id : null);
      durumYaz(c, sayi.join('-'), sayi[3]);
    }

    // --- Yazılabilir seçim kutuları: listede olmayan ad yazılırsa yeni kayıt eklenir
    comboBagla(dS, { olustur: function (ad, ileri) {
      var y = Records.daireEkle(ad);
      org.yenile({ daireId: y.id });
      bildir('"' + y.ad + '" daire başkanlığı eklendi.', 'basari');
      konumGuncelle();
      if (ileri) odakla(sS);
    } });
    comboBagla(sS, { olustur: function (ad, ileri) {
      var d = Records.daire(dS.value);
      if (!d) throw new Error('Önce daire başkanlığını seçin.');
      var y = Records.subeEkle(d.id, ad);
      org.yenile({ daireId: d.id, subeId: y.id });
      bildir('"' + y.ad + '" şube müdürlüğü eklendi.', 'basari');
      konumGuncelle();
      if (ileri) odakla(cS);
    } });
    comboBagla(cS, { olustur: function (ad, ileri) {
      var sb = Records.sube(sS.value);
      if (!sb) throw new Error('Önce şube müdürlüğünü seçin.');
      var y = Records.kategoriEkle(sb.id, ad);
      org.yenile({ daireId: sb.daireId, subeId: sb.id, kategoriId: y.id });
      bildir('"' + y.ad + '" kategorisi eklendi.', 'basari');
      konumGuncelle();
      if (ileri) (birimMi ? fKonumAdi : el.odaNo).focus();
    } });
    [dS, sS].forEach(function (x) {
      x.addEventListener('change', function () {
        // Üst seçim yapılınca bir sonraki kutuya geç
        if (odakBurada(x)) setTimeout(function () { odakla(x === dS ? sS : cS); }, 0);
      });
    });
    cS.addEventListener('change', function () {
      var hedef = birimMi ? (fKonumAdi.value ? (fOnEk.value ? fBSira : fOnEk) : fKonumAdi) : el.odaNo;
      if (cS.value && !hedef.value && odakBurada(cS)) setTimeout(function () { hedef.focus(); }, 0);
    });

    var koruKutusu = $('#konumKoru');
    if (koruKutusu) {
      koruKutusu.addEventListener('change', function () {
        try { Storage.guncelle(function (v) { v.ayarlar.konumKoru = koruKutusu.checked; }); } catch (e) { bildir(e.message, 'hata'); }
      });
    }

    // --- Hata gösterimi
    function hatalariTemizle() {
      $('#formHatalari').innerHTML = '';
      $$('.alan.hatali', form).forEach(function (a) { a.classList.remove('hatali'); });
      $$('.alan-hata[data-form-hata]', form).forEach(function (h) { h.remove(); });
    }

    function hatalariGoster(hatalar, baslik) {
      var ilk = null;
      hatalar.forEach(function (h) {
        var alanlar = (h.alan === 'konum' ? $$('.numara-girisleri .alan', form) : $$('.alan[data-alan="' + h.alan + '"]', form))
          .filter(function (a) { return a.offsetParent !== null; });
        alanlar.forEach(function (a) { a.classList.add('hatali'); if (!ilk) ilk = a; });
        if (h.alan !== 'konum' && alanlar[0]) {
          var m = document.createElement('div');
          m.className = 'alan-hata';
          m.setAttribute('data-form-hata', '');
          m.textContent = h.mesaj;
          alanlar[0].appendChild(m);
        }
      });
      $('#formHatalari').innerHTML = '<div class="hata-kutusu"><b>' + esc(baslik || 'Kayıt yapılamadı. Lütfen şunları kontrol edin:') + '</b><ul>' +
        hatalar.map(function (h) {
          return '<li>' + esc(h.mesaj) + (h.kayitId ? ' <button type="button" class="baglanti" data-islem="detay" data-id="' + esc(h.kayitId) + '">Kaydı görüntüle</button>' : '') + '</li>';
        }).join('') + '</ul></div>';
      if (ilk) {
        var odak = ilk.querySelector('.combo-girdi') || ilk.querySelector('input, select, textarea');
        if (odak && !odak.disabled) odak.focus();
      }
      window.scrollTo(0, 0);
    }

    function girdiTopla() {
      return {
        daireId: dS.value, subeId: sS.value, kategoriId: cS.value,
        konumTuru: tur(), konumAdi: fKonumAdi.value, onEk: fOnEk.value,
        odaNo: el.odaNo.value, dolapNo: el.dolapNo.value, rafNo: el.rafNo.value,
        klasorNo: birimMi ? fBSira.value : el.klasorNo.value,
        klasorAdi: el.klasorAdi.value, aciklama: el.aciklama.value,
        baslangicTarihi: el.baslangicTarihi.value, bitisTarihi: el.bitisTarihi.value, notlar: el.notlar.value
      };
    }

    function kaydet(silinmisOnay) {
      hatalariTemizle();
      var kayit;
      try {
        kayit = Records.klasorKaydet(girdiTopla(), duzenleme ? mevcut.id : null, { silinmisOnay: silinmisOnay });
      } catch (err) {
        if (err.kod === 'SILINMIS') {
          onay('Silinmiş numara',
            '<p><b>' + esc(err.silinmis.tamNumara) + '</b> numarası daha önce silinmiş "' + esc(Records.adGoster(err.silinmis)) +
            '" klasörüne aitti (silinme: ' + esc(tarihSaatGoster(err.silinmis.silinmeTarihi)) + ').</p>' +
            '<p>Bu numarayı yeni klasör için kullanmak istediğinizden emin misiniz?</p>',
            { onayMetni: 'Evet, bu numarayı kullan' }
          ).then(function (ok) { if (ok) kaydet(true); });
          return;
        }
        if (err.hatalar) {
          hatalariGoster(err.hatalar, err.kod === 'CAKISMA' ? 'Numara çakışması — kayıt yapılmadı:' : null);
          if (err.kod === 'CAKISMA') bildir('Numara çakışması! Kayıt yapılmadı.', 'hata');
        } else {
          hatalariGoster([{ alan: '', mesaj: err.message }]);
          bildir(err.message, 'hata');
        }
        return;
      }

      if (duzenleme) {
        bildir(kayit.tamNumara + ' numaralı kayıt güncellendi.', 'basari');
        geriDon();
        return;
      }

      bildir(kayit.tamNumara + ' kaydedildi.', 'basari');
      $('#sonKayitKutusu').innerHTML =
        '<div class="basari-kutusu"><span>✓ Son kaydedilen: <b>' + esc(kayit.tamNumara) + '</b> – ' + esc(kisalt(Records.adGoster(kayit), 80)) + '</span>' +
        '<span class="dugme-grup"><button type="button" class="dugme kucuk" data-islem="detay" data-id="' + esc(kayit.id) + '">Detay</button>' +
        '<button type="button" class="dugme kucuk" data-islem="duzenle" data-id="' + esc(kayit.id) + '">Düzenle</button></span></div>';
      formSifirla();
    }

    function formSifirla() {
      var a = Storage.veri().ayarlar;
      ['klasorNo', 'klasorAdi', 'aciklama', 'baslangicTarihi', 'bitisTarihi', 'notlar'].forEach(function (x) { el[x].value = ''; });
      fBSira.value = '';
      if (a.hizliKayit) {
        var koru = koruKutusu ? koruKutusu.checked : a.konumKoru;
        if (!koru) { el.odaNo.value = ''; el.dolapNo.value = ''; el.rafNo.value = ''; fKonumAdi.value = ''; fOnEk.value = ''; }
        konumGuncelle();
        if (birimMi) (koru ? fBSira : fKonumAdi).focus();
        else (koru ? el.klasorNo : el.odaNo).focus();
        if (!masaustu()) window.scrollTo(0, $('#sonKayitKutusu').offsetTop - 70);
      } else {
        el.odaNo.value = ''; el.dolapNo.value = ''; el.rafNo.value = ''; fKonumAdi.value = ''; fOnEk.value = '';
        org.yenile({});
        konumGuncelle();
        if (masaustu()) odakla(dS); else window.scrollTo(0, 0);
      }
    }

    form.addEventListener('submit', function (e) { e.preventDefault(); kaydet(false); });
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); kaydet(false); }
    });
    if (duzenleme) {
      $('#formIptal').addEventListener('click', geriDon);
    } else {
      $('#formTemizle').addEventListener('click', function () {
        hatalariTemizle();
        ['odaNo', 'dolapNo', 'rafNo', 'klasorNo', 'klasorAdi', 'aciklama', 'baslangicTarihi', 'bitisTarihi', 'notlar'].forEach(function (x) { el[x].value = ''; });
        fKonumAdi.value = ''; fOnEk.value = ''; fBSira.value = '';
        konumGuncelle();
        (birimMi ? fKonumAdi : el.odaNo).focus();
      });
    }

    konumGuncelle();
    // İlk boş zorunlu alana odaklan
    var odak = [dS, sS, cS].filter(function (s) { return !s.value && !s.disabled; })[0] ||
      (birimMi ? [fKonumAdi, fOnEk, fBSira] : numaraGirisleri).filter(function (i) { return !i.value; })[0] || el.klasorAdi;
    if (!dS.value) odak = dS;
    if (odak.tagName === 'SELECT') { if (masaustu()) odakla(odak); }
    else if (masaustu() || odak.hasAttribute('data-numara')) odak.focus();
  };

  // =================================================================
  // 3b. Toplu kayıt (kağıttaki listeden aktarım)
  // =================================================================
  var topluDurum = null;
  var TOPLU_ARSIV = [
    { a: 'oda', etiket: 'Oda' }, { a: 'dolap', etiket: 'Dolap' }, { a: 'raf', etiket: 'Raf' },
    { a: 'ilk', etiket: 'İlk sıra' }, { a: 'son', etiket: 'Son sıra' }
  ];
  var TOPLU_BIRIM = [
    { a: 'onEk', etiket: 'Ön ek', metin: true }, { a: 'ilk', etiket: 'İlk sıra' }, { a: 'son', etiket: 'Son sıra' }
  ];
  function topluAlanlar() { return topluDurum && topluDurum.konumTuru === 'birim' ? TOPLU_BIRIM : TOPLU_ARSIV; }

  function topluSifirla() {
    var ss = Storage.veri().ayarlar.sonSecim || {};
    topluDurum = {
      org: { daireId: ss.daireId || '', subeId: ss.subeId || '', kategoriId: ss.kategoriId || '' },
      satirlar: [{ oda: '', dolap: '', raf: '', onEk: '', ilk: '', son: '' }],
      konumTuru: 'arsiv', konumAdi: '',
      haric: '', klasorAdi: '', aciklama: '', plan: null
    };
  }

  GORUNUMLER.toplu = function () {
    if (!topluDurum) topluSifirla();
    var D = topluDurum;
    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>Toplu Kayıt (Kağıttan Aktarım)</h1>' +
      '<p>Kağıttaki listeyi raf raf girin; her satır o raftaki klasörlerin hepsini birden kaydeder.</p></div></div>' +
      '<div class="bilgi-kutusu"><b>Nasıl girilir?</b> Kağıtta raf etiketinin yazdığı her yer için bir satır doldurun. ' +
      'Örnek: <b>2-4-17</b> rafında 1’den 23’e kadar klasör varsa → Oda <b>2</b>, Dolap <b>4</b>, Raf <b>17</b>, İlk <b>1</b>, Son <b>23</b>. ' +
      'Sonraki raf <b>2-4-18</b> 24’ten başlıyorsa yeni satıra İlk <b>24</b> yazın. Oda kutusuna “2-4-17” yapıştırırsanız üç kutuya dağıtılır.</div>' +
      '<div class="kart"><h2>1. Kategori</h2><div class="form-izgara-3">' +
      '<div class="alan"><label for="tDaire">Daire Başkanlığı *</label><select class="girdi" id="tDaire"></select></div>' +
      '<div class="alan"><label for="tSube">Şube Müdürlüğü *</label><select class="girdi" id="tSube"></select></div>' +
      '<div class="alan"><label for="tKategori">Kategori *</label><select class="girdi" id="tKategori"></select></div>' +
      '</div><p class="kucuk-metin" style="margin:0">Kutulara yazarak arayabilirsiniz. Listede yoksa adını yazıp <b>+ ekle</b>’ye dokunun.</p></div>' +
      '<div class="kart"><h2>2. Konum ve sıra numaraları</h2>' +
      '<div class="tur-secici" role="radiogroup" aria-label="Klasörler nerede?">' +
      '<label><input type="radio" name="tTur" value="arsiv"' + (D.konumTuru !== 'birim' ? ' checked' : '') + '><span><b>Arşivde</b><small>Raf başına bir satır: oda, dolap, raf, ilk–son sıra</small></span></label>' +
      '<label><input type="radio" name="tTur" value="birim"' + (D.konumTuru === 'birim' ? ' checked' : '') + '><span><b>Arşiv dışında</b><small>Ön ek başına bir satır: isg, 1–40 → isg-1 … isg-40</small></span></label>' +
      '</div>' +
      '<div class="alan' + (D.konumTuru === 'birim' ? '' : ' gizli') + '" id="tKonumKap"><label for="tKonumAdi">Bulunduğu yer *</label>' +
      '<input class="girdi" id="tKonumAdi" list="tKonumListesi" maxlength="150" placeholder="Ör. Şube Müdürü Odası" autocomplete="off">' +
      '<datalist id="tKonumListesi">' + Records.kullanilanlar('konumAdi').map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
      '<div id="topluSatirlar"></div>' +
      '<button type="button" class="dugme" id="satirEkle" style="margin-top:6px">' + IKON.arti + 'Satır ekle</button>' +
      '<span class="kucuk-metin m-gizle" style="margin-left:10px">Son sıra kutusunda Enter → yeni satır</span></div>' +
      '<div class="kart"><h2>3. İsteğe bağlı</h2><div class="form-izgara-3">' +
      '<div class="alan"><label for="tHaric">Hariç tutulacak sıra numaraları</label><input class="girdi" id="tHaric" placeholder="ör. 70, 123-124" autocomplete="off">' +
      '<div class="alan-ipucu">Kağıtta işaretsiz / rafta olmayan numaralar</div></div>' +
      '<div class="alan"><label for="tAd">Ortak klasör adı</label><input class="girdi" id="tAd" maxlength="300" autocomplete="off"></div>' +
      '<div class="alan"><label for="tAciklama">Ortak açıklama</label><input class="girdi" id="tAciklama" maxlength="3000" autocomplete="off"></div>' +
      '</div></div>' +
      '<div id="topluOnizleme"></div>' +
      '<div class="kart" style="padding:0;box-shadow:none;border:0;background:none"><div class="form-alt" style="margin:0">' +
      '<span class="kucuk-metin m-gizle">Önce önizleme gösterilir, onaylamadan hiçbir şey kaydedilmez.</span>' +
      '<div class="dugme-grup"><button type="button" class="dugme" id="topluTemizle">Temizle</button>' +
      '<button type="button" class="dugme ana buyuk" id="topluOnizle">Önizle</button></div></div></div>';

    var tOrg = orgSecimleriKur($('#tDaire'), $('#tSube'), $('#tKategori'), D.org, ['Seçin…', 'Önce daire seçin', 'Önce şube seçin'], function () {
      D.org = { daireId: $('#tDaire').value, subeId: $('#tSube').value, kategoriId: $('#tKategori').value };
      planSil();
    });
    function tYeni(org, mesaj) {
      tOrg.yenile(org);
      D.org = { daireId: $('#tDaire').value, subeId: $('#tSube').value, kategoriId: $('#tKategori').value };
      planSil();
      bildir(mesaj, 'basari');
    }
    comboBagla($('#tDaire'), { olustur: function (ad, ileri) {
      var y = Records.daireEkle(ad);
      tYeni({ daireId: y.id }, '"' + y.ad + '" daire başkanlığı eklendi.');
      if (ileri) odakla($('#tSube'));
    } });
    comboBagla($('#tSube'), { olustur: function (ad, ileri) {
      if (!D.org.daireId) throw new Error('Önce daire başkanlığını seçin.');
      var y = Records.subeEkle(D.org.daireId, ad);
      tYeni({ daireId: D.org.daireId, subeId: y.id }, '"' + y.ad + '" şube müdürlüğü eklendi.');
      if (ileri) odakla($('#tKategori'));
    } });
    comboBagla($('#tKategori'), { olustur: function (ad) {
      if (!D.org.subeId) throw new Error('Önce şube müdürlüğünü seçin.');
      var y = Records.kategoriEkle(D.org.subeId, ad);
      tYeni({ daireId: D.org.daireId, subeId: D.org.subeId, kategoriId: y.id }, '"' + y.ad + '" kategorisi eklendi.');
    } });
    $('#tHaric').value = D.haric; $('#tAd').value = D.klasorAdi; $('#tAciklama').value = D.aciklama;
    $('#tKonumAdi').value = D.konumAdi;
    $('#tKonumAdi').addEventListener('input', function (e) { D.konumAdi = e.target.value; planSil(); });
    $$('input[name="tTur"]').forEach(function (rd) {
      rd.addEventListener('change', function () {
        if (!rd.checked) return;
        D.konumTuru = rd.value;
        $('#tKonumKap').classList.toggle('gizli', D.konumTuru !== 'birim');
        planSil();
        satirlariCiz(0, D.konumTuru === 'birim' ? 'onEk' : 'oda');
        if (D.konumTuru === 'birim' && !D.konumAdi) $('#tKonumAdi').focus();
      });
    });
    $('#tHaric').addEventListener('input', function (e) { D.haric = e.target.value; planSil(); });
    $('#tAd').addEventListener('input', function (e) { D.klasorAdi = e.target.value; planSil(); });
    $('#tAciklama').addEventListener('input', function (e) { D.aciklama = e.target.value; planSil(); });

    function planSil() {
      if (D.plan) { D.plan = null; $('#topluOnizleme').innerHTML = ''; }
    }

    function satirlariCiz(odakSatir, odakAlan) {
      $('#topluSatirlar').innerHTML = D.satirlar.map(function (st, i) {
        var onceki = D.satirlar[i - 1];
        var oneri = onceki && Records.sayiAl(onceki.son) !== null ? String(Records.sayiAl(onceki.son) + 1) : '';
        return '<div class="toplu-satir' + (D.konumTuru === 'birim' ? ' birim' : '') + '" data-i="' + i + '"><span class="toplu-no">' + (i + 1) + '</span>' +
          topluAlanlar().map(function (f) {
            return '<label><span>' + f.etiket + '</span><input class="girdi" data-a="' + f.a + '"' +
              (f.metin ? ' maxlength="15" autocapitalize="off" placeholder="isg"' : ' inputmode="numeric" maxlength="6"') + ' value="' +
              esc(st[f.a]) + '"' + (f.a === 'ilk' && oneri ? ' placeholder="' + oneri + '"' : '') + '></label>';
          }).join('') +
          '<button type="button" class="dugme kucuk tehlike toplu-sil" data-sil="' + i + '" title="Satırı sil" aria-label="Satırı sil">' + IKON.kapat + '</button></div>';
      }).join('');
      if (odakSatir !== undefined) {
        var el = $('.toplu-satir[data-i="' + odakSatir + '"] [data-a="' + odakAlan + '"]');
        if (el) el.focus();
      }
    }

    function satirEkle() {
      var son = D.satirlar[D.satirlar.length - 1] || {};
      // Oda ve dolap kullanıcının bir önceki satıra yazdığı değerden kopyalanır (değiştirilebilir)
      D.satirlar.push({ oda: son.oda || '', dolap: son.dolap || '', raf: '', onEk: son.onEk || '', ilk: '', son: '' });
      planSil();
      if (D.konumTuru === 'birim') satirlariCiz(D.satirlar.length - 1, son.onEk ? 'ilk' : 'onEk');
      else satirlariCiz(D.satirlar.length - 1, (son.oda && son.dolap) ? 'raf' : 'oda');
    }

    var kap = $('#topluSatirlar');
    kap.addEventListener('input', function (e) {
      var inp = e.target.closest('input[data-a]');
      if (!inp) return;
      if (inp.getAttribute('data-a') !== 'onEk') {
        var temiz = inp.value.replace(/\D/g, '');
        if (temiz !== inp.value) inp.value = temiz;
      }
      var i = +inp.closest('.toplu-satir').getAttribute('data-i');
      D.satirlar[i][inp.getAttribute('data-a')] = inp.value;
      planSil();
      // İlk sıra değişince sonraki satırın öneri metnini güncelle
      if (inp.getAttribute('data-a') === 'son') {
        var sonraki = $('.toplu-satir[data-i="' + (i + 1) + '"] [data-a="ilk"]');
        if (sonraki) sonraki.placeholder = inp.value ? String(+inp.value + 1) : '';
      }
    });
    kap.addEventListener('keydown', function (e) {
      var inp = e.target.closest('input[data-a]');
      if (!inp) return;
      var girdiler = $$('input[data-a]', kap);
      var j = girdiler.indexOf(inp);
      if (['-', '.', '/', ' ', ','].indexOf(e.key) !== -1) {
        e.preventDefault();
        if (girdiler[j + 1]) girdiler[j + 1].focus();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (inp.getAttribute('data-a') === 'son' && +inp.closest('.toplu-satir').getAttribute('data-i') === D.satirlar.length - 1) satirEkle();
        else if (girdiler[j + 1]) girdiler[j + 1].focus();
      }
    });
    kap.addEventListener('paste', function (e) {
      var inp = e.target.closest('input[data-a]');
      if (!inp) return;
      var metin = (e.clipboardData || window.clipboardData).getData('text');
      if (!/^\s*\d+(\s*[-./\\ ]\s*\d+){1,4}\s*$/.test(metin)) return;
      e.preventDefault();
      var i = +inp.closest('.toplu-satir').getAttribute('data-i');
      var alanlar = topluAlanlar().map(function (f) { return f.a; });
      var bas = alanlar.indexOf(inp.getAttribute('data-a'));
      metin.trim().split(/\s*[-./\\ ]\s*/).forEach(function (x, k) {
        if (alanlar[bas + k]) D.satirlar[i][alanlar[bas + k]] = x;
      });
      planSil();
      var sonrakiAlan = alanlar[Math.min(bas + metin.trim().split(/\s*[-./\\ ]\s*/).length, 4)];
      satirlariCiz(i, sonrakiAlan);
    });
    kap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sil]');
      if (!b) return;
      D.satirlar.splice(+b.getAttribute('data-sil'), 1);
      if (!D.satirlar.length) D.satirlar.push({ oda: '', dolap: '', raf: '', onEk: '', ilk: '', son: '' });
      planSil();
      satirlariCiz();
    });
    $('#satirEkle').addEventListener('click', satirEkle);
    $('#topluTemizle').addEventListener('click', function () {
      onay('Formu temizle', '<p>Girdiğiniz raf satırları silinecek. Kayıtlı klasörler etkilenmez.</p>', { onayMetni: 'Temizle' })
        .then(function (ok) { if (ok) { topluSifirla(); yenidenCiz(); } });
    });
    $('#topluOnizle').addEventListener('click', onizle);

    function onizle() {
      var plan = Records.topluPlan(D.org, D.satirlar, { haric: D.haric, klasorAdi: D.klasorAdi, aciklama: D.aciklama, konumTuru: D.konumTuru, konumAdi: D.konumAdi });
      D.plan = plan;
      var o = $('#topluOnizleme');
      if (plan.hatalar.length) {
        o.innerHTML = '<div class="hata-kutusu"><b>Önizleme yapılamadı, lütfen düzeltin:</b><ul>' +
          plan.hatalar.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul></div>';
        o.scrollIntoView({ block: 'center' });
        D.plan = null;
        return;
      }
      var sy = plan.sayac;
      o.innerHTML = '<div class="kart"><h2>Önizleme</h2>' +
        '<p><span class="etiket-rozet tamam">' + sy.yeni + ' klasör eklenecek</span> ' +
        (sy.cakisma ? '<span class="etiket-rozet hata">' + sy.cakisma + ' çakışma (atlanacak)</span> ' : '') +
        (sy.silinmis ? '<span class="etiket-rozet uyari">' + sy.silinmis + ' silinmiş numara</span> ' : '') +
        (sy.haric ? '<span class="etiket-rozet">' + sy.haric + ' hariç tutuldu</span>' : '') + '</p>' +
        '<div class="tablo-kap kartli-kap"><table class="tablo kartli"><thead><tr><th>Satır</th><th>Konum</th><th>Sıra aralığı</th><th>Numaralar</th><th>Durum</th></tr></thead><tbody>' +
        plan.gruplar.map(function (g) {
          var onek = g.birim ? g.onEk : g.oda + '-' + g.dolap + '-' + g.raf;
          var durum = (g.yeni ? '<span class="etiket-rozet tamam">' + g.yeni + ' yeni</span> ' : '') +
            (g.cakisma ? '<span class="etiket-rozet hata">' + g.cakisma + ' çakışma</span> ' : '') +
            (g.silinmis ? '<span class="etiket-rozet uyari">' + g.silinmis + ' silinmiş</span> ' : '') +
            (g.haric ? '<span class="etiket-rozet">' + g.haric + ' hariç</span>' : '');
          var sorun = g.sorunlar.length ? '<div class="org-yol" style="color:var(--hata);margin-top:4px">' +
            g.sorunlar.slice(0, 5).map(function (x) { return esc(x.mesaj); }).join('<br>') +
            (g.sorunlar.length > 5 ? '<br>… ve ' + (g.sorunlar.length - 5) + ' tane daha' : '') + '</div>' : '';
          return '<tr><td class="m-gizle">' + g.satir + '</td>' +
            '<td class="ad-hucre"><b>' + (g.birim ? esc(D.konumAdi) + ' · ön ek ' + esc(g.onEk) : 'Oda ' + g.oda + ' · Dolap ' + g.dolap + ' · Raf ' + g.raf) + '</b></td>' +
            '<td data-etiket="Sıra">' + g.ilk + (g.son !== g.ilk ? '–' + g.son : '') + '</td>' +
            '<td data-etiket="Numaralar"><b>' + onek + '-' + g.ilk + '</b>' + (g.son !== g.ilk ? ' … <b>' + onek + '-' + g.son + '</b>' : '') + '</td>' +
            '<td>' + durum + sorun + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (sy.silinmis ? '<label class="onay-kutusu" style="margin-top:12px"><input type="checkbox" id="silinmisDahil"> Daha önce silinmiş ' + sy.silinmis + ' numarayı da kaydet</label>' : '') +
        '<div class="form-alt" style="position:static;margin:14px 0 0;box-shadow:none;padding:12px 0 0">' +
        '<span class="kucuk-metin">Çakışan numaralar hiçbir durumda kaydedilmez.</span>' +
        '<div class="dugme-grup"><button type="button" class="dugme ana buyuk" id="topluKaydet"' + (sy.yeni || sy.silinmis ? '' : ' disabled') + '>' +
        sy.yeni + ' klasörü kaydet</button></div></div></div>';
      var sd = $('#silinmisDahil');
      if (sd) sd.addEventListener('change', function () {
        $('#topluKaydet').textContent = (sy.yeni + (sd.checked ? sy.silinmis : 0)) + ' klasörü kaydet';
      });
      $('#topluKaydet').addEventListener('click', kaydetToplu);
      o.scrollIntoView({ block: 'start' });
    }

    function kaydetToplu() {
      if (!D.plan) return;
      var dahil = !!($('#silinmisDahil') && $('#silinmisDahil').checked);
      try {
        var r = Records.topluKaydet(D.plan, dahil);
        var kategori = Records.kategori(D.org.kategoriId);
        topluSifirla();
        modalAc({
          baslik: 'Toplu kayıt tamamlandı',
          govde: '<p class="basari-kutusu" style="display:block"><b>' + r.eklenen + '</b> klasör kaydedildi' +
            (kategori ? ' (' + esc(kategori.ad) + ')' : '') + '.</p>' +
            (r.atlanan ? '<p class="hata-kutusu">' + r.atlanan + ' numara bu arada başka bir kayıtla çakıştığı için atlandı.</p>' : '') +
            '<p class="kucuk-metin">Kağıttaki bir sonraki sayfaya (kategoriye) geçebilirsiniz. Toplu girişten sonra JSON yedeği almanız önerilir.</p>',
          butonlar: [{ metin: 'JSON yedeği al', deger: 'yedek' }, { metin: 'Fiziksel arşivde gör', deger: 'arsiv' }, { metin: 'Yeni sayfa gir', deger: 'yeni', sinif: 'ana' }]
        }).then(function (d) {
          if (d === 'yedek') { jsonYedekAl(); yenidenCiz(); }
          else if (d === 'arsiv') git('fiziksel');
          else yenidenCiz();
        });
      } catch (e) {
        bildir(e.message, 'hata');
      }
    }

    satirlariCiz();
    if (D.plan) onizle();
  };

  // =================================================================
  // 4b. Taşıma (tek klasör veya toplu)
  // =================================================================
  var tasimaDurum = { konumTuru: '', odaNo: '', dolapNo: '', rafNo: '', konumAdi: '', onEk: '', siraModu: 'koru', baslangic: '' };

  GORUNUMLER.tasi = function () {
    var idler = seciliIdler();
    if (!idler.length) {
      icerik.innerHTML = '<div class="sayfa-baslik"><div><h1>Klasör Taşı</h1></div></div><div class="kart">' +
        bosDurum('Taşınacak klasör seçilmedi', 'Klasör Ara veya Klasör Listesi’nde klasörlerin yanındaki kutuları işaretleyin; tek klasör için detay penceresindeki “Taşı”ya, bir rafın tamamı için Fiziksel Arşiv’deki “Rafı taşı”ya dokunun.',
          '<a class="dugme ana" href="#/liste">Klasör Listesi’ne git</a>') + '</div>';
      return;
    }
    var klasorlerim = idler.map(Records.klasor).sort(Search.numaraKarsilastir);
    var T = tasimaDurum;
    var hepsiDisarida = klasorlerim.every(function (k) { return !Records.arsivMi(k); });
    if (!T.konumTuru) T.konumTuru = hepsiDisarida ? 'birim' : 'arsiv';
    var tek = klasorlerim.length === 1;

    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>' + (tek ? 'Klasörü Taşı' : klasorlerim.length + ' Klasörü Taşı') + '</h1>' +
      '<p>Yeni yeri girin. Boş bıraktığınız alanlar klasörün mevcut değeriyle aynı kalır. Önce önizleme gösterilir.</p></div></div>' +
      '<div class="kart"><h2>Seçilen klasörler</h2><div class="tasi-liste">' +
      klasorlerim.slice(0, 60).map(function (k) {
        return '<span class="tasi-oge"><b>' + esc(k.tamNumara) + '</b> ' + esc(kisalt(Records.adGoster(k), 40)) + '</span>';
      }).join('') + (klasorlerim.length > 60 ? '<span class="tasi-oge">… ve ' + (klasorlerim.length - 60) + ' klasör daha</span>' : '') +
      '</div><button type="button" class="baglanti" id="secimiBirak" style="margin-top:8px">Seçimi temizle ve vazgeç</button></div>' +

      '<div class="kart"><h2>Yeni yer</h2>' +
      '<div class="tur-secici" role="radiogroup">' +
      '<label><input type="radio" name="mTur" value="arsiv"' + (T.konumTuru === 'arsiv' ? ' checked' : '') + '><span><b>Arşivde</b><small>Oda · Dolap · Raf</small></span></label>' +
      '<label><input type="radio" name="mTur" value="birim"' + (T.konumTuru === 'birim' ? ' checked' : '') + '><span><b>Arşiv dışında</b><small>Bulunduğu yer · ön ek</small></span></label></div>' +
      '<div id="mArsiv" class="form-izgara-3' + (T.konumTuru === 'arsiv' ? '' : ' gizli') + '">' +
      '<div class="alan"><label for="mOda">Oda</label><input class="girdi" id="mOda" inputmode="numeric" maxlength="6" placeholder="Boş = aynı kalır"></div>' +
      '<div class="alan"><label for="mDolap">Dolap</label><input class="girdi" id="mDolap" inputmode="numeric" maxlength="6" placeholder="Boş = aynı kalır"></div>' +
      '<div class="alan"><label for="mRaf">Raf</label><input class="girdi" id="mRaf" inputmode="numeric" maxlength="6" placeholder="Boş = aynı kalır"></div></div>' +
      '<div id="mBirim" class="form-izgara-2' + (T.konumTuru === 'birim' ? '' : ' gizli') + '">' +
      '<div class="alan"><label for="mKonum">Bulunduğu yer</label><input class="girdi" id="mKonum" list="mKonumListesi" maxlength="150" placeholder="Boş = aynı kalır"></div>' +
      '<div class="alan"><label for="mOnEk">Ön ek</label><input class="girdi" id="mOnEk" maxlength="15" autocapitalize="off" placeholder="Boş = aynı kalır (ör. isg)"></div>' +
      '<datalist id="mKonumListesi">' + Records.kullanilanlar('konumAdi').map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
      '<h3 style="margin-top:6px">Sıra numaraları</h3>' +
      '<label class="onay-kutusu" style="display:flex;margin-bottom:6px"><input type="radio" name="mSira" value="koru"' + (T.siraModu !== 'yeni' ? ' checked' : '') + '> Mevcut sıra numaralarını koru</label>' +
      '<label class="onay-kutusu" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><input type="radio" name="mSira" value="yeni"' + (T.siraModu === 'yeni' ? ' checked' : '') + '> Yeni sıra numarası ver, başlangıç:' +
      '<input class="girdi" id="mBas" inputmode="numeric" maxlength="6" style="width:110px;min-height:36px" placeholder="ör. 61"></label>' +
      '<p class="kucuk-metin">Yeni numara seçerseniz klasörler mevcut sıralarına göre başlangıç numarasından itibaren art arda numaralanır.</p>' +
      '</div>' +
      '<div id="tasiOnizleme"></div>' +
      '<div class="kart" style="padding:0;box-shadow:none;border:0;background:none"><div class="form-alt" style="margin:0">' +
      '<span class="kucuk-metin m-gizle">Taşınan klasörlerin eski numaraları kayıtta saklanır ve aramada bulunur.</span>' +
      '<div class="dugme-grup"><button type="button" class="dugme" id="tasiVazgec">Vazgeç</button>' +
      '<button type="button" class="dugme ana buyuk" id="tasiOnizle">Önizle</button></div></div></div>';

    var alanlar = { mOda: 'odaNo', mDolap: 'dolapNo', mRaf: 'rafNo', mKonum: 'konumAdi', mOnEk: 'onEk', mBas: 'baslangic' };
    Object.keys(alanlar).forEach(function (id) {
      var el = $('#' + id);
      el.value = T[alanlar[id]] || '';
      el.addEventListener('input', function () {
        if (el.getAttribute('inputmode') === 'numeric') el.value = el.value.replace(/\D/g, '');
        T[alanlar[id]] = el.value;
        if (id === 'mBas' && el.value) { T.siraModu = 'yeni'; $('input[name="mSira"][value="yeni"]').checked = true; }
        $('#tasiOnizleme').innerHTML = '';
      });
    });
    $$('input[name="mTur"]').forEach(function (rd) {
      rd.addEventListener('change', function () {
        T.konumTuru = rd.value;
        $('#mArsiv').classList.toggle('gizli', rd.value !== 'arsiv');
        $('#mBirim').classList.toggle('gizli', rd.value !== 'birim');
        $('#tasiOnizleme').innerHTML = '';
      });
    });
    $$('input[name="mSira"]').forEach(function (rd) {
      rd.addEventListener('change', function () { T.siraModu = rd.value; $('#tasiOnizleme').innerHTML = ''; if (rd.value === 'yeni') $('#mBas').focus(); });
    });
    function bitir() {
      secim = {};
      tasimaDurum = { konumTuru: '', odaNo: '', dolapNo: '', rafNo: '', konumAdi: '', onEk: '', siraModu: 'koru', baslangic: '' };
    }
    $('#secimiBirak').addEventListener('click', function () { bitir(); geriDon(); });
    $('#tasiVazgec').addEventListener('click', function () { bitir(); geriDon(); });

    $('#tasiOnizle').addEventListener('click', function () {
      var plan = Records.tasimaPlani(seciliIdler(), T);
      var o = $('#tasiOnizleme');
      if (plan.hatalar.length) {
        o.innerHTML = '<div class="hata-kutusu"><b>Önizleme yapılamadı:</b><ul>' + plan.hatalar.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul></div>';
        return;
      }
      var sy = plan.sayac;
      var ROZET = { tasinacak: ['tamam', 'Taşınacak'], cakisma: ['hata', 'Çakışma'], ayni: ['', 'Değişmiyor'], eksik: ['uyari', 'Bilgi eksik'] };
      o.innerHTML = '<div class="kart"><h2>Önizleme</h2><p>' +
        '<span class="etiket-rozet tamam">' + sy.tasinacak + ' taşınacak</span> ' +
        (sy.cakisma ? '<span class="etiket-rozet hata">' + sy.cakisma + ' çakışma (taşınmayacak)</span> ' : '') +
        (sy.eksik ? '<span class="etiket-rozet uyari">' + sy.eksik + ' bilgi eksik</span> ' : '') +
        (sy.ayni ? '<span class="etiket-rozet">' + sy.ayni + ' yeri değişmiyor</span>' : '') + '</p>' +
        '<div class="tablo-kap kartli-kap" style="max-height:420px;overflow:auto"><table class="tablo kartli"><thead><tr><th>Eski numara</th><th></th><th>Yeni numara</th><th>Klasör</th><th>Durum</th></tr></thead><tbody>' +
        plan.satirlar.map(function (x) {
          var rz = ROZET[x.durum];
          return '<tr><td class="ad-hucre"><b>' + esc(x.k.tamNumara) + '</b></td><td class="m-gizle">→</td>' +
            '<td data-etiket="Yeni"><b>' + esc(x.yeni.tamNumara || '?') + '</b>' + (x.yeni.konumTuru === 'birim' && x.yeni.konumAdi ? ' <span class="kucuk-metin">(' + esc(x.yeni.konumAdi) + ')</span>' : '') + '</td>' +
            '<td data-etiket="Klasör">' + esc(kisalt(Records.adGoster(x.k), 50)) + '</td>' +
            '<td><span class="etiket-rozet ' + rz[0] + '">' + rz[1] + '</span>' + (x.mesaj ? '<div class="org-yol" style="color:var(--' + (x.durum === 'cakisma' ? 'hata' : 'metin-2') + ')">' + esc(x.mesaj) + '</div>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="form-alt" style="position:static;margin:14px 0 0;box-shadow:none;padding:12px 0 0"><span class="kucuk-metin">Çakışan ve bilgisi eksik klasörler taşınmaz.</span>' +
        '<div class="dugme-grup"><button type="button" class="dugme ana buyuk" id="tasiUygula"' + (sy.tasinacak ? '' : ' disabled') + '>' + sy.tasinacak + ' klasörü taşı</button></div></div></div>';
      o.scrollIntoView({ block: 'start' });
      $('#tasiUygula').addEventListener('click', function () {
        try {
          var sonuc = Records.tasimaUygula(plan);
          var ilk = plan.satirlar.filter(function (x) { return x.durum === 'tasinacak'; })[0];
          bitir();
          bildir(sonuc.tasinan + ' klasör taşındı' + (sonuc.atlanan ? ', ' + sonuc.atlanan + ' klasör çakışma nedeniyle taşınmadı' : '') + '.', 'basari', 5000);
          var k = ilk ? Records.klasor(ilk.k.id) : null;
          if (k) location.hash = rafAdresi(k, tek); else git('liste');
        } catch (e) { bildir(e.message, 'hata'); }
      });
    });
  };

  // =================================================================
  // 4. Klasör listesi
  // =================================================================
  var listeDurum = { filtre: { daireId: '', subeId: '', kategoriId: '' }, siralama: { alan: 'numara', yon: 1 }, sayfa: 1 };
  var SAYFA_BOYUTU = 50;

  GORUNUMLER.liste = function () {
    var f = listeDurum.filtre;
    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>Klasör Listesi</h1><p>Bütün klasör kayıtları. Sütun başlıklarına tıklayarak sıralayabilirsiniz.</p></div>' +
      '<div class="dugme-grup"><button type="button" class="dugme" id="listeCsv">' + IKON.indir + 'CSV indir</button>' +
      '<a class="dugme ana" href="#/yeni">' + IKON.arti + 'Yeni klasör</a></div></div>' +
      '<div class="kart" style="padding:14px 16px"><div class="form-izgara-3">' +
      '<div class="alan" style="margin:0"><label for="lDaire">Daire başkanlığı</label><select class="girdi" id="lDaire"></select></div>' +
      '<div class="alan" style="margin:0"><label for="lSube">Şube müdürlüğü</label><select class="girdi" id="lSube"></select></div>' +
      '<div class="alan" style="margin:0"><label for="lKategori">Kategori</label><select class="girdi" id="lKategori"></select></div>' +
      '</div></div>' +
      '<div id="listeSonuc"></div>';

    var lOrg = orgSecimleriKur($('#lDaire'), $('#lSube'), $('#lKategori'), f, ['Tümü', 'Tümü', 'Tümü'], function () {
      f.daireId = $('#lDaire').value; f.subeId = $('#lSube').value; f.kategoriId = $('#lKategori').value;
      listeDurum.sayfa = 1;
      listeCiz();
    });
    ['#lDaire', '#lSube', '#lKategori'].forEach(function (x) { comboBagla($(x)); });
    $('#listeCsv').addEventListener('click', function () {
      try {
        var n = Backup.csvDisaAktar();
        bildir(n + ' kayıt CSV olarak indirildi.', 'basari');
      } catch (e) { bildir(e.message, 'hata'); }
    });
    $('#listeSonuc').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-sirala]');
      if (th) {
        var alan = th.getAttribute('data-sirala');
        if (alan === 'konum') alan = 'numara';
        if (listeDurum.siralama.alan === alan) listeDurum.siralama.yon *= -1;
        else listeDurum.siralama = { alan: alan, yon: 1 };
        listeCiz();
        return;
      }
      var s = e.target.closest('[data-sayfa]');
      if (s) { listeDurum.sayfa = parseInt(s.getAttribute('data-sayfa'), 10); listeCiz(); window.scrollTo(0, 0); }
    });
    listeCiz();
  };

  function listeCiz() {
    var kap = $('#listeSonuc');
    if (!Storage.veri().klasorler.length) {
      kap.innerHTML = '<div class="kart">' + bosDurum('Henüz kayıtlı klasör yok', '',
        '<a class="dugme ana" href="#/yeni">' + IKON.arti + 'İlk klasörü kaydet</a>') + '</div>';
      return;
    }
    var liste = Search.sirala(Search.ara('', listeDurum.filtre), listeDurum.siralama.alan, listeDurum.siralama.yon);
    var toplamSayfa = Math.max(1, Math.ceil(liste.length / SAYFA_BOYUTU));
    if (listeDurum.sayfa > toplamSayfa) listeDurum.sayfa = toplamSayfa;
    var s = listeDurum.sayfa;
    var parca = liste.slice((s - 1) * SAYFA_BOYUTU, s * SAYFA_BOYUTU);
    var sayfalama = toplamSayfa > 1
      ? '<div class="sayfalama"><button type="button" class="dugme kucuk" data-sayfa="' + (s - 1) + '"' + (s === 1 ? ' disabled' : '') + '>‹ Önceki</button>' +
        '<span>Sayfa ' + s + ' / ' + toplamSayfa + '</span>' +
        '<button type="button" class="dugme kucuk" data-sayfa="' + (s + 1) + '"' + (s === toplamSayfa ? ' disabled' : '') + '>Sonraki ›</button></div>' : '';
    kap.innerHTML = '<div class="sonuc-bilgi"><span><b>' + sayiBicim(liste.length) + '</b> klasör</span></div>' +
      (liste.length ? klasorTablosu(parca, { siralama: listeDurum.siralama, sil: true, secim: true }) : '<div class="kart">' + bosDurum('Bu filtreye uygun klasör yok') + '</div>') +
      sayfalama;
  }

  // =================================================================
  // 5. Fiziksel arşiv rehberi (oda → dolap → raf → klasör)
  // =================================================================
  GORUNUMLER.fiziksel = function (p) {
    var oda = p.oda !== undefined ? Records.sayiAl(p.oda) : null;
    var dolap = oda !== null && p.dolap !== undefined ? Records.sayiAl(p.dolap) : null;
    var raf = dolap !== null && p.raf !== undefined ? Records.sayiAl(p.raf) : null;
    var disKonum = p.konum !== undefined && p.konum !== '' ? p.konum : null;
    if (disKonum !== null) { oda = null; dolap = null; raf = null; }

    var ekmek = '<nav class="ekmek" aria-label="Konum">';
    var parcalar = [{ metin: 'Bütün odalar', adres: '#/fiziksel' }];
    if (disKonum !== null) parcalar.push({ metin: disKonum + ' (arşiv dışı)', adres: '' });
    if (oda !== null) parcalar.push({ metin: 'Oda ' + oda, adres: '#/fiziksel?oda=' + oda });
    if (dolap !== null) parcalar.push({ metin: 'Dolap ' + dolap, adres: '#/fiziksel?oda=' + oda + '&dolap=' + dolap });
    if (raf !== null) parcalar.push({ metin: 'Raf ' + raf, adres: '' });
    ekmek += parcalar.map(function (x, i) {
      return i === parcalar.length - 1 ? '<span class="simdiki">' + esc(x.metin) + '</span>' : '<a href="' + x.adres + '">' + esc(x.metin) + '</a><span class="ayrac">›</span>';
    }).join('') + '</nav>';

    var govde;
    function kartlar(liste, etiket, altEtiket, adres) {
      if (!liste.length) return '<div class="kart">' + bosDurum('Burada kayıtlı klasör yok') + '</div>';
      return '<div class="konum-izgara">' + liste.map(function (x) {
        return '<a class="konum-kart" href="' + adres(x) + '"><div class="ad">' + etiket + ' ' + x.no + '</div><div class="alt">' + altEtiket(x) + '</div></a>';
      }).join('') + '</div>';
    }

    // --- Dolap çizimi yardımcıları
    var v = Storage.veri();
    var RENKLER = ['#2f5d9e', '#b5651d', '#2e7d5b', '#8e3b7a', '#b03a2e', '#1f8a99', '#7a6a1f', '#5b6b7d', '#c27c0e', '#4a4fa3'];
    var kategoriSira = {};
    v.kategoriler.forEach(function (c, i) { kategoriSira[c.id] = i; });
    function renk(k) { return RENKLER[(kategoriSira[k.kategoriId] || 0) % RENKLER.length]; }
    function boy(k) { return 84 + ((k.klasorNo * 37 + k.rafNo * 11) % 15); }   // sırt yüksekliği hafif değişken

    function sirt(k) {
      return '<button type="button" class="sirt' + (p.vurgu === k.id ? ' vurgulu' : '') + '" data-islem="detay" data-id="' + esc(k.id) + '"' +
        ' style="--r:' + renk(k) + ';--h:' + boy(k) + '%" title="' + esc(k.tamNumara + ' – ' + Records.adGoster(k)) + '"><span>' + k.klasorNo + '</span></button>';
    }

    function rafNumaralari(klasorler) {
      var nolar = {};
      klasorler.forEach(function (k) { nolar[k.rafNo] = true; });
      var liste = Object.keys(nolar).map(Number).sort(function (a, b) { return a - b; });
      if (!liste.length) return [];
      var ilk = liste[0], son = liste[liste.length - 1];
      if (son - ilk > 40) return liste;              // çok büyük boşlukları çizme
      var tum = [];
      for (var n = ilk; n <= son; n++) tum.push(n);   // aradaki boş rafları da göster
      return tum;
    }

    function lejant(klasorler) {
      var goruldu = {}, parcalar = [];
      klasorler.forEach(function (k) {
        if (goruldu[k.kategoriId]) return;
        goruldu[k.kategoriId] = true;
        var x = Search.bilgi(k.id);
        parcalar.push('<span class="lejant-oge"><i style="background:' + renk(k) + '"></i>' + esc(x ? x.kategoriAd : '') + '</span>');
      });
      return parcalar.length ? '<div class="lejant">' + parcalar.join('') + '</div>' : '';
    }

    function aralik(a, b) { var l = []; for (var n = a; n <= b; n++) l.push(n); return l; }

    /** Bir raf: klasör sırtları + kapasiteye göre boş yerler + doluluk */
    function rafHtml(o, d, r, l, kap) {
      l = (l || []).slice().sort(function (a, b) { return a.klasorNo - b.klasorNo; });
      var bosYer = kap ? Math.max(0, Math.min(kap - l.length, 60)) : 0;
      var fazla = kap && l.length > kap;
      var bosluk = '';
      for (var i = 0; i < bosYer; i++) bosluk += '<span class="bos-yer"></span>';
      return '<div class="raf-bolme' + (l.length ? '' : ' bos') + '">' +
        '<a class="raf-etiket" href="#/fiziksel?oda=' + o + '&dolap=' + d + '&raf=' + r + '" title="Rafı aç"><b>Raf ' + r + '</b>' +
        '<small class="' + (fazla ? 'fazla' : (kap && l.length === kap ? 'tam' : '')) + '">' + l.length + (kap ? '/' + kap : '') + '</small></a>' +
        '<div class="raf-ic">' + l.map(sirt).join('') + bosluk + (!l.length && !kap ? '<span class="raf-bos">boş</span>' : '') + '</div></div>';
    }

    function yuzCiz(o, d, baslik, raflar, rafGrup, kap) {
      var sayi = raflar.reduce(function (t, r) { return t + (rafGrup[r] ? rafGrup[r].length : 0); }, 0);
      return '<div class="dolap yuz' + (kap || raflar.length > 10 ? ' yogun' : '') + '"><div class="dolap-ust">' + baslik +
        '<span>Raf ' + raflar[0] + (raflar.length > 1 ? '–' + raflar[raflar.length - 1] : '') + ' · ' + sayi + (kap ? ' / ' + (kap * raflar.length) : '') + ' klasör</span></div>' +
        raflar.map(function (r) { return rafHtml(o, d, r, rafGrup[r], kap); }).join('') + '<div class="dolap-ayak"></div></div>';
    }

    /** Tam boy dolap. Düzen tanımlıysa ön ve arka yüz ayrı çizilir; değilse kayıtlı raflar gösterilir. */
    function dolapCiz(o, d, klasorler) {
      var ay = Records.dolapAyari(o, d);
      var rafGrup = {};
      klasorler.forEach(function (k) { (rafGrup[k.rafNo] = rafGrup[k.rafNo] || []).push(k); });
      var kap = ay.kapasite;
      if (!ay.onRaf) {
        var rl = rafNumaralari(klasorler);
        return '<div class="dolap-yuzler tek">' + yuzCiz(o, d, 'Oda ' + o + ' · Dolap ' + d, rl, rafGrup, kap) + '</div>';
      }
      var son = ay.onRaf + (ay.arkaRaf || 0);
      var disinda = Object.keys(rafGrup).map(Number).filter(function (r) { return r > son; }).sort(function (a, b) { return a - b; });
      return '<div class="dolap-yuzler">' +
        yuzCiz(o, d, 'Ön yüz', aralik(1, ay.onRaf), rafGrup, kap) +
        (ay.arkaRaf ? yuzCiz(o, d, 'Arka yüz', aralik(ay.onRaf + 1, son), rafGrup, kap) : '') +
        '</div>' +
        (disinda.length ? '<div class="uyari-kutusu" style="margin-top:12px"><span>Raf ' + disinda.join(', ') + ' bu dolabın tanımlı raf sayısını (' + son +
          ') aşıyor. Dolap düzenini kontrol edin.</span></div>' + '<div class="dolap-yuzler tek">' + yuzCiz(o, d, 'Tanımlı rafların dışında', disinda, rafGrup, kap) + '</div>' : '');
    }

    /** Küçük dolap (oda görünümü) */
    function miniDolap(o, d, klasorler) {
      var ay = Records.dolapAyari(o, d);
      var rafGrup = {};
      klasorler.forEach(function (k) { (rafGrup[k.rafNo] = rafGrup[k.rafNo] || []).push(k); });
      function miniYuz(raflar) {
        return '<div class="dolap mini' + (raflar.length > 10 ? ' yogun' : '') + '">' + raflar.map(function (r) {
          var l = (rafGrup[r] || []).sort(function (a, b) { return a.klasorNo - b.klasorNo; });
          return '<div class="raf-bolme"><div class="raf-ic">' + l.slice(0, 60).map(function (k) {
            return '<i style="background:' + renk(k) + ';height:' + boy(k) + '%"></i>';
          }).join('') + '</div></div>';
        }).join('') + '<div class="dolap-ayak"></div></div>';
      }
      var govdeMini, kapasiteMetni = '';
      if (ay.onRaf) {
        govdeMini = '<div class="mini-yuzler">' + miniYuz(aralik(1, ay.onRaf)) + (ay.arkaRaf ? miniYuz(aralik(ay.onRaf + 1, ay.onRaf + ay.arkaRaf)) : '') + '</div>';
        if (ay.kapasite) kapasiteMetni = ' / ' + sayiBicim(ay.kapasite * (ay.onRaf + (ay.arkaRaf || 0)));
      } else {
        govdeMini = miniYuz(rafNumaralari(klasorler));
      }
      var dolu = Object.keys(rafGrup).length;
      return '<a class="mini-dolap-kap" href="#/fiziksel?oda=' + o + '&dolap=' + d + '">' + govdeMini +
        '<div class="mini-ad">Dolap ' + d + '</div><div class="mini-alt">' + dolu + ' raf dolu · ' +
        sayiBicim(klasorler.length) + kapasiteMetni + ' klasör</div></a>';
    }

    /** Dolap düzeni ayar penceresi (hiçbir alan zorunlu değil) */
    function dolapAyarPenceresi(o, d) {
      var ay = Records.dolapAyari(o, d), oz = ay.ozel || {}, gv = ay.varsayilan || {};
      function alan(id, etiket, a) {
        var deger = oz[a] !== null && oz[a] !== undefined ? oz[a] : '';
        var ph = gv[a] ? 'Boş = genel ayar (' + gv[a] + ')' : 'Boş bırakılabilir';
        return '<div class="alan"><label for="' + id + '">' + etiket + '</label><input class="girdi" id="' + id + '" inputmode="numeric" maxlength="4" value="' + deger + '" placeholder="' + ph + '"></div>';
      }
      modalAc({
        baslik: 'Oda ' + o + ' · Dolap ' + d + ' düzeni',
        govde: '<p class="kucuk-metin">Hepsi isteğe bağlıdır. Boş bıraktığınız alanlar için Ayarlar’daki genel değer kullanılır. ' +
          'Arka yüz rafları ön yüzden devam ederek numaralanır (ör. ön 1–15, arka 16–30).</p>' +
          alan('daOn', 'Ön yüz raf sayısı', 'onRaf') + alan('daArka', 'Arka yüz raf sayısı (tek yüzlüyse 0)', 'arkaRaf') +
          alan('daKap', 'Raf başına sığan klasör (ortalama)', 'kapasite') +
          '<div class="alan-hata gizli" id="daHata"></div>',
        butonlar: [{ metin: 'Vazgeç', deger: 'hayir' }, { metin: 'Kaydet', deger: 'evet', sinif: 'ana' }],
        dogrula: function (deger, kok) {
          if (deger !== 'evet') return true;
          try {
            Records.dolapAyariKaydet(o, d, { onRaf: $('#daOn', kok).value, arkaRaf: $('#daArka', kok).value, kapasite: $('#daKap', kok).value });
            return true;
          } catch (e) {
            var h = $('#daHata', kok); h.textContent = e.message; h.classList.remove('gizli');
            return false;
          }
        }
      }).then(function (x) { if (x === 'evet') { bildir('Dolap düzeni kaydedildi.', 'basari'); yenidenCiz(); } });
    }

    function dolapDuzenMetni(o, d) {
      var ay = Records.dolapAyari(o, d);
      var parca = [];
      parca.push(ay.onRaf ? 'Ön yüz ' + ay.onRaf + ' raf' : 'Raf sayısı girilmemiş');
      if (ay.onRaf) parca.push(ay.arkaRaf ? 'Arka yüz ' + ay.arkaRaf + ' raf' : 'Tek yüz');
      parca.push(ay.kapasite ? 'Raf başına ' + ay.kapasite + ' klasör' : 'Raf kapasitesi girilmemiş');
      return parca.join(' · ') + (ay.ozel ? '' : ' <span class="kucuk-metin">(genel ayar)</span>');
    }

    /** Sıkışık klasör listesi */
    function sikListe(klasorler) {
      return '<div class="sik-liste secim-alani">' + klasorler.map(function (k) {
        var x = Search.bilgi(k.id);
        return '<div class="sik-satir' + (p.vurgu === k.id ? ' vurgulu' : '') + (secim[k.id] ? ' secili' : '') + '" id="satir-' + esc(k.id) + '" data-islem="detay" data-id="' + esc(k.id) + '" role="button" tabindex="0">' +
          '<i class="sik-renk" style="background:' + renk(k) + '"></i>' + secimKutusu(k.id) +
          '<b class="sik-sira">' + k.klasorNo + '</b>' +
          '<button type="button" class="numara-rozet sik-no" data-islem="kopyala" data-no="' + esc(k.tamNumara) + '" title="Kopyala">' + esc(k.tamNumara) + '</button>' +
          '<span class="sik-ad">' + esc(Records.adGoster(k)) + '</span>' +
          '<span class="sik-kat">' + esc(x ? x.kategoriAd : '') + '</span></div>';
      }).join('') + '</div>';
    }

    function klasorleriAl(f) { return v.klasorler.filter(f); }

    if (!v.klasorler.length) {
      govde = '<div class="kart">' + bosDurum('Henüz kayıtlı klasör yok', 'Klasör kaydettikçe odalar, dolaplar ve raflar burada otomatik olarak görünür.',
        '<a class="dugme ana" href="#/yeni">' + IKON.arti + 'Yeni klasör kaydı</a>') + '</div>';
    } else if (disKonum !== null) {
      var buradakiler = Records.konumdakiler(disKonum);
      govde = '<div class="kart-baslik"><h2 style="margin:0">' + esc(disKonum) + ' – ' + buradakiler.length + ' klasör</h2>' +
        '<a class="dugme" href="#/yeni?konum=' + encodeURIComponent(disKonum) + (buradakiler[0] ? '&onek=' + encodeURIComponent(buradakiler[0].onEk) : '') + '">' +
        IKON.arti + 'Bu yere klasör ekle</a></div>' +
        '<p class="kucuk-metin" style="margin-top:0">Bu klasörler arşiv odası dışında duruyor ve kendi ön ekleriyle numaralanıyor.</p>';
      if (!buradakiler.length) {
        govde += '<div class="kart">' + bosDurum('Bu konumda kayıtlı klasör yok') + '</div>';
      } else {
        var onGrup = {}, sirasi = [];
        buradakiler.forEach(function (k) {
          var a = Search.normalize(k.onEk);
          if (!onGrup[a]) { onGrup[a] = []; sirasi.push(a); }
          onGrup[a].push(k);
        });
        govde += sirasi.map(function (a) {
          var l = onGrup[a], ilk = l[0].klasorNo, son = l[l.length - 1].klasorNo;
          var eksik = (son - ilk + 1) - l.length;
          return '<div class="sik-grup"><div class="sik-grup-baslik">' + esc(l[0].onEk) + '-… <span>' + l.length + ' klasör · ' +
            esc(l[0].tamNumara) + (l.length > 1 ? ' – ' + esc(l[l.length - 1].tamNumara) : '') +
            (eksik > 0 ? ' · ' + eksik + ' numara kayıtlı değil' : '') + '</span></div>' + sikListe(l) + '</div>';
        }).join('') + lejant(buradakiler);
      }
    } else if (oda === null) {
      var odaListesi = Records.odalar();
      var dislar = Records.disKonumlar();
      govde = (odaListesi.length ? '<h2>Arşiv odaları</h2>' + kartlar(odaListesi, 'Oda',
        function (x) { return x.altSayisi + ' dolap · ' + sayiBicim(x.klasorSayisi) + ' klasör'; },
        function (x) { return '#/fiziksel?oda=' + x.no; }) : '') +
        (dislar.length ? '<h2 style="margin-top:22px">Arşiv dışındaki klasörler</h2>' +
          '<div class="konum-izgara">' + dislar.map(function (x) {
            return '<a class="konum-kart dis" href="#/fiziksel?konum=' + encodeURIComponent(x.ad) + '"><div class="ad">' + esc(x.ad) + '</div>' +
              '<div class="alt">' + sayiBicim(x.klasorSayisi) + ' klasör · ' + x.onEkler.map(function (o) { return esc(o) + '-…'; }).join(', ') + '</div></a>';
          }).join('') + '</div>' : '');
    } else if (dolap === null) {
      var odadakiler = klasorleriAl(function (k) { return k.odaNo === oda; });
      var dolaplar = Records.dolaplar(oda);
      govde = '<h2>Oda ' + oda + ' – Dolaplar</h2>' +
        (dolaplar.length ? '<div class="mini-dolaplar">' + dolaplar.map(function (x) {
          return miniDolap(oda, x.no, odadakiler.filter(function (k) { return k.dolapNo === x.no; }));
        }).join('') + '</div>' + lejant(odadakiler) : '<div class="kart">' + bosDurum('Bu odada kayıtlı klasör yok') + '</div>');
    } else if (raf === null) {
      var dolaptakiler = klasorleriAl(function (k) { return k.odaNo === oda && k.dolapNo === dolap; })
        .sort(function (a, b) { return (a.rafNo - b.rafNo) || (a.klasorNo - b.klasorNo); });
      if (!dolaptakiler.length) {
        govde = '<div class="kart">' + bosDurum('Bu dolapta kayıtlı klasör yok') + '</div>';
      } else {
        var gruplar = {};
        dolaptakiler.forEach(function (k) { (gruplar[k.rafNo] = gruplar[k.rafNo] || []).push(k); });
        var ayD = Records.dolapAyari(oda, dolap);
        govde = '<div class="duzen-cubugu"><span>' + dolapDuzenMetni(oda, dolap) + '</span>' +
          '<button type="button" class="dugme kucuk" id="dolapDuzenle">Dolap düzenini değiştir</button></div>' +
          '<div class="dolap-yerlesim' + (ayD.onRaf ? ' genis' : '') + '"><div class="dolap-sutun">' + dolapCiz(oda, dolap, dolaptakiler) + lejant(dolaptakiler) +
          '<p class="kucuk-metin">Klasöre dokunun: detay açılır. Raf adına dokunun: raf açılır.</p></div>' +
          '<div class="liste-sutun"><h2>Klasör listesi</h2>' +
          Object.keys(gruplar).map(Number).sort(function (a, b) { return a - b; }).map(function (r) {
            var l = gruplar[r];
            return '<div class="sik-grup"><div class="sik-grup-ust"><a class="sik-grup-baslik" href="#/fiziksel?oda=' + oda + '&dolap=' + dolap + '&raf=' + r + '">Raf ' + r +
              ' <span>' + l.length + ' klasör · sıra ' + l[0].klasorNo + (l.length > 1 ? '–' + l[l.length - 1].klasorNo : '') + '</span></a>' +
              '<button type="button" class="dugme kucuk" data-raf-tasi="' + esc(l.map(function (k) { return k.id; }).join(',')) + '">Rafı taşı</button></div>' + sikListe(l) + '</div>';
          }).join('') + '</div></div>';
      }
    } else {
      var liste = Records.raftakiler(oda, dolap, raf);
      var ayR = Records.dolapAyari(oda, dolap), yuzR = Records.rafYuzu(oda, dolap, raf);
      var rafBilgi = [];
      if (yuzR) rafBilgi.push(yuzR.yuz === 'disinda' ? '<span style="color:var(--uyari)">Dolabın tanımlı raflarının dışında</span>' : yuzR.ad + ' · ' + yuzR.sira + '. raf');
      if (ayR.kapasite) {
        var bosY = ayR.kapasite - liste.length;
        rafBilgi.push(bosY > 0 ? liste.length + '/' + ayR.kapasite + ' dolu · <b>' + bosY + ' boş yer</b>'
          : (bosY === 0 ? '<b>Raf dolu</b> (' + liste.length + '/' + ayR.kapasite + ')' : '<b style="color:var(--hata)">Kapasite aşıldı</b> (' + liste.length + '/' + ayR.kapasite + ')'));
      }
      govde = (rafBilgi.length ? '<div class="duzen-cubugu"><span>' + rafBilgi.join(' · ') + '</span></div>' : '') +
        '<div class="kart-baslik"><h2 style="margin:0">Oda ' + oda + ' › Dolap ' + dolap + ' › Raf ' + raf + ' – ' + liste.length + ' klasör</h2>' +
        '<span class="dugme-grup">' + (liste.length ? '<button type="button" class="dugme" data-raf-tasi="' + esc(liste.map(function (k) { return k.id; }).join(',')) + '">Bu raftakileri taşı</button>' : '') +
        '<a class="dugme" href="#/yeni?oda=' + oda + '&dolap=' + dolap + '&raf=' + raf + '">' + IKON.arti + 'Bu rafa klasör ekle</a></span></div>';
      if (!liste.length) {
        govde += '<div class="kart">' + bosDurum('Bu rafta kayıtlı klasör yok') + '</div>';
      } else {
        // Raf çizimi: sıra numaraları arasındaki eksik klasörler boş yer olarak gösterilir
        var ilk = liste[0].klasorNo, son = liste[liste.length - 1].klasorNo;
        var varMi = {};
        liste.forEach(function (k) { varMi[k.klasorNo] = k; });
        var eksik = (son - ilk + 1) - liste.length;
        var raflik = '';
        if (son - ilk <= 400) {
          for (var n = ilk; n <= son; n++) {
            raflik += varMi[n] ? sirt(varMi[n]) : '<span class="sirt eksik" title="Sıra ' + n + ' kayıtlı değil"><span>' + n + '</span></span>';
          }
        } else {
          raflik = liste.map(sirt).join('');
        }
        if (ayR.kapasite && ayR.kapasite > liste.length) {
          for (var bi = 0; bi < Math.min(ayR.kapasite - liste.length, 60); bi++) raflik += '<span class="bos-yer"></span>';
        }
        govde += '<div class="dolap tek-raf"><div class="raf-bolme"><div class="raf-ic">' + raflik + '</div></div><div class="dolap-ayak"></div></div>' +
          lejant(liste) +
          (eksik > 0 ? '<p class="kucuk-metin">Sıra ' + ilk + '–' + son + ' arasında <b>' + eksik + '</b> numara kayıtlı değil (kesikli çizgili yerler).</p>' : '') +
          '<h2 style="margin-top:16px">Klasör listesi</h2>' + sikListe(liste);
      }
    }

    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>Fiziksel Arşiv Rehberi</h1><p>Oda → Dolap → Raf → Klasör sırasıyla ilerleyerek klasörün yerini bulun.</p></div>' +
      '<form class="hizli-git" id="hizliGit"><input class="girdi" id="hizliGitKutu" placeholder="Konuma git: ör. 1-3-1 veya isg-4" autocomplete="off">' +
      '<button type="submit" class="dugme">Git</button></form></div>' +
      ekmek + govde;

    $('#hizliGit').addEventListener('submit', function (e) {
      e.preventDefault();
      var yazilan = $('#hizliGitKutu').value.trim();
      if (/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(yazilan)) {
        var an = Records.numaraAnahtari(yazilan.replace(/\s*-\s*/g, '-'));
        var bk = Storage.veri().klasorler.filter(function (x) { return Records.numaraAnahtari(x.tamNumara) === an; })[0];
        if (bk) git(rafAdresi(bk, true).slice(2));
        else bildir(yazilan + ' numaralı klasör bulunamadı.', 'uyari');
        return;
      }
      var p2 = yazilan.split(/\s*[-./\\ ]\s*/).filter(Boolean);
      if (!p2.length || p2.length > 4 || p2.some(function (x) { return Records.sayiAl(x) === null; })) {
        bildir('Konumu "oda-dolap-raf" biçiminde girin (ör. 1-3-1).', 'uyari');
        return;
      }
      var adres = 'fiziksel?oda=' + Number(p2[0]);
      if (p2[1]) adres += '&dolap=' + Number(p2[1]);
      if (p2[2]) adres += '&raf=' + Number(p2[2]);
      if (p2[3]) {
        var tam = p2.map(Number).join('-');
        var k = Storage.veri().klasorler.filter(function (x) { return x.tamNumara === tam; })[0];
        if (k) adres += '&vurgu=' + encodeURIComponent(k.id);
        else bildir(tam + ' numaralı klasör kayıtlı değil; raf gösteriliyor.', 'uyari');
      }
      git(adres);
    });

    $$('[data-raf-tasi]', icerik).forEach(function (b) {
      b.addEventListener('click', function () {
        secim = {};
        b.getAttribute('data-raf-tasi').split(',').forEach(function (id) { if (id) secim[id] = true; });
        git('tasi');
      });
    });
    var dd = $('#dolapDuzenle');
    if (dd) dd.addEventListener('click', function () { dolapAyarPenceresi(oda, dolap); });
    if (p.vurgu) {
      var satir = document.getElementById('satir-' + p.vurgu);
      if (satir) setTimeout(function () { satir.scrollIntoView({ block: 'center' }); }, 30);
      var vs = icerik.querySelector('.sirt.vurgulu');
      if (vs && vs.scrollIntoView) vs.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    // Sıkışık listede Enter ile detay
    $$('.sik-satir', icerik).forEach(function (el) {
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') detayGoster(el.getAttribute('data-id')); });
    });
  };

  // =================================================================
  // 5b. Nerede kaldım: şubenin her kategorisinde verilen son numara
  // =================================================================
  GORUNUMLER.kaldim = function (p) {
    var v = Storage.veri();
    var subeId = p.sube !== undefined ? p.sube : (v.ayarlar.kaldimSubeId || '');
    if (subeId && !Records.sube(subeId)) subeId = '';
    var tumSubeler = Records.subeler('').map(function (s) {
      var d = Records.daire(s.daireId);
      return { id: s.id, ad: s.ad + (d ? ' — ' + d.ad : '') };
    }).sort(function (a, b) { return a.ad.localeCompare(b.ad, 'tr'); });

    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>Nerede Kaldım?</h1><p>Bir şube seçin; her kategoride verilen en son numarayı ve yerini görün.</p></div></div>' +
      '<div class="kart" style="padding:14px 16px"><div class="alan" style="margin:0"><label for="kSube">Şube müdürlüğü</label>' +
      '<select class="girdi" id="kSube">' + secenekler(tumSubeler, subeId, 'Şube seçin…') + '</select></div>' +
      (!subeId && tumSubeler.length ? '<div class="sube-cipleri">' + tumSubeler.map(function (s) {
        return '<a class="dugme kucuk" href="#/kaldim?sube=' + encodeURIComponent(s.id) + '">' + esc(s.ad.split(' — ')[0]) + '</a>';
      }).join('') + '</div>' : '') +
      '</div><div id="kaldimSonuc"></div>';

    var sel = $('#kSube');
    comboBagla(sel);
    sel.addEventListener('change', function () { git('kaldim?sube=' + encodeURIComponent(sel.value)); });

    var kap = $('#kaldimSonuc');
    if (!tumSubeler.length) {
      kap.innerHTML = '<div class="kart">' + bosDurum('Henüz şube müdürlüğü yok', 'Önce şube ve kategori ekleyin.', '<a class="dugme" href="#/subeler">Şube Müdürlükleri</a>') + '</div>';
      return;
    }
    if (!subeId) return;
    try { if (v.ayarlar.kaldimSubeId !== subeId) Storage.guncelle(function (x) { x.ayarlar.kaldimSubeId = subeId; }); } catch (e) { /* tercih kaydedilemese de sorun değil */ }

    var sonuc = Records.sonNumaralar(subeId);
    if (!sonuc.length) {
      kap.innerHTML = '<div class="kart">' + bosDurum('Bu şubede kategori yok', '', '<a class="dugme" href="#/kategoriler">Kategori ekle</a>') + '</div>';
      return;
    }
    kap.innerHTML = '<div class="kaldim-izgara">' + sonuc.map(function (x) {
      var c = x.kategori, k = x.enBuyuk, h = '';
      h += '<div class="kart kaldim-kart"><div class="kart-baslik"><h2 style="margin:0">' + esc(c.ad) + '</h2><span class="kucuk-metin">' + x.toplam + ' klasör</span></div>';
      if (k) {
        h += '<div class="kaldim-ana"><span class="kucuk-metin">Arşivde verilen en son numara</span>' +
          '<button type="button" class="numara-rozet buyuk" data-islem="kopyala" data-no="' + esc(k.tamNumara) + '">' + esc(k.tamNumara) + '</button>' +
          '<div>' + esc(konumMetni(k)) + (x.raf && x.raf.yuz && x.raf.yuz.yuz !== 'disinda' ? ' <span class="kucuk-metin">(' + x.raf.yuz.ad + ', ' + x.raf.yuz.sira + '. raf)</span>' : '') + '</div></div>';
        if (x.raf) {
          var rf = x.raf;
          if (rf.kapasite) {
            var bos = rf.kapasite - rf.dolu;
            h += '<div class="kaldim-doluluk ' + (bos > 0 ? 'tamam' : 'uyari') + '">' +
              (bos > 0 ? 'Bu rafta ' + rf.dolu + '/' + rf.kapasite + ' klasör var, <b>' + bos + ' boş yer</b> kaldı.'
                : 'Raf dolu (' + rf.dolu + '/' + rf.kapasite + '). ' +
                  (rf.toplamRaf && k.rafNo < rf.toplamRaf ? 'Bu dolapta bir sonraki raf: <b>Raf ' + (k.rafNo + 1) + '</b>.' : 'Dolabın son rafı.')) + '</div>';
          } else {
            h += '<div class="kucuk-metin">Bu rafta ' + rf.dolu + ' klasör var. (Raf kapasitesi girilmemiş)</div>';
          }
        }
      } else if (!x.disari.length) {
        h += '<p class="kucuk-metin">Bu kategoride henüz klasör yok.</p>';
      }
      if (x.disari.length) {
        h += '<div class="kaldim-dis"><span class="kucuk-metin">Arşiv dışında verilen son numaralar</span>' + x.disari.map(function (b) {
          return '<div><button type="button" class="numara-rozet" data-islem="kopyala" data-no="' + esc(b.tamNumara) + '">' + esc(b.tamNumara) + '</button> ' +
            '<span class="kucuk-metin">' + esc(b.konumAdi) + '</span></div>';
        }).join('') + '</div>';
      }
      if (x.sonEklenen && (!k || x.sonEklenen.id !== k.id)) {
        h += '<div class="kucuk-metin" style="margin-top:8px">En son kaydedilen: <b>' + esc(x.sonEklenen.tamNumara) + '</b> (' + esc(tarihSaatGoster(x.sonEklenen.kayitTarihi)) + ')</div>';
      }
      h += '<div class="dugme-grup" style="margin-top:12px">' +
        '<a class="dugme ana" href="#/yeni?kat=' + encodeURIComponent(c.id) +
        (k ? '&oda=' + k.odaNo + '&dolap=' + k.dolapNo + '&raf=' + k.rafNo : '') + '">' + IKON.arti + 'Devamını kaydet</a>' +
        (k ? '<a class="dugme" href="' + rafAdresi(k, true) + '">Rafta göster</a>' : '') + '</div></div>';
      return h;
    }).join('') + '</div>' +
    '<p class="kucuk-metin">"En son numara", kategorideki en büyük sıra numarasıdır. Uygulama yeni numara vermez; devam numarasını siz girersiniz.</p>';
  };

  // =================================================================
  // 6-8. Daire, şube ve kategori yönetimi
  // =================================================================
  var ORG = {
    daire: { baslik: 'Daire Başkanlıkları', tekil: 'Daire başkanlığı', rota: 'daireler' },
    sube: { baslik: 'Şube Müdürlükleri', tekil: 'Şube müdürlüğü', rota: 'subeler' },
    kategori: { baslik: 'Kategoriler', tekil: 'Kategori', rota: 'kategoriler' }
  };
  var orgFiltre = { daireId: '', subeId: '' };

  GORUNUMLER.daireler = function () { orgGorunum('daire'); };
  GORUNUMLER.subeler = function () { orgGorunum('sube'); };
  GORUNUMLER.kategoriler = function () { orgGorunum('kategori'); };

  function orgGorunum(tur) {
    var T = ORG[tur];
    var ustSecim = '';
    if (tur !== 'daire') {
      ustSecim += '<div class="alan"><label for="oDaire">Daire başkanlığı</label><select class="girdi" id="oDaire"></select></div>';
    }
    if (tur === 'kategori') {
      ustSecim += '<div class="alan"><label for="oSube">Şube müdürlüğü</label><select class="girdi" id="oSube"></select></div>';
    }

    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>' + T.baslik + '</h1><p>' +
      (tur === 'daire' ? 'Kurumdaki daire başkanlıklarını yönetin.' :
        tur === 'sube' ? 'Şube müdürlükleri bir daire başkanlığına bağlıdır. Daire seçerek listeyi filtreleyebilirsiniz.' :
          'Kategoriler bir şube müdürlüğüne bağlıdır. Daire ve şube seçerek listeyi filtreleyebilirsiniz.') +
      ' Ad değişikliği klasör numaralarını etkilemez.</p></div></div>' +
      '<form class="kart" id="orgForm" autocomplete="off"><h2>Yeni ' + T.tekil.toLocaleLowerCase('tr-TR') + ' ekle</h2>' +
      '<div class="form-izgara-3">' + ustSecim +
      '<div class="alan"><label for="orgAd">' + T.tekil + ' adı</label><input class="girdi" id="orgAd" maxlength="150"></div>' +
      '</div><div class="alan-hata gizli" id="orgHata"></div>' +
      '<button type="submit" class="dugme ana">' + IKON.arti + 'Ekle</button></form>' +
      '<div id="orgTablo"></div>';

    var dS = $('#oDaire'), sS = $('#oSube');
    if (tur === 'sube') {
      dS.innerHTML = secenekler(Records.daireler(), orgFiltre.daireId, 'Tümü (eklemek için seçin)');
      dS.addEventListener('change', function () { orgFiltre.daireId = dS.value; orgFiltre.subeId = ''; tabloCiz(); });
    } else if (tur === 'kategori') {
      orgSecimleriKur(dS, sS, null, orgFiltre, ['Tümü (eklemek için seçin)', 'Tümü (eklemek için seçin)'], function () {
        orgFiltre.daireId = dS.value; orgFiltre.subeId = sS.value; tabloCiz();
      });
    }

    if (dS) comboBagla(dS);
    if (sS) comboBagla(sS);
    $('#orgForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var hata = $('#orgHata');
      hata.classList.add('gizli');
      try {
        var ad = $('#orgAd').value;
        var y;
        if (tur === 'daire') y = Records.daireEkle(ad);
        else if (tur === 'sube') {
          if (!dS.value) throw new Error('Şubenin bağlı olacağı daire başkanlığını seçin.');
          y = Records.subeEkle(dS.value, ad);
        } else {
          if (!sS.value) throw new Error('Kategorinin bağlı olacağı şube müdürlüğünü seçin.');
          y = Records.kategoriEkle(sS.value, ad);
        }
        bildir('"' + y.ad + '" eklendi.', 'basari');
        $('#orgAd').value = '';
        $('#orgAd').focus();
        tabloCiz();
      } catch (err) {
        hata.textContent = err.message;
        hata.classList.remove('gizli');
      }
    });

    function tabloCiz() {
      var v = Storage.veri();
      var sayac = { sube: {}, kategori: {}, klasorD: {}, klasorS: {}, klasorC: {} };
      v.subeler.forEach(function (s) { sayac.sube[s.daireId] = (sayac.sube[s.daireId] || 0) + 1; });
      v.kategoriler.forEach(function (c) {
        sayac.kategori[c.subeId] = (sayac.kategori[c.subeId] || 0) + 1;
        sayac.kategori['d:' + c.daireId] = (sayac.kategori['d:' + c.daireId] || 0) + 1;
      });
      v.klasorler.forEach(function (k) {
        sayac.klasorD[k.daireId] = (sayac.klasorD[k.daireId] || 0) + 1;
        sayac.klasorS[k.subeId] = (sayac.klasorS[k.subeId] || 0) + 1;
        sayac.klasorC[k.kategoriId] = (sayac.klasorC[k.kategoriId] || 0) + 1;
      });

      var liste, basliklar, satir;
      if (tur === 'daire') {
        liste = Records.daireler();
        basliklar = ['Daire Başkanlığı', 'Şube', 'Kategori', 'Klasör'];
        satir = function (x) {
          return ['<b>' + esc(x.ad) + '</b>', sayac.sube[x.id] || 0, sayac.kategori['d:' + x.id] || 0, sayac.klasorD[x.id] || 0];
        };
      } else if (tur === 'sube') {
        liste = Records.subeler(orgFiltre.daireId);
        basliklar = ['Şube Müdürlüğü', 'Daire Başkanlığı', 'Kategori', 'Klasör'];
        satir = function (x) {
          var d = Records.daire(x.daireId);
          return ['<b>' + esc(x.ad) + '</b>', esc(d ? d.ad : '—'), sayac.kategori[x.id] || 0, sayac.klasorS[x.id] || 0];
        };
      } else {
        liste = Records.kategoriler(orgFiltre.subeId).filter(function (c) { return !orgFiltre.daireId || c.daireId === orgFiltre.daireId; });
        basliklar = ['Kategori', 'Şube Müdürlüğü', 'Daire Başkanlığı', 'Klasör'];
        satir = function (x) {
          var s = Records.sube(x.subeId), d = Records.daire(x.daireId);
          return ['<b>' + esc(x.ad) + '</b>', esc(s ? s.ad : '—'), esc(d ? d.ad : '—'), sayac.klasorC[x.id] || 0];
        };
      }

      if (!liste.length) {
        $('#orgTablo').innerHTML = '<div class="kart">' + bosDurum('Kayıt bulunamadı', 'Yukarıdaki formdan yeni kayıt ekleyebilirsiniz.') + '</div>';
        return;
      }
      $('#orgTablo').innerHTML = '<div class="sonuc-bilgi"><span><b>' + liste.length + '</b> kayıt</span></div>' +
        '<div class="tablo-kap kartli-kap"><table class="tablo kartli"><thead><tr>' +
        basliklar.map(function (b, i) { return '<th' + (i > 0 && typeof satir(liste[0])[i] === 'number' ? ' class="sayi"' : '') + '>' + b + '</th>'; }).join('') +
        '<th style="text-align:right">İşlemler</th></tr></thead><tbody>' +
        liste.map(function (x) {
          return '<tr>' + satir(x).map(function (h, i) {
            return '<td' + (typeof h === 'number' ? ' class="sayi"' : '') + (i > 0 ? ' data-etiket="' + basliklar[i] + '"' : ' class="ad-hucre"') + '>' + h + '</td>';
          }).join('') +
            '<td class="islemler">' +
            '<button type="button" class="dugme kucuk" data-org-islem="klasorler" data-id="' + esc(x.id) + '">Klasörleri gör</button>' +
            '<button type="button" class="dugme kucuk" data-org-islem="duzenle" data-id="' + esc(x.id) + '">Adını düzenle</button>' +
            '<button type="button" class="dugme kucuk tehlike" data-org-islem="sil" data-id="' + esc(x.id) + '">Sil</button>' +
            '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    $('#orgTablo').addEventListener('click', function (e) {
      var b = e.target.closest('[data-org-islem]');
      if (!b) return;
      var id = b.getAttribute('data-id');
      var islem = b.getAttribute('data-org-islem');
      var kayit = tur === 'daire' ? Records.daire(id) : (tur === 'sube' ? Records.sube(id) : Records.kategori(id));
      if (!kayit) { bildir('Kayıt bulunamadı.', 'hata'); return; }

      if (islem === 'klasorler') {
        araDurum.q = '';
        araDurum.filtre = bosFiltre();
        if (tur === 'daire') araDurum.filtre.daireId = id;
        else if (tur === 'sube') { araDurum.filtre.daireId = kayit.daireId; araDurum.filtre.subeId = id; }
        else { araDurum.filtre.daireId = kayit.daireId; araDurum.filtre.subeId = kayit.subeId; araDurum.filtre.kategoriId = id; }
        git('ara');
      } else if (islem === 'duzenle') {
        girdiIste({
          baslik: T.tekil + ' adını düzenle', etiket: 'Yeni ad', varsayilan: kayit.ad,
          aciklama: 'Ad değişikliği bu kayda bağlı klasörlerin numaralarını değiştirmez.',
          kaydet: function (ad) { return Records.orgAdDegistir(tur, id, ad); }
        }).then(function (y) {
          if (y) { bildir('Ad güncellendi: ' + y.ad, 'basari'); tabloCiz(); }
        });
      } else if (islem === 'sil') {
        orgSilAkisi(tur, kayit, tabloCiz);
      }
    });

    tabloCiz();
    if (masaustu()) $('#orgAd').focus();
  }

  function orgSilAkisi(tur, kayit, sonra) {
    var T = ORG[tur];
    var b = Records.bagliKayitlar(tur, kayit.id);
    var toplam = b.subeler + b.kategoriler + b.klasorler;
    var mesaj, secenek;
    if (!toplam) {
      mesaj = '<p><b>' + esc(kayit.ad) + '</b> silinecek. Bu kayda bağlı başka kayıt yok.</p>';
      secenek = { onayMetni: 'Sil', tehlikeli: true };
    } else {
      mesaj = '<div class="hata-kutusu"><b>Dikkat: Bu kayda bağlı veriler var.</b><ul>' +
        (b.subeler ? '<li>' + b.subeler + ' şube müdürlüğü</li>' : '') +
        (b.kategoriler ? '<li>' + b.kategoriler + ' kategori</li>' : '') +
        (b.klasorler ? '<li><b>' + b.klasorler + ' klasör kaydı</b></li>' : '') +
        '</ul></div><p>Devam ederseniz <b>' + esc(kayit.ad) + '</b> ile birlikte bağlı bütün kayıtlar silinecek. ' +
        'İşlemden önce mevcut verilerinizin JSON yedeği otomatik olarak indirilecek.</p>' +
        '<p class="kucuk-metin">Yalnızca adı değiştirmek istiyorsanız silmek yerine "Adını düzenle"yi kullanın.</p>';
      secenek = { onayMetni: 'Hepsini sil', tehlikeli: true, yaziliOnay: 'SİL' };
    }
    onay(T.tekil + ' sil', mesaj, secenek).then(function (ok) {
      if (!ok) return;
      try {
        if (toplam) Backup.jsonDisaAktar('silme-oncesi-yedek');
        var s = Records.orgSil(tur, kayit.id);
        bildir('"' + kayit.ad + '" silindi' + (s.klasorler ? ' (' + s.klasorler + ' klasör kaydıyla birlikte)' : '') + '.', 'basari');
        if (sonra) sonra();
        yanAltGuncelle();
      } catch (e) {
        bildir(e.message, 'hata');
      }
    });
  }

  // =================================================================
  // 9. Yedekleme ve aktarım
  // =================================================================
  var csvAnalizSonucu = null;

  GORUNUMLER.yedek = function () {
    var v = Storage.veri();
    var onceki = Storage.oncekiKopyaAl();
    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>Yedekleme ve Aktarım</h1>' +
      '<p>Veriler yalnızca bu bilgisayarın tarayıcısında saklanır. Düzenli JSON yedeği alın ve yedekleri USB bellek veya ağ klasörüne kopyalayın.</p></div></div>' +

      '<div class="izgara-2">' +
      '<div class="kart"><h2>JSON yedeği al</h2>' +
      '<p class="kucuk-metin">Daire, şube, kategori, klasör, silinen numara kayıtları ve ayarlar dâhil bütün veriler tek dosyaya kaydedilir.</p>' +
      '<p>Son yedek: <b>' + esc(v.ayarlar.sonYedekTarihi ? tarihSaatGoster(v.ayarlar.sonYedekTarihi) + ' (' + goreceTarih(v.ayarlar.sonYedekTarihi) + ')' : 'hiç alınmadı') + '</b></p>' +
      '<button type="button" class="dugme ana" data-islem="json-yedek">' + IKON.indir + 'JSON yedeğini indir</button></div>' +

      '<div class="kart"><h2>JSON yedeğinden geri yükle</h2>' +
      '<p class="kucuk-metin">Dosya önce kontrol edilir; hatalı veya bu uygulamaya ait olmayan dosyalar reddedilir. ' +
      'Yüklemeden önce mevcut verileriniz otomatik olarak yedeklenir.</p>' +
      '<label class="dugme dosya-sec">' + IKON.yukle + 'Yedek dosyası seç (.json)<input type="file" id="jsonDosya" accept=".json,application/json"></label></div>' +

      '<div class="kart"><h2>CSV olarak dışa aktar</h2>' +
      '<p class="kucuk-metin">Bütün klasörler Excel ile açılabilen CSV dosyası olarak indirilir (Türkçe karakterler korunur). ' +
      'CSV yalnızca klasör listesidir; tam yedek için JSON kullanın.</p>' +
      '<button type="button" class="dugme" id="csvDisa">' + IKON.indir + 'CSV indir</button></div>' +

      '<div class="kart"><h2>CSV’den toplu klasör aktar</h2>' +
      '<p class="kucuk-metin">Excel’de hazırladığınız listeyi “CSV (virgülle ayrılmış)” veya “CSV UTF-8” olarak kaydedip seçin. ' +
      'Aktarım öncesinde önizleme gösterilir; hatalı ve çakışan satırlar aktarılmaz. Olmayan daire/şube/kategoriler otomatik oluşturulur.</p>' +
      '<div class="dugme-grup"><button type="button" class="dugme" id="csvSablon">' + IKON.indir + 'Şablon indir</button>' +
      '<label class="dugme ana dosya-sec">' + IKON.yukle + 'CSV dosyası seç<input type="file" id="csvDosya" accept=".csv,text/csv,.txt"></label></div></div>' +
      '</div>' +

      (onceki ? '<div class="uyari-kutusu" style="margin-top:20px"><span>Son geri yükleme/silme işleminden önceki verilerin bir kopyası tarayıcıda saklanıyor (' +
        esc(tarihSaatGoster(onceki.tarih)) + ').</span><span class="dugme-grup">' +
        '<button type="button" class="dugme" id="oncekiDon">Bu kopyaya geri dön</button>' +
        '<button type="button" class="dugme kucuk" id="oncekiSil">Kopyayı sil</button></span></div>' : '') +

      '<div id="csvOnizleme"></div>';

    $('#csvDisa').addEventListener('click', function () {
      if (!Storage.veri().klasorler.length) { bildir('Dışa aktarılacak klasör kaydı yok.', 'uyari'); return; }
      try { var n = Backup.csvDisaAktar(); bildir(n + ' klasör CSV olarak indirildi.', 'basari'); } catch (e) { bildir(e.message, 'hata'); }
    });
    $('#csvSablon').addEventListener('click', function () { Backup.csvSablonIndir(); });
    $('#jsonDosya').addEventListener('change', function (e) {
      var d = e.target.files[0];
      e.target.value = '';
      if (d) jsonDosyasiSecildi(d);
    });
    $('#csvDosya').addEventListener('change', function (e) {
      var d = e.target.files[0];
      e.target.value = '';
      if (d) csvDosyasiSecildi(d);
    });
    if (onceki) {
      $('#oncekiDon').addEventListener('click', function () {
        onay('Önceki kopyaya geri dön', '<p>Mevcut veriler, ' + esc(tarihSaatGoster(onceki.tarih)) + ' tarihli kopyayla değiştirilecek.</p>' +
          '<p class="kucuk-metin">İşlemden önce mevcut verilerin JSON yedeği indirilecek.</p>', { onayMetni: 'Geri dön', tehlikeli: true })
          .then(function (ok) {
            if (!ok) return;
            try {
              Backup.jsonDisaAktar('geri-donus-oncesi-yedek');
              Backup.oncekiKopyayaDon();
              bildir('Önceki kopyaya geri dönüldü.', 'basari');
              yonlendir();
            } catch (e) { bildir(e.message, 'hata'); }
          });
      });
      $('#oncekiSil').addEventListener('click', function () {
        onay('Kopyayı sil', '<p>Tarayıcıda saklanan önceki kopya silinecek. Mevcut verileriniz etkilenmez.</p>', { onayMetni: 'Sil', tehlikeli: true })
          .then(function (ok) { if (ok) { Storage.oncekiKopyaSil(); yenidenCiz(); } });
      });
    }
    if (csvAnalizSonucu) csvOnizlemeCiz();
  };

  function hataListesiModal(baslik, err) {
    var liste = err.hatalar || [];
    modalAc({
      baslik: baslik,
      genis: true,
      govde: '<div class="hata-kutusu">' + esc(err.message) + '</div>' +
        (liste.length ? '<p class="kucuk-metin">Bulunan sorunlar' + (liste.length > 30 ? ' (ilk 30 / ' + liste.length + ')' : '') + ':</p><ul>' +
          liste.slice(0, 30).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' : ''),
      butonlar: [{ metin: 'Tamam', deger: 'tamam', sinif: 'ana' }]
    });
  }

  function jsonDosyasiSecildi(dosya) {
    Backup.dosyaMetniOku(dosya).then(function (metin) {
      var d;
      try { d = Backup.jsonDogrula(metin); } catch (e) { hataListesiModal('Yedek dosyası reddedildi', e); return; }
      var mevcut = Records.istatistik();
      var plan = Backup.birlestirmePlani(d);
      var govde =
        '<p>Dosya: <b>' + esc(dosya.name) + '</b>' + (d.tarih ? ' · Yedek tarihi: <b>' + esc(tarihSaatGoster(d.tarih)) + '</b>' : '') + '</p>' +
        '<div class="tablo-kap" style="margin-bottom:14px"><table class="tablo"><thead><tr><th></th><th class="sayi">Mevcut veriler</th><th class="sayi">Yedek dosyası</th></tr></thead><tbody>' +
        '<tr><td>Daire başkanlığı</td><td class="sayi">' + mevcut.daire + '</td><td class="sayi">' + d.ozet.daire + '</td></tr>' +
        '<tr><td>Şube müdürlüğü</td><td class="sayi">' + mevcut.sube + '</td><td class="sayi">' + d.ozet.sube + '</td></tr>' +
        '<tr><td>Kategori</td><td class="sayi">' + mevcut.kategori + '</td><td class="sayi">' + d.ozet.kategori + '</td></tr>' +
        '<tr><td><b>Klasör</b></td><td class="sayi"><b>' + mevcut.klasor + '</b></td><td class="sayi"><b>' + d.ozet.klasor + '</b></td></tr>' +
        '</tbody></table></div>' +
        '<h3>Nasıl yüklensin?</h3>' +
        '<p><b>Mevcut verilerin yerine yükle:</b> Bu bilgisayardaki bütün kayıtlar silinir, yerine yedekteki veriler gelir.</p>' +
        '<p><b>Birleştir:</b> Yedekteki kayıtlar mevcut verilere eklenir. ' +
        '<b>' + plan.eklenecek.length + '</b> klasör eklenecek, <b>' + plan.atlanan.length + '</b> klasör numara çakışması nedeniyle atlanacak' +
        (plan.ayniKayit ? ', <b>' + plan.ayniKayit + '</b> klasör zaten mevcut' : '') + '.</p>' +
        (plan.atlanan.length ? '<details style="margin-bottom:12px"><summary>Atlanacak kayıtları göster</summary><ul>' +
          plan.atlanan.slice(0, 100).map(function (a) { return '<li><b>' + esc(a.tamNumara) + '</b> ' + esc(Records.adGoster(a)) + ' – ' + esc(a.neden) + '</li>'; }).join('') +
          (plan.atlanan.length > 100 ? '<li>… ve ' + (plan.atlanan.length - 100) + ' kayıt daha</li>' : '') + '</ul></details>' : '') +
        '<div class="bilgi-kutusu">Hangi seçeneği seçerseniz seçin, işlemden önce mevcut verileriniz otomatik olarak JSON dosyası olarak indirilecek.</div>';

      modalAc({
        baslik: 'Yedekten geri yükle', genis: true, govde: govde,
        butonlar: [
          { metin: 'Vazgeç', deger: 'iptal' },
          { metin: 'Birleştir', deger: 'birlestir', sinif: 'ana' },
          { metin: 'Mevcut verilerin yerine yükle', deger: 'degistir', sinif: 'tehlike-dolu' }
        ]
      }).then(function (secim) {
        if (secim === 'degistir') {
          onay('Verileri değiştir',
            '<p>Bu bilgisayardaki <b>' + mevcut.klasor + '</b> klasör kaydı ve bütün organizasyon bilgileri silinip yedekteki verilerle değiştirilecek.</p>',
            { onayMetni: 'Evet, değiştir', tehlikeli: true, yaziliOnay: mevcut.klasor > 0 ? 'ONAY' : null }
          ).then(function (ok) {
            if (!ok) return;
            try {
              Backup.jsonDegistir(d);
              bildir('Yedek geri yüklendi: ' + d.ozet.klasor + ' klasör.', 'basari', 5000);
              git('panel');
            } catch (e) { bildir(e.message, 'hata'); }
          });
        } else if (secim === 'birlestir') {
          try {
            var n = Backup.birlestir(plan);
            bildir(n + ' klasör eklendi' + (plan.atlanan.length ? ', ' + plan.atlanan.length + ' klasör çakışma nedeniyle atlandı' : '') + '.', 'basari', 6000);
            git('panel');
          } catch (e) { bildir(e.message, 'hata'); }
        }
      });
    }).catch(function (e) { bildir(e.message, 'hata'); });
  }

  function csvDosyasiSecildi(dosya) {
    Backup.dosyaMetniOku(dosya).then(function (metin) {
      try {
        csvAnalizSonucu = Backup.csvAnaliz(metin);
        csvAnalizSonucu.dosyaAdi = dosya.name;
        csvAnalizSonucu.sadeceHatali = false;
      } catch (e) {
        csvAnalizSonucu = null;
        hataListesiModal('CSV dosyası okunamadı', e);
        return;
      }
      csvOnizlemeCiz();
      $('#csvOnizleme').scrollIntoView({ block: 'start' });
    }).catch(function (e) { bildir(e.message, 'hata'); });
  }

  function csvOnizlemeCiz() {
    var a = csvAnalizSonucu;
    var kap = $('#csvOnizleme');
    if (!a || !kap) return;
    var satirlar = a.sadeceHatali ? a.satirlar.filter(function (s) { return s.hatalar.length; }) : a.satirlar;
    var GOSTERIM = 1000;
    var yeniOrg = [];
    if (a.yeniDaire.length) yeniOrg.push(a.yeniDaire.length + ' daire başkanlığı (' + a.yeniDaire.map(esc).join(', ') + ')');
    if (a.yeniSube.length) yeniOrg.push(a.yeniSube.length + ' şube müdürlüğü');
    if (a.yeniKategori.length) yeniOrg.push(a.yeniKategori.length + ' kategori');

    kap.innerHTML =
      '<div class="kart" style="margin-top:20px"><div class="kart-baslik"><h2>CSV önizleme – ' + esc(a.dosyaAdi) + '</h2></div>' +
      '<p><b>' + a.satirlar.length + '</b> satır okundu · <span class="etiket-rozet tamam">' + a.gecerli + ' aktarılabilir</span> ' +
      '<span class="etiket-rozet hata">' + a.hatali + ' hatalı</span></p>' +
      (yeniOrg.length ? '<div class="bilgi-kutusu">Aktarımla birlikte yeni oluşturulacak: ' + yeniOrg.join(' · ') + '</div>' : '') +
      (a.hatali ? '<div class="uyari-kutusu"><span>Hatalı satırlar aktarılmayacak. İsterseniz Excel’de düzeltip dosyayı tekrar seçebilirsiniz.</span>' +
        '<label class="onay-kutusu"><input type="checkbox" id="sadeceHatali"' + (a.sadeceHatali ? ' checked' : '') + '> Yalnızca hatalı satırları göster</label></div>' : '') +
      '<div class="tablo-kap" style="max-height:480px;overflow:auto"><table class="tablo"><thead><tr>' +
      '<th>Satır</th><th>Durum</th><th>Numara</th><th>Daire / Şube / Kategori</th><th>Klasör Adı</th><th>Hata / Uyarı</th></tr></thead><tbody>' +
      satirlar.slice(0, GOSTERIM).map(function (s) {
        var durum = s.hatalar.length ? '<span class="etiket-rozet hata">Hatalı</span>' :
          (s.uyarilar.length ? '<span class="etiket-rozet uyari">Uyarı</span>' : '<span class="etiket-rozet tamam">Hazır</span>');
        var no = s.tamNumara || [s.oda, s.dolap, s.raf, s.klasor].map(function (x) { return x || '?'; }).join('-');
        return '<tr><td class="sayi">' + s.satirNo + '</td><td>' + durum + '</td><td><b>' + esc(no) + '</b></td>' +
          '<td class="org-yol">' + esc(s.daire) + ' › ' + esc(s.sube) + ' › ' + esc(s.kategori) + '</td>' +
          '<td>' + esc(kisalt(s.ad, 60)) + '</td>' +
          '<td style="color:' + (s.hatalar.length ? 'var(--hata)' : 'var(--uyari)') + ';font-size:13px">' + esc(s.hatalar.concat(s.uyarilar).join(' ')) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (satirlar.length > GOSTERIM ? '<p class="kucuk-metin">İlk ' + GOSTERIM + ' satır gösteriliyor.</p>' : '') +
      '<div class="form-alt"><button type="button" class="dugme" id="csvIptal">İptal</button>' +
      '<button type="button" class="dugme ana buyuk" id="csvAktar"' + (a.gecerli ? '' : ' disabled') + '>' + a.gecerli + ' kaydı aktar</button></div></div>';

    var sh = $('#sadeceHatali');
    if (sh) sh.addEventListener('change', function () { a.sadeceHatali = sh.checked; csvOnizlemeCiz(); });
    $('#csvIptal').addEventListener('click', function () { csvAnalizSonucu = null; kap.innerHTML = ''; });
    $('#csvAktar').addEventListener('click', function () {
      try {
        var s = Backup.csvIceAktar(a);
        csvAnalizSonucu = null;
        kap.innerHTML = '';
        var aktarilmayan = a.hatali + s.atlanan.length;
        modalAc({
          baslik: 'CSV aktarımı tamamlandı',
          govde: '<p class="basari-kutusu" style="display:block"><b>' + s.eklenen + '</b> klasör başarıyla aktarıldı.</p>' +
            (aktarilmayan ? '<p class="hata-kutusu"><b>' + aktarilmayan + '</b> satır hatalı veya çakışmalı olduğu için aktarılmadı.</p>' : '') +
            '<p class="kucuk-metin">Aktarımdan sonra JSON yedeği almanız önerilir.</p>',
          butonlar: [{ metin: 'JSON yedeği al', deger: 'yedek' }, { metin: 'Klasör listesine git', deger: 'liste', sinif: 'ana' }]
        }).then(function (d) {
          if (d === 'yedek') jsonYedekAl();
          if (d === 'liste') git('liste');
        });
        yanAltGuncelle();
      } catch (e) {
        bildir(e.message, 'hata');
      }
    });
  }

  // =================================================================
  // 10. Ayarlar
  // =================================================================
  GORUNUMLER.ayarlar = function () {
    var a = Storage.veri().ayarlar;
    var k = Storage.kullanim();
    var oran = Math.min(100, Math.round(k.toplam / k.sinir * 100));
    icerik.innerHTML =
      '<div class="sayfa-baslik"><div><h1>Ayarlar</h1></div></div>' +
      '<div class="kart"><h2>Kayıt</h2>' +
      '<div class="ayar-satir"><div><b>Hızlı kayıt</b><p>Açıkken yeni klasör formunda son kullanılan daire, şube ve kategori seçili kalır; ' +
      'kayıttan sonra klasör sıra numarası temizlenir ve form yeni kayda hazır olur.</p></div>' +
      '<label class="anahtar"><input type="checkbox" id="ayHizli"' + (a.hizliKayit ? ' checked' : '') + '><span></span></label></div>' +
      '<div class="ayar-satir"><div><b>Oda, dolap ve raf bilgisini koru</b><p>Hızlı kayıt açıkken, kayıttan sonra oda/dolap/raf numaraları formda kalır. ' +
      'Aynı raftaki klasörleri art arda kaydederken kullanışlıdır.</p></div>' +
      '<label class="anahtar"><input type="checkbox" id="ayKonum"' + (a.konumKoru ? ' checked' : '') + '><span></span></label></div>' +
      '</div>' +
      '<div class="kart"><h2>Depolama</h2>' +
      '<p class="kucuk-metin">Veriler bu bilgisayardaki tarayıcının yerel depolamasında (LocalStorage) saklanır. Tarayıcı geçmişi/site verileri temizlenirse veriler silinebilir; ' +
      'bu nedenle düzenli JSON yedeği alın. Başka bilgisayara taşımak için JSON yedeğini o bilgisayarda geri yükleyin.</p>' +
      '<div class="ilerleme"><div style="width:' + oran + '%"></div></div>' +
      '<p class="kucuk-metin">Bu uygulama: <b>' + boyutBicim(k.uygulama) + '</b> · Toplam kullanım: ' + boyutBicim(k.toplam) + ' / yaklaşık ' + boyutBicim(k.sinir) + ' (%' + oran + ')</p>' +
      (oran >= 80 ? '<div class="hata-kutusu">Depolama alanı dolmak üzere. Lütfen hemen JSON yedeği alın.</div>' : '') +
      '</div>' +
      '<div class="kart"><h2>Dolap düzeni (genel)</h2>' +
      '<p class="kucuk-metin">Fiziksel arşiv ekranındaki dolap çizimi için kullanılır. Hepsi isteğe bağlıdır; boş bırakırsanız dolap yalnızca kayıtlı raflarla çizilir. ' +
      'Farklı olan dolaplar için Fiziksel Arşiv’de dolabı açıp “Dolap düzenini değiştir”e dokunun.</p>' +
      '<div class="form-izgara-3">' +
      '<div class="alan"><label for="gvOn">Ön yüz raf sayısı</label><input class="girdi" id="gvOn" inputmode="numeric" maxlength="4" placeholder="Boş bırakılabilir"></div>' +
      '<div class="alan"><label for="gvArka">Arka yüz raf sayısı</label><input class="girdi" id="gvArka" inputmode="numeric" maxlength="4" placeholder="Boş bırakılabilir"></div>' +
      '<div class="alan"><label for="gvKap">Raf başına klasör</label><input class="girdi" id="gvKap" inputmode="numeric" maxlength="4" placeholder="Boş bırakılabilir"></div>' +
      '</div><div class="alan-hata gizli" id="gvHata"></div>' +
      '<button type="button" class="dugme ana" id="gvKaydet">Kaydet</button></div>' +
      '<div class="kart tehlike-bolge"><h2>Tehlikeli işlemler</h2>' +
      '<div class="ayar-satir"><div><b>Bütün verileri sil</b><p>Bütün daire, şube, kategori ve klasör kayıtları silinir. İşlemden önce otomatik JSON yedeği indirilir.</p></div>' +
      '<button type="button" class="dugme tehlike" id="hepsiniSil">Bütün verileri sil</button></div></div>' +
      '<p class="kucuk-metin">Dijital Arşiv Kayıt ve Klasör Bulma Sistemi · Veri sürümü ' + Storage.SURUM + ' · Çevrimdışı çalışır.</p>';

    function ayarKaydet(fn) {
      try { Storage.guncelle(fn); bildir('Ayar kaydedildi.', 'basari', 1500); } catch (e) { bildir(e.message, 'hata'); }
    }
    $('#ayHizli').addEventListener('change', function (e) { ayarKaydet(function (v) { v.ayarlar.hizliKayit = e.target.checked; }); });
    $('#ayKonum').addEventListener('change', function (e) { ayarKaydet(function (v) { v.ayarlar.konumKoru = e.target.checked; }); });
    var gvd = a.dolapVarsayilan || {};
    $('#gvOn').value = gvd.onRaf === null || gvd.onRaf === undefined ? '' : gvd.onRaf;
    $('#gvArka').value = gvd.arkaRaf === null || gvd.arkaRaf === undefined ? '' : gvd.arkaRaf;
    $('#gvKap').value = gvd.kapasite === null || gvd.kapasite === undefined ? '' : gvd.kapasite;
    $('#gvKaydet').addEventListener('click', function () {
      var h = $('#gvHata');
      h.classList.add('gizli');
      try {
        Records.dolapVarsayilanKaydet({ onRaf: $('#gvOn').value, arkaRaf: $('#gvArka').value, kapasite: $('#gvKap').value });
        bildir('Genel dolap düzeni kaydedildi.', 'basari');
      } catch (e) { h.textContent = e.message; h.classList.remove('gizli'); }
    });
    $('#hepsiniSil').addEventListener('click', function () {
      var st = Records.istatistik();
      onay('Bütün verileri sil',
        '<div class="hata-kutusu"><b>' + st.klasor + ' klasör, ' + st.daire + ' daire başkanlığı, ' + st.sube + ' şube müdürlüğü ve ' +
        st.kategori + ' kategori kalıcı olarak silinecek.</b></div><p>İşlemden önce JSON yedeği otomatik olarak indirilecek.</p>',
        { onayMetni: 'Bütün verileri sil', tehlikeli: true, yaziliOnay: 'SİL' }
      ).then(function (ok) {
        if (!ok) return;
        try {
          var metin = Backup.jsonDisaAktar('silme-oncesi-yedek');
          Storage.oncekiKopyaKaydet(metin);
          var yeni = Storage.bosVeri();
          yeni.ayarlar.hizliKayit = a.hizliKayit;
          yeni.ayarlar.konumKoru = a.konumKoru;
          Storage.tumunuDegistir(yeni);
          bildir('Bütün veriler silindi. Silme öncesi yedek indirildi.', 'basari', 5000);
          git('panel');
        } catch (e) { bildir(e.message, 'hata'); }
      });
    });
  };

  // =================================================================
  // Başlangıç
  // =================================================================
  var acilis = Storage.yukle();

  Storage.dinle(function (kaynak) {
    yanAltGuncelle();
    if (kaynak === 'dis') {
      var r = rotaCoz();
      if (r.ad === 'yeni' || r.ad === 'duzenle') {
        bildir('Veriler başka bir pencerede değiştirildi. Formu kaydetmeden önce kontrol edin.', 'uyari', 6000);
      } else {
        bildir('Veriler başka bir pencerede güncellendi.', 'uyari');
        yenidenCiz();
      }
    }
  });

  window.addEventListener('hashchange', yonlendir);
  yonlendir();

  // Telefona uygulama olarak kurulum (yalnızca bir web adresinden açıldığında).
  // Bilgisayarda index.html doğrudan açıldığında bu bölüm hiçbir şey yapmaz.
  if (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    var manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = 'manifest.json';
    document.head.appendChild(manifest);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('service-worker.js').catch(function (e) { console.warn('Çevrimdışı mod etkinleştirilemedi:', e); });
    }
  }

  if (acilis.durum === 'erisimYok') {
    modalAc({
      baslik: 'Veriler kaydedilemiyor',
      govde: '<div class="hata-kutusu">Tarayıcı yerel depolamaya (LocalStorage) izin vermiyor. Bu durumda kayıtlar saklanamaz.</div>' +
        '<p><b>Bilgisayarda:</b> Uygulamayı Microsoft Edge veya Google Chrome ile açın. Gizli/InPrivate pencere kullanıyorsanız normal pencereye geçin.</p>' +
        '<p><b>Telefonda:</b> Bu tarayıcı, dosyadan açılan sayfaların veri kaydetmesine izin vermiyor. Farklı bir tarayıcı (ör. Firefox) deneyin ' +
        'veya uygulamayı telefondaki yerel sunucu uygulaması üzerinden açın (BENIOKU.txt).</p>',
      butonlar: [{ metin: 'Tamam', deger: 'tamam', sinif: 'ana' }]
    });
  } else if (acilis.durum === 'bozuk') {
    modalAc({
      baslik: 'Kayıtlı veriler okunamadı',
      govde: '<div class="hata-kutusu">Tarayıcıdaki kayıtlı veriler bozuk görünüyor ve okunamadı.</div>' +
        '<p>Bozuk veri silinmedi, ayrı bir alana taşındı. Son JSON yedeğinizi <b>Yedekleme ve Aktarım</b> ekranından geri yükleyebilirsiniz.</p>',
      butonlar: [{ metin: 'Yedekleme ekranına git', deger: 'git', sinif: 'ana' }]
    }).then(function (d) { if (d === 'git') git('yedek'); });
  }
})();
