/*
 * storage.js
 * ---------------------------------------------------------------
 * LocalStorage veri katmanı.
 *
 * - Uygulamanın bütün verisi tek bir anahtar altında JSON olarak tutulur.
 * - Diğer modüller veriyi yalnızca Storage.guncelle() ile değiştirir.
 *   Değişiklik sırasında hata olursa (doğrulama hatası, depolama dolu vb.)
 *   bellekteki veri LocalStorage'daki son sağlam hâline geri döndürülür.
 * - Anahtar adı özeldir; aynı bilgisayarda açılan başka HTML uygulamalarının
 *   verileriyle karışmaz.
 */
var Storage = (function () {
  'use strict';

  var ANAHTAR = 'dijitalArsiv.veri.v1';
  var ONCEKI_ANAHTAR = 'dijitalArsiv.geriYuklemeOncesi.v1';
  var SURUM = 1;

  var veri = null;
  var revizyon = 0;          // Her kayıtta artar; arama önbelleği bunu kullanır.
  var kilitli = false;       // Bozuk veri yedeklenemezse üzerine yazmayı engeller.
  var dinleyiciler = [];

  function varsayilanAyarlar() {
    return {
      hizliKayit: true,
      konumKoru: true,
      sonSecim: { daireId: '', subeId: '', kategoriId: '', odaNo: '', dolapNo: '', rafNo: '' },
      sonYedekTarihi: null,
      // Dolap düzeni (isteğe bağlı): her yüzdeki raf sayısı ve raf başına klasör kapasitesi
      dolapVarsayilan: { onRaf: 15, arkaRaf: 15, kapasite: 12 },
      kaldimSubeId: ''
    };
  }

  function bosVeri() {
    return {
      surum: SURUM,
      daireler: [],
      subeler: [],
      kategoriler: [],
      klasorler: [],
      silinenNumaralar: [],
      dolapAyarlari: {},
      ayarlar: varsayilanAyarlar()
    };
  }

  /** Eksik alanları varsayılanlarla tamamlar (eski sürüm verileri için). */
  function tamamla(d) {
    if (!d || typeof d !== 'object') return bosVeri();
    ['daireler', 'subeler', 'kategoriler', 'klasorler', 'silinenNumaralar'].forEach(function (k) {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    var va = varsayilanAyarlar();
    var a = (d.ayarlar && typeof d.ayarlar === 'object') ? d.ayarlar : {};
    Object.keys(va).forEach(function (k) { if (a[k] === undefined) a[k] = va[k]; });
    if (!a.sonSecim || typeof a.sonSecim !== 'object') a.sonSecim = va.sonSecim;
    if (!a.dolapVarsayilan || typeof a.dolapVarsayilan !== 'object') a.dolapVarsayilan = va.dolapVarsayilan;
    if (!d.dolapAyarlari || typeof d.dolapAyarlari !== 'object' || Array.isArray(d.dolapAyarlari)) d.dolapAyarlari = {};
    d.ayarlar = a;
    // Konum türü sonradan eklendi: eski kayıtlar arşivde sayılır
    d.klasorler.forEach(function (k) {
      if (k && typeof k === 'object') {
        if (k.konumTuru !== 'birim') k.konumTuru = 'arsiv';
        if (typeof k.konumAdi !== 'string') k.konumAdi = '';
        if (typeof k.onEk !== 'string') k.onEk = '';
      }
    });
    d.surum = SURUM;
    return d;
  }

  function hamOku() {
    return localStorage.getItem(ANAHTAR);
  }

  /** Verileri LocalStorage'dan okur. Sonuç durumunu döndürür. */
  function yukle() {
    var ham;
    try {
      // Yazma izni var mı? (Bazı telefon tarayıcıları dosyadan açılan sayfalara izin vermez.)
      localStorage.setItem('dijitalArsiv.test', '1');
      localStorage.removeItem('dijitalArsiv.test');
      ham = hamOku();
    } catch (e) {
      veri = bosVeri();
      kilitli = true;
      revizyon++;
      return { durum: 'erisimYok' };
    }
    if (!ham) {
      veri = bosVeri();
      revizyon++;
      return { durum: 'bos' };
    }
    try {
      veri = tamamla(JSON.parse(ham));
      revizyon++;
      return { durum: 'tamam' };
    } catch (e) {
      // Okunamayan veriyi silmeden ayrı bir anahtara taşı.
      var yedekAnahtar = ANAHTAR + '.bozuk.' + Date.now();
      try {
        localStorage.setItem(yedekAnahtar, ham);
      } catch (e2) {
        kilitli = true;
      }
      veri = bosVeri();
      revizyon++;
      return { durum: 'bozuk', yedekAnahtar: yedekAnahtar };
    }
  }

  /** Bellekteki veriyi son sağlam kayda döndürür. */
  function geriAl() {
    try {
      var ham = hamOku();
      veri = ham ? tamamla(JSON.parse(ham)) : bosVeri();
    } catch (e) {
      veri = bosVeri();
    }
    revizyon++;
  }

  function kaydet() {
    if (kilitli) {
      throw new Error('Kayıtlı veriler okunamadığı için değişiklik yapılması engellendi. Lütfen JSON yedeğinden geri yükleyin.');
    }
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify(veri));
    } catch (e) {
      throw new Error('Veriler kaydedilemedi. Tarayıcının depolama alanı dolmuş olabilir. Lütfen hemen JSON yedeği alın.');
    }
    revizyon++;
    bildir('yerel');
  }

  /**
   * Veriyi güvenli şekilde değiştirir.
   * fn(veri) içinde hata fırlatılırsa hiçbir değişiklik kaydedilmez.
   */
  function guncelle(fn) {
    try {
      var sonuc = fn(veri);
      kaydet();
      return sonuc;
    } catch (e) {
      geriAl();
      throw e;
    }
  }

  /** Bütün veriyi yenisiyle değiştirir (geri yükleme). */
  function tumunuDegistir(yeni) {
    var eski = veri;
    var eskiKilit = kilitli;
    kilitli = false;
    veri = tamamla(yeni);
    try {
      kaydet();
    } catch (e) {
      veri = eski;
      kilitli = eskiKilit;
      revizyon++;
      throw e;
    }
  }

  /** Geri yükleme öncesindeki verinin bir kopyasını saklar. */
  function oncekiKopyaKaydet(metin) {
    try {
      localStorage.setItem(ONCEKI_ANAHTAR, JSON.stringify({ tarih: simdi(), metin: metin }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function oncekiKopyaAl() {
    try {
      var ham = localStorage.getItem(ONCEKI_ANAHTAR);
      return ham ? JSON.parse(ham) : null;
    } catch (e) {
      return null;
    }
  }

  function oncekiKopyaSil() {
    try { localStorage.removeItem(ONCEKI_ANAHTAR); } catch (e) { /* yok say */ }
  }

  function uid(onek) {
    return (onek || 'x') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function simdi() {
    return new Date().toISOString();
  }

  /** Tarayıcı depolamasında kullanılan yaklaşık alan (bayt). */
  function kullanim() {
    var toplam = 0;
    var uygulama = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        var v = localStorage.getItem(k) || '';
        var boyut = (k.length + v.length) * 2;
        toplam += boyut;
        if (k.indexOf('dijitalArsiv.') === 0) uygulama += boyut;
      }
    } catch (e) { /* yok say */ }
    return { toplam: toplam, uygulama: uygulama, sinir: 5 * 1024 * 1024 * 2 };
  }

  function dinle(fn) { dinleyiciler.push(fn); }

  function bildir(kaynak) {
    dinleyiciler.forEach(function (fn) {
      try { fn(kaynak); } catch (e) { /* yok say */ }
    });
  }

  // Aynı uygulama başka bir sekmede açıksa verileri senkron tut.
  window.addEventListener('storage', function (e) {
    if (e.key === ANAHTAR) {
      geriAl();
      bildir('dis');
    }
  });

  return {
    yukle: yukle,
    guncelle: guncelle,
    tumunuDegistir: tumunuDegistir,
    veri: function () { return veri; },
    revizyon: function () { return revizyon; },
    bosVeri: bosVeri,
    tamamla: tamamla,
    uid: uid,
    simdi: simdi,
    kullanim: kullanim,
    oncekiKopyaKaydet: oncekiKopyaKaydet,
    oncekiKopyaAl: oncekiKopyaAl,
    oncekiKopyaSil: oncekiKopyaSil,
    dinle: dinle,
    SURUM: SURUM
  };
})();
