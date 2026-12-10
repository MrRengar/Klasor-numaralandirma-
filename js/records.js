/*
 * records.js
 * ---------------------------------------------------------------
 * Kayıt modülü: Daire başkanlığı, şube müdürlüğü, kategori ve klasör
 * kayıtlarının eklenmesi, düzenlenmesi, silinmesi ve doğrulanması.
 *
 * Temel kurallar:
 * - Uygulama hiçbir zaman numara üretmez veya mevcut numarayı değiştirmez.
 * - Aynı tam klasör numarası (oda-dolap-raf-sıra) iki kez kaydedilemez.
 * - Aynı daire/şube/kategori altında aynı klasör sıra numarası tekrar kullanılamaz.
 * - Silinen numaralar kayıt altında tutulur; tekrar kullanılmak istenirse
 *   kullanıcıdan açık onay istenir.
 * - Organizasyon adları klasörlerden ayrı tutulur, klasörler ID ile bağlanır.
 */
var Records = (function () {
  'use strict';

  var SILINEN_SINIRI = 5000;

  function V() { return Storage.veri(); }
  function norm(s) { return Search.normalize(s); }

  function adTemizle(ad) {
    return String(ad === null || ad === undefined ? '' : ad).replace(/\s+/g, ' ').trim();
  }

  /** Klasör adı isteğe bağlıdır; boşsa ekranda gösterilecek metin. */
  function adGoster(k) {
    return (k && k.klasorAdi) ? k.klasorAdi : 'Adsız klasör';
  }

  function adSirala(a, b) {
    return a.ad.localeCompare(b.ad, 'tr', { numeric: true });
  }

  /** Alan bazlı hata listesi taşıyan hata nesnesi. */
  function hataOlustur(hatalar, kod) {
    var e = new Error(hatalar.map(function (h) { return h.mesaj; }).join('\n'));
    e.hatalar = hatalar;
    e.kod = kod || 'DOGRULAMA';
    return e;
  }

  // ---------------------------------------------------------------
  // Organizasyon: okuma
  // ---------------------------------------------------------------
  function bul(liste, id) {
    if (!id) return null;
    for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i];
    return null;
  }

  function daireler() { return V().daireler.slice().sort(adSirala); }
  function subeler(daireId) {
    return V().subeler.filter(function (s) { return !daireId || s.daireId === daireId; }).sort(adSirala);
  }
  function kategoriler(subeId) {
    return V().kategoriler.filter(function (k) { return !subeId || k.subeId === subeId; }).sort(adSirala);
  }
  function daire(id) { return bul(V().daireler, id); }
  function sube(id) { return bul(V().subeler, id); }
  function kategori(id) { return bul(V().kategoriler, id); }
  function klasor(id) { return bul(V().klasorler, id); }

  // ---------------------------------------------------------------
  // Organizasyon: ekleme / düzenleme
  // ---------------------------------------------------------------
  function adKontrol(liste, ad, haricId, tur) {
    ad = adTemizle(ad);
    if (!ad) throw new Error(tur + ' adı boş bırakılamaz.');
    if (ad.length > 150) throw new Error(tur + ' adı en fazla 150 karakter olabilir.');
    var n = norm(ad);
    var ayni = liste.some(function (x) { return x.id !== haricId && norm(x.ad) === n; });
    if (ayni) throw new Error('"' + ad + '" adıyla kayıtlı bir ' + tur.toLocaleLowerCase('tr-TR') + ' zaten var.');
    return ad;
  }

  function daireEkle(ad) {
    return Storage.guncelle(function (v) {
      ad = adKontrol(v.daireler, ad, null, 'Daire başkanlığı');
      var z = Storage.simdi();
      var kayit = { id: Storage.uid('d'), ad: ad, olusturmaTarihi: z, guncellemeTarihi: z };
      v.daireler.push(kayit);
      return kayit;
    });
  }

  function subeEkle(daireId, ad) {
    return Storage.guncelle(function (v) {
      if (!bul(v.daireler, daireId)) throw new Error('Önce bir daire başkanlığı seçiniz.');
      var kardesler = v.subeler.filter(function (s) { return s.daireId === daireId; });
      ad = adKontrol(kardesler, ad, null, 'Şube müdürlüğü');
      var z = Storage.simdi();
      var kayit = { id: Storage.uid('s'), daireId: daireId, ad: ad, olusturmaTarihi: z, guncellemeTarihi: z };
      v.subeler.push(kayit);
      return kayit;
    });
  }

  function kategoriEkle(subeId, ad) {
    return Storage.guncelle(function (v) {
      var s = bul(v.subeler, subeId);
      if (!s) throw new Error('Önce bir şube müdürlüğü seçiniz.');
      var kardesler = v.kategoriler.filter(function (k) { return k.subeId === subeId; });
      ad = adKontrol(kardesler, ad, null, 'Kategori');
      var z = Storage.simdi();
      var kayit = { id: Storage.uid('c'), subeId: subeId, daireId: s.daireId, ad: ad, olusturmaTarihi: z, guncellemeTarihi: z };
      v.kategoriler.push(kayit);
      return kayit;
    });
  }

  /**
   * Organizasyon adını değiştirir. Klasörler ID ile bağlı olduğundan
   * klasör kayıtları ve numaraları etkilenmez.
   */
  function orgAdDegistir(tur, id, yeniAd) {
    return Storage.guncelle(function (v) {
      var liste, kayit, kardesler, etiket;
      if (tur === 'daire') {
        liste = v.daireler; etiket = 'Daire başkanlığı';
        kayit = bul(liste, id); kardesler = liste;
      } else if (tur === 'sube') {
        liste = v.subeler; etiket = 'Şube müdürlüğü';
        kayit = bul(liste, id);
        kardesler = kayit ? liste.filter(function (s) { return s.daireId === kayit.daireId; }) : [];
      } else {
        liste = v.kategoriler; etiket = 'Kategori';
        kayit = bul(liste, id);
        kardesler = kayit ? liste.filter(function (k) { return k.subeId === kayit.subeId; }) : [];
      }
      if (!kayit) throw new Error(etiket + ' bulunamadı.');
      kayit.ad = adKontrol(kardesler, yeniAd, id, etiket);
      kayit.guncellemeTarihi = Storage.simdi();
      return kayit;
    });
  }

  /** Bir organizasyon kaydına bağlı alt kayıt sayıları. */
  function bagliKayitlar(tur, id) {
    var v = V();
    if (tur === 'daire') {
      return {
        subeler: v.subeler.filter(function (s) { return s.daireId === id; }).length,
        kategoriler: v.kategoriler.filter(function (k) { return k.daireId === id; }).length,
        klasorler: v.klasorler.filter(function (k) { return k.daireId === id; }).length
      };
    }
    if (tur === 'sube') {
      return {
        subeler: 0,
        kategoriler: v.kategoriler.filter(function (k) { return k.subeId === id; }).length,
        klasorler: v.klasorler.filter(function (k) { return k.subeId === id; }).length
      };
    }
    return {
      subeler: 0,
      kategoriler: 0,
      klasorler: v.klasorler.filter(function (k) { return k.kategoriId === id; }).length
    };
  }

  function silinenEkle(v, k) {
    v.silinenNumaralar.push({
      tamNumara: k.tamNumara,
      klasorAdi: k.klasorAdi,
      daireId: k.daireId,
      subeId: k.subeId,
      kategoriId: k.kategoriId,
      silinmeTarihi: Storage.simdi()
    });
    if (v.silinenNumaralar.length > SILINEN_SINIRI) {
      v.silinenNumaralar.splice(0, v.silinenNumaralar.length - SILINEN_SINIRI);
    }
  }

  /**
   * Organizasyon kaydını ve (kullanıcı önceden onay verdiyse) bağlı kayıtları siler.
   * Arayüz bu fonksiyonu yalnızca kullanıcı onayından sonra çağırır.
   */
  function orgSil(tur, id) {
    return Storage.guncelle(function (v) {
      var alan = tur === 'daire' ? 'daireId' : (tur === 'sube' ? 'subeId' : 'kategoriId');
      var silinecekKlasorler = v.klasorler.filter(function (k) { return k[alan] === id; });
      silinecekKlasorler.forEach(function (k) { silinenEkle(v, k); });
      v.klasorler = v.klasorler.filter(function (k) { return k[alan] !== id; });

      var silinenKategori = 0, silinenSube = 0;
      if (tur === 'daire') {
        silinenKategori = v.kategoriler.filter(function (k) { return k.daireId === id; }).length;
        silinenSube = v.subeler.filter(function (s) { return s.daireId === id; }).length;
        v.kategoriler = v.kategoriler.filter(function (k) { return k.daireId !== id; });
        v.subeler = v.subeler.filter(function (s) { return s.daireId !== id; });
        v.daireler = v.daireler.filter(function (d) { return d.id !== id; });
      } else if (tur === 'sube') {
        silinenKategori = v.kategoriler.filter(function (k) { return k.subeId === id; }).length;
        v.kategoriler = v.kategoriler.filter(function (k) { return k.subeId !== id; });
        v.subeler = v.subeler.filter(function (s) { return s.id !== id; });
      } else {
        v.kategoriler = v.kategoriler.filter(function (k) { return k.id !== id; });
      }

      // Hızlı kayıt hafızası silinen kayda işaret ediyorsa temizle
      var ss = v.ayarlar.sonSecim;
      if (!bul(v.daireler, ss.daireId)) ss.daireId = '';
      if (!bul(v.subeler, ss.subeId)) ss.subeId = '';
      if (!bul(v.kategoriler, ss.kategoriId)) ss.kategoriId = '';

      return { klasorler: silinecekKlasorler.length, kategoriler: silinenKategori, subeler: silinenSube };
    });
  }

  // ---------------------------------------------------------------
  // Klasör: doğrulama
  // ---------------------------------------------------------------

  /** "12" → 12. Geçersiz değer için null döner. Sayı kendiliğinden değiştirilmez. */
  function sayiAl(deger) {
    var s = String(deger === null || deger === undefined ? '' : deger).trim();
    if (!/^\d{1,6}$/.test(s)) return null;
    return parseInt(s, 10);
  }

  function tamNumara(oda, dolap, raf, sira) {
    return [oda, dolap, raf, sira].join('-');
  }

  // ---------------------------------------------------------------
  // Konum türleri
  //   arsiv : arşiv odasında; numara ODA-DOLAP-RAF-SIRA (ör. 1-3-1-10)
  //   birim : arşiv dışında (ör. şube müdürü odası); numara ÖNEK-SIRA (ör. isg-1)
  // ---------------------------------------------------------------
  var ONEK_DESENI = /^[A-Za-zÇĞİÖŞÜçğıöşü][A-Za-z0-9ÇĞİÖŞÜçğıöşü]{0,14}$/;

  function arsivMi(k) { return !k || k.konumTuru !== 'birim'; }

  function birimNumara(onEk, sira) { return onEk + '-' + sira; }

  /** Numaralar büyük/küçük harf ve Türkçe karakter farkı gözetmeden karşılaştırılır (ISG-1 = isg-1). */
  function numaraAnahtari(tam) { return Search.normalize(tam); }

  /** Aynı kategoride aynı sıra numarası kontrolü için anahtar. Arşiv dışı klasörler ön ekleriyle ayrı numaralanır. */
  function siraAnahtari(k) {
    return k.daireId + '|' + k.subeId + '|' + k.kategoriId + '|' +
      (arsivMi(k) ? 'a' : 'b:' + Search.normalize(k.onEk)) + '|' + k.klasorNo;
  }

  function tarihGecerli(s) {
    if (!s) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-').map(Number);
    var t = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return t.getUTCFullYear() === p[0] && t.getUTCMonth() === p[1] - 1 && t.getUTCDate() === p[2];
  }

  function bos(x) { return String(x === undefined || x === null ? '' : x).trim() === ''; }

  /**
   * Formdan gelen ham değerleri doğrular ve temiz bir kayıt nesnesi üretir.
   * Dönen nesne: { temiz, hatalar[] }
   */
  function klasorDogrula(g) {
    var v = V();
    var hatalar = [];
    var d = bul(v.daireler, g.daireId);
    var s = bul(v.subeler, g.subeId);
    var c = bul(v.kategoriler, g.kategoriId);
    var birim = g.konumTuru === 'birim';

    if (!d) hatalar.push({ alan: 'daireId', mesaj: 'Daire başkanlığı seçiniz.' });
    if (!s) hatalar.push({ alan: 'subeId', mesaj: 'Şube müdürlüğü seçiniz.' });
    else if (d && s.daireId !== d.id) hatalar.push({ alan: 'subeId', mesaj: 'Seçilen şube bu daire başkanlığına bağlı değil.' });
    if (!c) hatalar.push({ alan: 'kategoriId', mesaj: 'Kategori seçiniz.' });
    else if (s && c.subeId !== s.id) hatalar.push({ alan: 'kategoriId', mesaj: 'Seçilen kategori bu şube müdürlüğüne bağlı değil.' });

    var etiketler = birim ? { klasorNo: 'Klasör sıra numarası' }
      : { odaNo: 'Oda numarası', dolapNo: 'Dolap numarası', rafNo: 'Raf numarası', klasorNo: 'Klasör sıra numarası' };
    var no = { odaNo: null, dolapNo: null, rafNo: null, klasorNo: null };
    Object.keys(etiketler).forEach(function (a) {
      no[a] = sayiAl(g[a]);
      if (bos(g[a])) hatalar.push({ alan: a, mesaj: etiketler[a] + ' girilmelidir.' });
      else if (no[a] === null) hatalar.push({ alan: a, mesaj: etiketler[a] + ' yalnızca rakamlardan oluşmalıdır (en fazla 6 hane).' });
    });

    var konumAdi = '', onEk = '';
    if (birim) {
      konumAdi = adTemizle(g.konumAdi);
      onEk = String(g.onEk || '').trim();
      if (!konumAdi) hatalar.push({ alan: 'konumAdi', mesaj: 'Klasörün bulunduğu yer (konum adı) girilmelidir. Ör: Şube Müdürü Odası' });
      else if (konumAdi.length > 150) hatalar.push({ alan: 'konumAdi', mesaj: 'Konum adı en fazla 150 karakter olabilir.' });
      if (!onEk) hatalar.push({ alan: 'onEk', mesaj: 'Numara ön eki girilmelidir. Ör: isg' });
      else if (!ONEK_DESENI.test(onEk)) hatalar.push({ alan: 'onEk', mesaj: 'Ön ek harfle başlamalı; yalnızca harf ve rakam içerebilir (boşluk ve tire olmadan, en fazla 15 karakter). Ör: isg' });
    }

    var ad = adTemizle(g.klasorAdi);
    if (ad.length > 300) hatalar.push({ alan: 'klasorAdi', mesaj: 'Klasör adı en fazla 300 karakter olabilir.' });

    var aciklama = String(g.aciklama || '').trim();
    var notlar = String(g.notlar || '').trim();
    if (aciklama.length > 3000) hatalar.push({ alan: 'aciklama', mesaj: 'Açıklama en fazla 3000 karakter olabilir.' });
    if (notlar.length > 3000) hatalar.push({ alan: 'notlar', mesaj: 'Ek notlar en fazla 3000 karakter olabilir.' });

    var bas = String(g.baslangicTarihi || '').trim();
    var bit = String(g.bitisTarihi || '').trim();
    if (!tarihGecerli(bas)) hatalar.push({ alan: 'baslangicTarihi', mesaj: 'Başlangıç tarihi geçersiz.' });
    if (!tarihGecerli(bit)) hatalar.push({ alan: 'bitisTarihi', mesaj: 'Bitiş tarihi geçersiz.' });
    if (bas && bit && tarihGecerli(bas) && tarihGecerli(bit) && bit < bas) {
      hatalar.push({ alan: 'bitisTarihi', mesaj: 'Bitiş tarihi başlangıç tarihinden önce olamaz.' });
    }

    var tam = '';
    if (birim) {
      if (onEk && ONEK_DESENI.test(onEk) && no.klasorNo !== null) tam = birimNumara(onEk, no.klasorNo);
    } else if (no.odaNo !== null && no.dolapNo !== null && no.rafNo !== null && no.klasorNo !== null) {
      tam = tamNumara(no.odaNo, no.dolapNo, no.rafNo, no.klasorNo);
    }

    var temiz = {
      daireId: d ? d.id : '',
      subeId: s ? s.id : '',
      kategoriId: c ? c.id : '',
      konumTuru: birim ? 'birim' : 'arsiv',
      konumAdi: konumAdi,
      onEk: onEk,
      odaNo: no.odaNo,
      dolapNo: no.dolapNo,
      rafNo: no.rafNo,
      klasorNo: no.klasorNo,
      tamNumara: tam,
      klasorAdi: ad,
      aciklama: aciklama,
      baslangicTarihi: bas,
      bitisTarihi: bit,
      notlar: notlar
    };
    return { temiz: temiz, hatalar: hatalar };
  }

  /**
   * Çakışma kontrolü.
   * t: doğrulanmış kayıt (konumTuru, onEk, oda/dolap/raf, klasorNo, tamNumara ve organizasyon bilgileriyle)
   * haricId: düzenlenen kaydın kendisi (kendisiyle çakışmaz)
   */
  function cakismalar(t, haricId) {
    var v = V();
    var sonuc = { fiziksel: null, organizasyon: null, silinmis: null };
    var tam = t.tamNumara;
    if (!tam) {
      if (arsivMi(t) && [t.odaNo, t.dolapNo, t.rafNo, t.klasorNo].every(function (x) { return x !== null && x !== undefined && x !== ''; })) {
        tam = tamNumara(t.odaNo, t.dolapNo, t.rafNo, t.klasorNo);
      } else if (!arsivMi(t) && t.onEk && t.klasorNo !== null && t.klasorNo !== undefined && t.klasorNo !== '') {
        tam = birimNumara(t.onEk, t.klasorNo);
      }
    }
    if (!tam) return sonuc;
    var anahtar = numaraAnahtari(tam);
    var sira = t.kategoriId ? siraAnahtari(t) : null;
    for (var i = 0; i < v.klasorler.length; i++) {
      var k = v.klasorler[i];
      if (k.id === haricId) continue;
      if (!sonuc.fiziksel && numaraAnahtari(k.tamNumara) === anahtar) sonuc.fiziksel = k;
      if (!sonuc.organizasyon && sira && siraAnahtari(k) === sira) sonuc.organizasyon = k;
      if (sonuc.fiziksel && sonuc.organizasyon) break;
    }
    for (var j = v.silinenNumaralar.length - 1; j >= 0; j--) {
      if (numaraAnahtari(v.silinenNumaralar[j].tamNumara) === anahtar) { sonuc.silinmis = v.silinenNumaralar[j]; break; }
    }
    return sonuc;
  }

  function cakismaHatalari(c) {
    var hatalar = [];
    if (c.fiziksel) {
      hatalar.push({
        alan: 'konum',
        mesaj: c.fiziksel.tamNumara + ' numarası zaten kayıtlı ("' + adGoster(c.fiziksel) + '"). Aynı numara ikinci bir klasöre verilemez.',
        kayitId: c.fiziksel.id
      });
    }
    if (c.organizasyon) {
      var o = c.organizasyon;
      hatalar.push({
        alan: 'klasorNo',
        mesaj: 'Bu daire/şube/kategori altında ' + (arsivMi(o) ? '' : '"' + o.onEk + '" ön ekiyle ') + o.klasorNo +
          ' sıra numarası zaten kullanılıyor (' + o.tamNumara + ' – "' + adGoster(o) + '").',
        kayitId: o.id
      });
    }
    return hatalar;
  }

  /** Doğrulanmış veriden yeni klasör kaydı nesnesi üretir. */
  function kayitOlustur(t, zaman) {
    zaman = zaman || Storage.simdi();
    var birim = t.konumTuru === 'birim';
    return {
      id: Storage.uid('k'),
      daireId: t.daireId,
      subeId: t.subeId,
      kategoriId: t.kategoriId,
      konumTuru: birim ? 'birim' : 'arsiv',
      konumAdi: birim ? t.konumAdi : '',
      onEk: birim ? t.onEk : '',
      odaNo: birim ? null : t.odaNo,
      dolapNo: birim ? null : t.dolapNo,
      rafNo: birim ? null : t.rafNo,
      klasorNo: t.klasorNo,
      tamNumara: t.tamNumara,
      klasorAdi: t.klasorAdi,
      aciklama: t.aciklama || '',
      baslangicTarihi: t.baslangicTarihi || '',
      bitisTarihi: t.bitisTarihi || '',
      notlar: t.notlar || '',
      kayitTarihi: zaman,
      guncellemeTarihi: zaman
    };
  }

  function sonSecimOlustur(t) {
    return {
      daireId: t.daireId, subeId: t.subeId, kategoriId: t.kategoriId,
      konumTuru: t.konumTuru || 'arsiv', konumAdi: t.konumAdi || '', onEk: t.onEk || '',
      odaNo: t.odaNo === null ? '' : t.odaNo, dolapNo: t.dolapNo === null ? '' : t.dolapNo, rafNo: t.rafNo === null ? '' : t.rafNo
    };
  }

  /**
   * Klasör kaydeder (id verilirse günceller).
   * secenek.silinmisOnay: Daha önce silinmiş bir numaranın tekrar kullanımına kullanıcı onay verdi.
   */
  function klasorKaydet(girdi, id, secenek) {
    secenek = secenek || {};
    return Storage.guncelle(function (v) {
      var mevcut = id ? bul(v.klasorler, id) : null;
      if (id && !mevcut) throw new Error('Düzenlenecek klasör kaydı bulunamadı. Başka bir pencerede silinmiş olabilir.');

      var d = klasorDogrula(girdi);
      if (d.hatalar.length) throw hataOlustur(d.hatalar);
      var t = d.temiz;

      var c = cakismalar(t, id);
      var ch = cakismaHatalari(c);
      if (ch.length) throw hataOlustur(ch, 'CAKISMA');

      var numaraDegisti = !mevcut || numaraAnahtari(mevcut.tamNumara) !== numaraAnahtari(t.tamNumara);
      if (c.silinmis && numaraDegisti && !secenek.silinmisOnay) {
        var e = hataOlustur([{ alan: 'konum', mesaj: t.tamNumara + ' numarası daha önce silinmiş bir klasöre aitti.' }], 'SILINMIS');
        e.silinmis = c.silinmis;
        throw e;
      }

      var zaman = Storage.simdi();
      if (mevcut) {
        if (numaraDegisti) gecmiseEkle(mevcut, zaman);
        Object.keys(t).forEach(function (a) { mevcut[a] = t[a]; });
        mevcut.guncellemeTarihi = zaman;
        return mevcut;
      }
      var kayit = kayitOlustur(t, zaman);
      v.klasorler.push(kayit);
      v.ayarlar.sonSecim = sonSecimOlustur(t);
      return kayit;
    });
  }

  function klasorSil(id) {
    return Storage.guncelle(function (v) {
      var k = bul(v.klasorler, id);
      if (!k) throw new Error('Silinecek klasör bulunamadı.');
      silinenEkle(v, k);
      v.klasorler = v.klasorler.filter(function (x) { return x.id !== id; });
      return k;
    });
  }

  // ---------------------------------------------------------------
  // Toplu kayıt (kağıttan aktarım): raf başına sıra aralığı
  // ---------------------------------------------------------------

  /** "70, 123-124" → {set, hata} */
  function haricCoz(metin) {
    var set = {}, hata = null;
    String(metin || '').split(/[,;\s]+/).filter(Boolean).forEach(function (p) {
      var m = p.match(/^(\d{1,6})(?:-(\d{1,6}))?$/);
      if (!m) { hata = 'Hariç tutulacak numaralar anlaşılamadı: "' + p + '". Örnek: 70, 123-124'; return; }
      var a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
      if (b < a || b - a > 5000) { hata = 'Hariç aralığı hatalı: "' + p + '"'; return; }
      for (var n = a; n <= b; n++) set[n] = true;
    });
    return { set: set, hata: hata };
  }

  /**
   * Toplu kayıt planı. Veriyi değiştirmez.
   * org: {daireId, subeId, kategoriId}
   * satirlar: [{oda, dolap, raf, ilk, son}]  (kullanıcının girdiği değerler)
   * ortak: {klasorAdi, aciklama, haric}
   */
  function topluPlan(org, satirlar, ortak) {
    var v = V();
    ortak = ortak || {};
    var hatalar = [];
    var d = bul(v.daireler, org.daireId), s = bul(v.subeler, org.subeId), c = bul(v.kategoriler, org.kategoriId);
    if (!d || !s || !c || s.daireId !== d.id || c.subeId !== s.id) hatalar.push('Daire başkanlığı, şube müdürlüğü ve kategori seçiniz.');
    var birim = ortak.konumTuru === 'birim';
    var konumAdi = adTemizle(ortak.konumAdi);
    if (birim && !konumAdi) hatalar.push('Arşiv dışı klasörler için konum adını girin (ör. Şube Müdürü Odası).');
    var haric = haricCoz(ortak.haric);
    if (haric.hata) hatalar.push(haric.hata);
    var ad = adTemizle(ortak.klasorAdi);
    var aciklama = String(ortak.aciklama || '').trim();
    if (ad.length > 300) hatalar.push('Klasör adı en fazla 300 karakter olabilir.');

    // Mevcut kayıtlar için hızlı arama tabloları
    var fiziksel = {}, sira = {}, silinen = {};
    v.klasorler.forEach(function (k) {
      fiziksel[numaraAnahtari(k.tamNumara)] = k;
      sira[siraAnahtari(k)] = k;
    });
    v.silinenNumaralar.forEach(function (x) { silinen[numaraAnahtari(x.tamNumara)] = x; });

    var gruplar = [], kayitlar = [], listede = {}, listedeSira = {}, toplam = 0;
    satirlar.forEach(function (st, i) {
      var no = i + 1;
      var o = null, dl = null, r = null, onEk = '';
      var deger = function (x) { return String(x === undefined || x === null ? '' : x).trim(); };
      var ilkHam = deger(st.ilk), sonHam = deger(st.son);
      if (birim) {
        onEk = deger(st.onEk);
        // Yalnızca ön ek (önceki satırdan kopyalanmış) dolu, sıra boşsa boş satır sayılır
        if (ilkHam === '' && sonHam === '') return;
        if (!ONEK_DESENI.test(onEk)) { hatalar.push(no + '. satır: geçerli bir ön ek girin (harfle başlayan, boşluksuz; ör. isg).'); return; }
      } else {
        // Yalnızca oda/dolap (önceki satırdan kopyalanmış) dolu, raf ve sıra boşsa boş satır sayılır
        if (deger(st.raf) === '' && ilkHam === '' && sonHam === '') return;
        o = sayiAl(st.oda); dl = sayiAl(st.dolap); r = sayiAl(st.raf);
        if ([o, dl, r].some(function (x) { return x === null; })) { hatalar.push(no + '. satır: oda, dolap ve raf numarası girilmelidir.'); return; }
      }
      var a = sayiAl(ilkHam);
      var b = sonHam === '' ? a : sayiAl(sonHam);
      if (a === null || b === null) { hatalar.push(no + '. satır: ilk (ve son) klasör sıra numarası girilmelidir.'); return; }
      if (b < a) { hatalar.push(no + '. satır: son sıra numarası ilk sıra numarasından küçük olamaz.'); return; }
      if (b - a + 1 > 2000) { hatalar.push(no + '. satır: bir satırda en fazla 2000 klasör olabilir.'); return; }
      var g = { satir: no, birim: birim, onEk: onEk, oda: o, dolap: dl, raf: r, ilk: a, son: b, yeni: 0, cakisma: 0, silinmis: 0, haric: 0, sorunlar: [] };
      for (var n = a; n <= b; n++) {
        if (haric.set[n]) { g.haric++; continue; }
        var tam = birim ? birimNumara(onEk, n) : tamNumara(o, dl, r, n);
        var t = {
          daireId: org.daireId, subeId: org.subeId, kategoriId: org.kategoriId,
          konumTuru: birim ? 'birim' : 'arsiv', konumAdi: birim ? konumAdi : '', onEk: onEk,
          odaNo: o, dolapNo: dl, rafNo: r, klasorNo: n, tamNumara: tam,
          klasorAdi: ad, aciklama: aciklama, baslangicTarihi: '', bitisTarihi: '', notlar: ''
        };
        var na = numaraAnahtari(tam), sa = siraAnahtari(t);
        var durum = 'yeni', mesaj = '';
        if (fiziksel[na]) { durum = 'cakisma'; mesaj = tam + ' zaten kayıtlı ("' + adGoster(fiziksel[na]) + '")'; }
        else if (sira[sa]) { durum = 'cakisma'; mesaj = 'Sıra ' + n + ' bu kategoride zaten var (' + sira[sa].tamNumara + ')'; }
        else if (listede[na] || listedeSira[sa]) { durum = 'cakisma'; mesaj = 'Sıra ' + n + ' listede iki kez geçiyor (' + (listede[na] || listedeSira[sa]) + '. satır)'; }
        else if (silinen[na]) { durum = 'silinmis'; mesaj = tam + ' daha önce silinmiş bir klasöre aitti'; }
        if (durum !== 'cakisma') { listede[na] = no; listedeSira[sa] = no; }
        g[durum]++;
        if (mesaj) g.sorunlar.push({ durum: durum, mesaj: mesaj });
        kayitlar.push({ t: t, durum: durum });
        toplam++;
      }
      gruplar.push(g);
    });
    if (!gruplar.length && !hatalar.length) hatalar.push('En az bir raf satırı doldurunuz.');
    if (toplam > 10000) hatalar.push('Tek seferde en fazla 10.000 klasör kaydedilebilir.');
    var say = function (dr) { return kayitlar.filter(function (x) { return x.durum === dr; }).length; };
    return {
      hatalar: hatalar, gruplar: gruplar, kayitlar: kayitlar,
      sayac: { yeni: say('yeni'), cakisma: say('cakisma'), silinmis: say('silinmis'),
        haric: gruplar.reduce(function (t, g) { return t + g.haric; }, 0) }
    };
  }

  /** Planı kaydeder. Çakışanlar her durumda atlanır; silinmiş numaralar yalnızca onay varsa eklenir. */
  function topluKaydet(plan, silinmisDahil) {
    if (plan.hatalar.length) throw new Error(plan.hatalar.join('\n'));
    return Storage.guncelle(function (v) {
      var z = Storage.simdi(), eklenen = 0, atlanan = 0, son = null;
      var fiziksel = {}, sira = {};
      v.klasorler.forEach(function (k) {
        fiziksel[numaraAnahtari(k.tamNumara)] = true;
        sira[siraAnahtari(k)] = true;
      });
      plan.kayitlar.forEach(function (x) {
        if (x.durum === 'cakisma' || (x.durum === 'silinmis' && !silinmisDahil)) return;
        var t = x.t, na = numaraAnahtari(t.tamNumara), sk = siraAnahtari(t);
        if (fiziksel[na] || sira[sk]) { atlanan++; return; }   // önizlemeden sonra eklenmiş olabilir
        v.klasorler.push(kayitOlustur(t, z));
        fiziksel[na] = true; sira[sk] = true;
        eklenen++; son = t;
      });
      if (son) {
        v.ayarlar.sonSecim = sonSecimOlustur(son);
      }
      return { eklenen: eklenen, atlanan: atlanan };
    });
  }

  // ---------------------------------------------------------------
  // Dolap düzeni (isteğe bağlı ayarlar)
  //   Ön yüz rafları 1..onRaf, arka yüz rafları onRaf+1..onRaf+arkaRaf olarak numaralanır.
  //   Boş bırakılan değer null olarak saklanır; hiçbir alan zorunlu değildir.
  // ---------------------------------------------------------------
  function ayarSayisi(x, enFazla, etiket) {
    var s = String(x === undefined || x === null ? '' : x).trim();
    if (s === '') return null;
    if (!/^\d{1,4}$/.test(s)) throw new Error(etiket + ' yalnızca rakam olabilir (boş da bırakabilirsiniz).');
    var n = parseInt(s, 10);
    if (n > enFazla) throw new Error(etiket + ' en fazla ' + enFazla + ' olabilir.');
    return n;
  }

  function ayarTemizle(g) {
    return {
      onRaf: ayarSayisi(g.onRaf, 200, 'Ön yüz raf sayısı'),
      arkaRaf: ayarSayisi(g.arkaRaf, 200, 'Arka yüz raf sayısı'),
      kapasite: ayarSayisi(g.kapasite, 500, 'Raf kapasitesi')
    };
  }

  function dolapAnahtari(oda, dolap) { return oda + '-' + dolap; }

  /** Dolabın geçerli düzeni: dolaba özel değer, yoksa genel varsayılan, o da yoksa null. */
  function dolapAyari(oda, dolap) {
    var v = V();
    var ozel = v.dolapAyarlari[dolapAnahtari(oda, dolap)] || null;
    var gv = v.ayarlar.dolapVarsayilan || {};
    function sec(a) { return ozel && ozel[a] !== null && ozel[a] !== undefined ? ozel[a] : (gv[a] !== undefined ? gv[a] : null); }
    var sonuc = { onRaf: sec('onRaf'), arkaRaf: sec('arkaRaf'), kapasite: sec('kapasite'), ozel: ozel, varsayilan: gv };
    if (!sonuc.onRaf) sonuc.arkaRaf = sonuc.arkaRaf || null;
    return sonuc;
  }

  /** Raf numarasının hangi yüzde, kaçıncı raf olduğu (düzen biliniyorsa) */
  function rafYuzu(oda, dolap, raf) {
    var a = dolapAyari(oda, dolap);
    if (!a.onRaf) return null;
    if (raf <= a.onRaf) return { yuz: 'on', sira: raf, ad: 'Ön yüz' };
    if (a.arkaRaf && raf <= a.onRaf + a.arkaRaf) return { yuz: 'arka', sira: raf - a.onRaf, ad: 'Arka yüz' };
    return { yuz: 'disinda', sira: raf, ad: 'Tanımlı rafların dışında' };
  }

  function dolapAyariKaydet(oda, dolap, g) {
    return Storage.guncelle(function (v) {
      var t = ayarTemizle(g);
      var k = dolapAnahtari(oda, dolap);
      if (t.onRaf === null && t.arkaRaf === null && t.kapasite === null) delete v.dolapAyarlari[k];
      else v.dolapAyarlari[k] = t;
      return t;
    });
  }

  function dolapVarsayilanKaydet(g) {
    return Storage.guncelle(function (v) {
      v.ayarlar.dolapVarsayilan = ayarTemizle(g);
      return v.ayarlar.dolapVarsayilan;
    });
  }

  // ---------------------------------------------------------------
  // "Nerede kaldım": bir şubenin her kategorisinde verilen son numara
  // ---------------------------------------------------------------
  function sonNumaralar(subeId) {
    var v = V();
    var kats = kategoriler(subeId);
    return kats.map(function (c) {
      var liste = v.klasorler.filter(function (k) { return k.kategoriId === c.id; });
      var arsiv = liste.filter(arsivMi);
      var enBuyuk = null, sonEklenen = null;
      arsiv.forEach(function (k) {
        if (!enBuyuk || k.klasorNo > enBuyuk.klasorNo) enBuyuk = k;
      });
      liste.forEach(function (k) {
        if (!sonEklenen || k.kayitTarihi > sonEklenen.kayitTarihi) sonEklenen = k;
      });
      var raf = null;
      if (enBuyuk) {
        var ayni = v.klasorler.filter(function (k) {
          return arsivMi(k) && k.odaNo === enBuyuk.odaNo && k.dolapNo === enBuyuk.dolapNo && k.rafNo === enBuyuk.rafNo;
        }).length;
        var ay = dolapAyari(enBuyuk.odaNo, enBuyuk.dolapNo);
        raf = { dolu: ayni, kapasite: ay.kapasite, yuz: rafYuzu(enBuyuk.odaNo, enBuyuk.dolapNo, enBuyuk.rafNo),
          toplamRaf: ay.onRaf ? ay.onRaf + (ay.arkaRaf || 0) : null };
      }
      // Arşiv dışı: ön ek başına en büyük numara
      var onEkler = {};
      liste.filter(function (k) { return !arsivMi(k); }).forEach(function (k) {
        var a = Search.normalize(k.onEk);
        if (!onEkler[a] || k.klasorNo > onEkler[a].klasorNo) onEkler[a] = k;
      });
      return {
        kategori: c,
        toplam: liste.length,
        arsivSayisi: arsiv.length,
        enBuyuk: enBuyuk,
        raf: raf,
        sonEklenen: sonEklenen,
        disari: Object.keys(onEkler).map(function (a) { return onEkler[a]; })
          .sort(function (x, y) { return x.onEk.localeCompare(y.onEk, 'tr'); })
      };
    });
  }

  // ---------------------------------------------------------------
  // Taşıma (tek klasör veya toplu)
  // ---------------------------------------------------------------
  /** Klasörün eski numarasını ve yerini geçmişe yazar (son 20 kayıt tutulur). */
  function gecmiseEkle(k, zaman) {
    if (!Array.isArray(k.gecmis)) k.gecmis = [];
    k.gecmis.push({
      tarih: zaman || Storage.simdi(),
      eskiNumara: k.tamNumara,
      eskiKonum: arsivMi(k) ? 'Oda ' + k.odaNo + ' · Dolap ' + k.dolapNo + ' · Raf ' + k.rafNo : 'Arşiv dışı: ' + k.konumAdi
    });
    if (k.gecmis.length > 20) k.gecmis.splice(0, k.gecmis.length - 20);
  }

  /**
   * Taşıma planı. Veriyi değiştirmez.
   * hedef: { konumTuru, odaNo, dolapNo, rafNo, konumAdi, onEk, siraModu: 'koru'|'yeni', baslangic }
   *   Boş bırakılan oda/dolap/raf/konum/ön ek alanları klasörün mevcut değeriyle aynı kalır.
   */
  function tasimaPlani(idler, hedef) {
    var v = V();
    var hatalar = [];
    var secili = {};
    idler.forEach(function (id) { secili[id] = true; });
    var klasorlerim = v.klasorler.filter(function (k) { return secili[k.id]; })
      .sort(function (a, b) { return Search.numaraKarsilastir(a, b); });
    if (!klasorlerim.length) hatalar.push('Taşınacak klasör seçilmedi.');
    var birim = hedef.konumTuru === 'birim';

    function sayiVeyaBos(x, etiket) {
      if (bos(x)) return null;
      var n = sayiAl(x);
      if (n === null) hatalar.push(etiket + ' yalnızca rakamlardan oluşmalıdır.');
      return n;
    }
    var hOda = birim ? null : sayiVeyaBos(hedef.odaNo, 'Oda numarası');
    var hDolap = birim ? null : sayiVeyaBos(hedef.dolapNo, 'Dolap numarası');
    var hRaf = birim ? null : sayiVeyaBos(hedef.rafNo, 'Raf numarası');
    var hKonum = birim ? adTemizle(hedef.konumAdi) : '';
    var hOnEk = birim ? String(hedef.onEk || '').trim() : '';
    if (hOnEk && !ONEK_DESENI.test(hOnEk)) hatalar.push('Ön ek harfle başlamalı; boşluk ve tire içermemeli (ör. isg).');
    if (hKonum.length > 150) hatalar.push('Konum adı en fazla 150 karakter olabilir.');
    var yeniSira = hedef.siraModu === 'yeni';
    var bas = yeniSira ? sayiAl(hedef.baslangic) : null;
    if (yeniSira && bas === null) hatalar.push('Yeni sıra numaraları için başlangıç numarasını girin.');
    if (hatalar.length) return { hatalar: hatalar, satirlar: [], sayac: { tasinacak: 0, cakisma: 0, ayni: 0, eksik: 0 } };

    // Taşınmayan klasörlerin numaraları
    var fiziksel = {}, sira = {};
    v.klasorler.forEach(function (k) {
      if (secili[k.id]) return;
      fiziksel[numaraAnahtari(k.tamNumara)] = k;
      sira[siraAnahtari(k)] = k;
    });
    var planNo = {}, planSira = {};
    var satirlar = klasorlerim.map(function (k, i) {
      var y = {
        daireId: k.daireId, subeId: k.subeId, kategoriId: k.kategoriId,
        konumTuru: birim ? 'birim' : 'arsiv',
        klasorNo: yeniSira ? bas + i : k.klasorNo
      };
      var eksik = [];
      if (birim) {
        y.odaNo = null; y.dolapNo = null; y.rafNo = null;
        y.konumAdi = hKonum || (!arsivMi(k) ? k.konumAdi : '');
        y.onEk = hOnEk || (!arsivMi(k) ? k.onEk : '');
        if (!y.konumAdi) eksik.push('konum adı');
        if (!y.onEk) eksik.push('ön ek');
        y.tamNumara = eksik.length ? '' : birimNumara(y.onEk, y.klasorNo);
      } else {
        y.konumAdi = ''; y.onEk = '';
        y.odaNo = hOda !== null ? hOda : (arsivMi(k) ? k.odaNo : null);
        y.dolapNo = hDolap !== null ? hDolap : (arsivMi(k) ? k.dolapNo : null);
        y.rafNo = hRaf !== null ? hRaf : (arsivMi(k) ? k.rafNo : null);
        if (y.odaNo === null) eksik.push('oda');
        if (y.dolapNo === null) eksik.push('dolap');
        if (y.rafNo === null) eksik.push('raf');
        y.tamNumara = eksik.length ? '' : tamNumara(y.odaNo, y.dolapNo, y.rafNo, y.klasorNo);
      }
      var satir = { k: k, yeni: y, durum: 'tasinacak', mesaj: '' };
      if (eksik.length) {
        satir.durum = 'eksik';
        satir.mesaj = 'Klasör arşiv ' + (birim ? 'içinde' : 'dışında') + '; yeni ' + eksik.join(', ') + ' girilmeli.';
        return satir;
      }
      var na = numaraAnahtari(y.tamNumara), sa = siraAnahtari(y);
      if (na === numaraAnahtari(k.tamNumara) && y.konumTuru === (k.konumTuru || 'arsiv') && (y.konumAdi || '') === (k.konumAdi || '')) {
        satir.durum = 'ayni'; satir.mesaj = 'Yeri değişmiyor.';
      } else if (fiziksel[na]) {
        satir.durum = 'cakisma'; satir.mesaj = y.tamNumara + ' numarası başka bir klasörde ("' + adGoster(fiziksel[na]) + '").';
      } else if (sira[sa]) {
        satir.durum = 'cakisma'; satir.mesaj = 'Bu kategoride ' + y.klasorNo + ' sıra numarası başka bir klasörde (' + sira[sa].tamNumara + ').';
      } else if (planNo[na] || planSira[sa]) {
        satir.durum = 'cakisma'; satir.mesaj = 'Seçilen klasörlerden ikisi aynı numaraya düşüyor.';
      }
      if (satir.durum !== 'cakisma') { planNo[na] = true; planSira[sa] = true; }
      return satir;
    });
    var say = function (d) { return satirlar.filter(function (x) { return x.durum === d; }).length; };
    return { hatalar: [], satirlar: satirlar, sayac: { tasinacak: say('tasinacak'), cakisma: say('cakisma'), ayni: say('ayni'), eksik: say('eksik') } };
  }

  /** Planı uygular. Yalnızca "taşınacak" durumundaki klasörler taşınır. */
  function tasimaUygula(plan) {
    if (plan.hatalar.length) throw new Error(plan.hatalar.join('\n'));
    return Storage.guncelle(function (v) {
      var tasinacak = plan.satirlar.filter(function (x) { return x.durum === 'tasinacak'; });
      var idler = {};
      tasinacak.forEach(function (x) { idler[x.k.id] = true; });
      // Önizlemeden sonra veri değişmiş olabilir: taşınmayanlarla son bir kez karşılaştır
      var fiziksel = {}, sira = {};
      v.klasorler.forEach(function (k) {
        if (idler[k.id]) return;
        fiziksel[numaraAnahtari(k.tamNumara)] = true;
        sira[siraAnahtari(k)] = true;
      });
      var z = Storage.simdi(), tasinan = 0, atlanan = 0;
      tasinacak.forEach(function (x) {
        var k = bul(v.klasorler, x.k.id);
        var na = numaraAnahtari(x.yeni.tamNumara), sa = siraAnahtari(x.yeni);
        if (!k || fiziksel[na] || sira[sa]) { atlanan++; return; }
        gecmiseEkle(k, z);
        ['konumTuru', 'konumAdi', 'onEk', 'odaNo', 'dolapNo', 'rafNo', 'klasorNo', 'tamNumara'].forEach(function (a) { k[a] = x.yeni[a]; });
        k.guncellemeTarihi = z;
        fiziksel[na] = true; sira[sa] = true;
        tasinan++;
      });
      return { tasinan: tasinan, atlanan: atlanan };
    });
  }

  // ---------------------------------------------------------------
  // İstatistik ve listeler
  // ---------------------------------------------------------------
  function istatistik() {
    var v = V();
    var oda = {}, dolap = {}, raf = {}, disarida = 0, konum = {};
    v.klasorler.forEach(function (k) {
      if (!arsivMi(k)) { disarida++; konum[Search.normalize(k.konumAdi)] = 1; return; }
      oda[k.odaNo] = 1;
      dolap[k.odaNo + '-' + k.dolapNo] = 1;
      raf[k.odaNo + '-' + k.dolapNo + '-' + k.rafNo] = 1;
    });
    return {
      klasor: v.klasorler.length,
      daire: v.daireler.length,
      sube: v.subeler.length,
      kategori: v.kategoriler.length,
      oda: Object.keys(oda).length,
      dolap: Object.keys(dolap).length,
      raf: Object.keys(raf).length,
      disarida: disarida,
      disKonum: Object.keys(konum).length
    };
  }

  function sonEklenenler(n) {
    return V().klasorler.slice().sort(function (a, b) {
      return a.kayitTarihi < b.kayitTarihi ? 1 : (a.kayitTarihi > b.kayitTarihi ? -1 : 0);
    }).slice(0, n || 10);
  }

  function sonDuzenlenenler(n) {
    return V().klasorler.filter(function (k) { return k.guncellemeTarihi && k.guncellemeTarihi !== k.kayitTarihi; })
      .sort(function (a, b) { return a.guncellemeTarihi < b.guncellemeTarihi ? 1 : -1; })
      .slice(0, n || 10);
  }

  // ---------------------------------------------------------------
  // Fiziksel arşiv (oda → dolap → raf → klasör)
  // ---------------------------------------------------------------
  function grupla(liste, anahtar) {
    var g = {};
    liste.forEach(function (k) {
      var a = k[anahtar];
      if (!g[a]) g[a] = [];
      g[a].push(k);
    });
    return Object.keys(g).map(Number).sort(function (a, b) { return a - b; }).map(function (no) {
      return { no: no, klasorler: g[no] };
    });
  }

  function odalar() {
    return grupla(V().klasorler.filter(arsivMi), 'odaNo').map(function (o) {
      return { no: o.no, klasorSayisi: o.klasorler.length, altSayisi: grupla(o.klasorler, 'dolapNo').length };
    });
  }

  function dolaplar(oda) {
    var l = V().klasorler.filter(function (k) { return arsivMi(k) && k.odaNo === oda; });
    return grupla(l, 'dolapNo').map(function (d) {
      return { no: d.no, klasorSayisi: d.klasorler.length, altSayisi: grupla(d.klasorler, 'rafNo').length };
    });
  }

  function raflar(oda, dolap) {
    var l = V().klasorler.filter(function (k) { return arsivMi(k) && k.odaNo === oda && k.dolapNo === dolap; });
    return grupla(l, 'rafNo').map(function (r) {
      var sira = r.klasorler.map(function (k) { return k.klasorNo; }).sort(function (a, b) { return a - b; });
      return { no: r.no, klasorSayisi: r.klasorler.length, ilk: sira[0], son: sira[sira.length - 1] };
    });
  }

  function raftakiler(oda, dolap, raf) {
    return V().klasorler.filter(function (k) {
      return arsivMi(k) && k.odaNo === oda && k.dolapNo === dolap && k.rafNo === raf;
    }).sort(function (a, b) { return a.klasorNo - b.klasorNo; });
  }

  /** Arşiv dışındaki konumlar: [{ad, klasorSayisi, onEkler[]}] */
  function disKonumlar() {
    var g = {};
    V().klasorler.forEach(function (k) {
      if (arsivMi(k)) return;
      var a = Search.normalize(k.konumAdi);
      if (!g[a]) g[a] = { ad: k.konumAdi, klasorSayisi: 0, onEkler: {} };
      g[a].klasorSayisi++;
      g[a].onEkler[k.onEk] = 1;
    });
    return Object.keys(g).map(function (a) { var x = g[a]; x.onEkler = Object.keys(x.onEkler); return x; })
      .sort(function (a, b) { return a.ad.localeCompare(b.ad, 'tr'); });
  }

  function konumdakiler(konumAdi) {
    var a = Search.normalize(konumAdi);
    return V().klasorler.filter(function (k) { return !arsivMi(k) && Search.normalize(k.konumAdi) === a; })
      .sort(function (x, y) { return Search.normalize(x.onEk).localeCompare(Search.normalize(y.onEk)) || (x.klasorNo - y.klasorNo); });
  }

  /** Daha önce kullanılan konum adları ve ön ekler (öneri listeleri için) */
  function kullanilanlar(alan) {
    var g = {};
    V().klasorler.forEach(function (k) { if (!arsivMi(k) && k[alan]) g[Search.normalize(k[alan])] = k[alan]; });
    return Object.keys(g).map(function (a) { return g[a]; }).sort(function (a, b) { return a.localeCompare(b, 'tr'); });
  }

  return {
    arsivMi: arsivMi, birimNumara: birimNumara, numaraAnahtari: numaraAnahtari, siraAnahtari: siraAnahtari, ONEK_DESENI: ONEK_DESENI,
    disKonumlar: disKonumlar, konumdakiler: konumdakiler, kullanilanlar: kullanilanlar,
    dolapAyari: dolapAyari, rafYuzu: rafYuzu, dolapAyariKaydet: dolapAyariKaydet, dolapVarsayilanKaydet: dolapVarsayilanKaydet,
    sonNumaralar: sonNumaralar, tasimaPlani: tasimaPlani, tasimaUygula: tasimaUygula,
    daireler: daireler, subeler: subeler, kategoriler: kategoriler,
    daire: daire, sube: sube, kategori: kategori, klasor: klasor,
    daireEkle: daireEkle, subeEkle: subeEkle, kategoriEkle: kategoriEkle,
    orgAdDegistir: orgAdDegistir, bagliKayitlar: bagliKayitlar, orgSil: orgSil,
    sayiAl: sayiAl, tamNumara: tamNumara, tarihGecerli: tarihGecerli,
    klasorDogrula: klasorDogrula, cakismalar: cakismalar, cakismaHatalari: cakismaHatalari,
    kayitOlustur: kayitOlustur, klasorKaydet: klasorKaydet, klasorSil: klasorSil,
    istatistik: istatistik, sonEklenenler: sonEklenenler, sonDuzenlenenler: sonDuzenlenenler,
    odalar: odalar, dolaplar: dolaplar, raflar: raflar, raftakiler: raftakiler,
    adTemizle: adTemizle,
    topluPlan: topluPlan, topluKaydet: topluKaydet,
    adGoster: adGoster
  };
})();
