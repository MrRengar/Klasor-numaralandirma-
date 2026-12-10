/*
 * search.js
 * ---------------------------------------------------------------
 * Arama ve sıralama modülü.
 *
 * - Türkçe karakter ve büyük/küçük harf farkını yok sayar
 *   ("ŞUBE", "şube", "sube" aynı sonucu verir).
 * - Numara kalıpları: "1-1-12-220" tam numara, "1-3" oda 1 / dolap 3,
 *   "1/3/1/10" ve "1.3.1.10" yazımları da kabul edilir.
 * - Arama dizini veri değişmediği sürece önbellekte tutulur.
 */
var Search = (function () {
  'use strict';

  /** Metni karşılaştırma için sadeleştirir. */
  function normalize(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .toLocaleLowerCase('tr-TR')
      .replace(/ı/g, 'i')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function harita(liste) {
    var h = {};
    liste.forEach(function (x) { h[x.id] = x; });
    return h;
  }

  var onbellek = { rev: -1, liste: [], idHarita: {} };

  /** Her klasör için arama dizini kaydı oluşturur. */
  function indeks() {
    var rev = Storage.revizyon();
    if (onbellek.rev === rev) return onbellek.liste;
    var v = Storage.veri();
    var dM = harita(v.daireler);
    var sM = harita(v.subeler);
    var kM = harita(v.kategoriler);
    var idHarita = {};
    var liste = v.klasorler.map(function (k) {
      var x = {
        k: k,
        daireAd: dM[k.daireId] ? dM[k.daireId].ad : '—',
        subeAd: sM[k.subeId] ? sM[k.subeId].ad : '—',
        kategoriAd: kM[k.kategoriId] ? kM[k.kategoriId].ad : '—'
      };
      x.eski = (k.gecmis || []).map(function (g) { return normalize(g.eskiNumara); });
      x.metin = normalize([k.konumTuru === 'birim' ? k.tamNumara + ' ' + k.konumAdi : '', k.klasorAdi, k.aciklama, k.notlar, x.daireAd, x.subeAd, x.kategoriAd].join(' | '));
      idHarita[k.id] = x;
      return x;
    });
    onbellek = { rev: rev, liste: liste, idHarita: idHarita };
    return liste;
  }

  /** Tek bir klasörün organizasyon adlarıyla birlikte bilgisi. */
  function bilgi(id) {
    indeks();
    return onbellek.idHarita[id] || null;
  }

  function sayiMi(s) {
    return s !== null && s !== undefined && String(s).trim() !== '' && /^\d+$/.test(String(s).trim());
  }

  function tokenEslesir(t, x) {
    var k = x.k;
    var parcalar = [k.odaNo, k.dolapNo, k.rafNo, k.klasorNo];

    // Taşınmış klasör eski numarasıyla da bulunur
    if (x.eski.length && x.eski.indexOf(t) !== -1) return true;

    // Numara kalıbı: 1-3, 1-3-1, 1-3-1-10 (son parça yazılırken önek eşleşir)
    if (/^\d+(-\d*)+$/.test(t)) {
      var p = t.split('-');
      if (p.length > 4) return false;
      for (var i = 0; i < p.length; i++) {
        var son = (i === p.length - 1);
        if (p[i] === '') {
          if (son) continue;
          return false;
        }
        if (son) {
          if (String(parcalar[i]).indexOf(String(parseInt(p[i], 10))) !== 0) return false;
        } else if (parcalar[i] !== parseInt(p[i], 10)) {
          return false;
        }
      }
      return true;
    }

    // Tek sayı: herhangi bir numara bölümüne eşit ya da metinde geçiyor
    if (/^\d+$/.test(t)) {
      var n = parseInt(t, 10);
      if (parcalar.indexOf(n) !== -1) return true;
      return x.metin.indexOf(t) !== -1;
    }

    return x.metin.indexOf(t) !== -1;
  }

  function sorguTokenlari(sorgu) {
    var s = normalize(sorgu)
      // 1/3/1/10, 1.3.1.10, 1 - 3 - 1 yazımlarını 1-3-1-10 biçimine çevir
      .replace(/(\d)\s*[\/.\\\-]\s*(?=\d)/g, '$1-');
    return s.split(' ').filter(Boolean);
  }

  /**
   * Arama yapar.
   * @param {string} sorgu  Serbest metin
   * @param {object} filtre {daireId, subeId, kategoriId, odaNo, dolapNo, rafNo, klasorNo}
   */
  function ara(sorgu, filtre) {
    filtre = filtre || {};
    var tokenlar = sorguTokenlari(sorgu);
    var no = {};
    ['odaNo', 'dolapNo', 'rafNo', 'klasorNo'].forEach(function (a) {
      no[a] = sayiMi(filtre[a]) ? parseInt(filtre[a], 10) : null;
    });
    return indeks().filter(function (x) {
      var k = x.k;
      if (filtre.daireId && k.daireId !== filtre.daireId) return false;
      if (filtre.subeId && k.subeId !== filtre.subeId) return false;
      if (filtre.kategoriId && k.kategoriId !== filtre.kategoriId) return false;
      if (no.odaNo !== null && k.odaNo !== no.odaNo) return false;
      if (no.dolapNo !== null && k.dolapNo !== no.dolapNo) return false;
      if (no.rafNo !== null && k.rafNo !== no.rafNo) return false;
      if (no.klasorNo !== null && k.klasorNo !== no.klasorNo) return false;
      for (var i = 0; i < tokenlar.length; i++) {
        if (!tokenEslesir(tokenlar[i], x)) return false;
      }
      return true;
    });
  }

  /** Numara sırasına göre karşılaştırır (1-1-2-1 < 1-1-12-1). */
  function numaraKarsilastir(a, b) {
    var ab = a.konumTuru === 'birim', bb = b.konumTuru === 'birim';
    if (ab !== bb) return ab ? 1 : -1;   // önce arşivdekiler, sonra arşiv dışı
    if (ab) {
      return normalize(a.konumAdi).localeCompare(normalize(b.konumAdi)) || normalize(a.onEk).localeCompare(normalize(b.onEk)) || (a.klasorNo - b.klasorNo);
    }
    return (a.odaNo - b.odaNo) || (a.dolapNo - b.dolapNo) || (a.rafNo - b.rafNo) || (a.klasorNo - b.klasorNo);
  }

  function metinKarsilastir(a, b) {
    return String(a || '').localeCompare(String(b || ''), 'tr', { sensitivity: 'base', numeric: true });
  }

  /**
   * Sonuç listesini sıralar.
   * alan: numara | daire | sube | kategori | ad | kayit
   * yon: 1 artan, -1 azalan
   */
  function sirala(liste, alan, yon) {
    yon = yon === -1 ? -1 : 1;
    var f;
    switch (alan) {
      case 'daire': f = function (a, b) { return metinKarsilastir(a.daireAd, b.daireAd) || numaraKarsilastir(a.k, b.k); }; break;
      case 'sube': f = function (a, b) { return metinKarsilastir(a.subeAd, b.subeAd) || numaraKarsilastir(a.k, b.k); }; break;
      case 'kategori': f = function (a, b) { return metinKarsilastir(a.kategoriAd, b.kategoriAd) || numaraKarsilastir(a.k, b.k); }; break;
      case 'ad': f = function (a, b) { return metinKarsilastir(a.k.klasorAdi, b.k.klasorAdi); }; break;
      case 'kayit': f = function (a, b) { return metinKarsilastir(a.k.kayitTarihi, b.k.kayitTarihi); }; break;
      default: f = function (a, b) { return numaraKarsilastir(a.k, b.k); };
    }
    return liste.slice().sort(function (a, b) { return f(a, b) * yon; });
  }

  return {
    normalize: normalize,
    ara: ara,
    sirala: sirala,
    bilgi: bilgi,
    tumu: indeks,
    numaraKarsilastir: numaraKarsilastir
  };
})();
