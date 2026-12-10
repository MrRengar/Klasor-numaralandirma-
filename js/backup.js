/*
 * backup.js
 * ---------------------------------------------------------------
 * Yedekleme ve aktarım modülü.
 *
 * - JSON yedeği: Daire, şube, kategori, klasör, silinen numaralar ve ayarlar dâhil
 *   bütün uygulama verisi.
 * - JSON geri yükleme: Dosya önce eksiksiz doğrulanır, hatalı dosya reddedilir.
 *   "Değiştir" veya "Birleştir" (çakışma kontrollü) seçenekleri vardır.
 * - CSV: Excel ile uyumlu (UTF-8 BOM, noktalı virgül ayırıcı) dışa aktarma,
 *   önizlemeli ve doğrulamalı içe aktarma.
 */
var Backup = (function () {
  'use strict';

  var UYGULAMA = 'dijital-arsiv';
  var norm = function (s) { return Search.normalize(s); };

  // ---------------------------------------------------------------
  // Yardımcılar
  // ---------------------------------------------------------------
  function ikiHane(n) { return (n < 10 ? '0' : '') + n; }

  function dosyaZamani() {
    var t = new Date();
    return t.getFullYear() + '-' + ikiHane(t.getMonth() + 1) + '-' + ikiHane(t.getDate()) + '_' +
      ikiHane(t.getHours()) + '-' + ikiHane(t.getMinutes());
  }

  /** Tarayıcıda dosya indirir (internet gerektirmez). */
  function indir(dosyaAdi, icerik, tur) {
    var blob = new Blob([icerik], { type: tur || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = dosyaAdi;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  /** Dosyayı okur; UTF-8 değilse Türkçe Windows kodlamasıyla (1254) çözer. */
  function dosyaMetniOku(dosya) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var buf = r.result;
        try {
          resolve(new TextDecoder('utf-8', { fatal: true }).decode(buf));
        } catch (e) {
          try {
            resolve(new TextDecoder('windows-1254').decode(buf));
          } catch (e2) {
            reject(new Error('Dosyanın karakter kodlaması okunamadı.'));
          }
        }
      };
      r.onerror = function () { reject(new Error('Dosya okunamadı.')); };
      r.readAsArrayBuffer(dosya);
    });
  }

  // ---------------------------------------------------------------
  // JSON yedeği
  // ---------------------------------------------------------------
  function jsonMetni() {
    return JSON.stringify({
      uygulama: UYGULAMA,
      surum: Storage.SURUM,
      disaAktarmaTarihi: Storage.simdi(),
      veri: Storage.veri()
    }, null, 2);
  }

  /** Bütün verileri JSON olarak indirir. */
  function jsonDisaAktar(onek) {
    var metin = jsonMetni();
    indir((onek || 'arsiv-yedek') + '_' + dosyaZamani() + '.json', metin, 'application/json');
    try {
      Storage.guncelle(function (v) { v.ayarlar.sonYedekTarihi = Storage.simdi(); });
    } catch (e) { /* yedek indirildi; tarih kaydedilemese de sorun değil */ }
    return metin;
  }

  function tamSayiMi(x) {
    return typeof x === 'number' && isFinite(x) && Math.floor(x) === x && x >= 0 && x <= 999999;
  }

  /**
   * JSON yedeğini eksiksiz doğrular. Hata varsa dosya bütünüyle reddedilir.
   * Döner: { veri, ozet, tarih }
   */
  function jsonDogrula(metin) {
    var obj;
    try {
      obj = JSON.parse(String(metin).replace(/^﻿/, ''));
    } catch (e) {
      throw new Error('Dosya geçerli bir JSON dosyası değil veya bozuk.');
    }
    if (!obj || typeof obj !== 'object') throw new Error('Dosya geçerli bir yedek değil.');
    if (obj.uygulama !== undefined && obj.uygulama !== UYGULAMA) {
      throw new Error('Bu dosya Dijital Arşiv uygulamasına ait bir yedek değil.');
    }
    var d = (obj.veri && typeof obj.veri === 'object') ? obj.veri : obj;
    var gerekli = ['daireler', 'subeler', 'kategoriler', 'klasorler'];
    if (!gerekli.every(function (k) { return Array.isArray(d[k]); })) {
      throw new Error('Bu dosya Dijital Arşiv uygulamasına ait bir yedek değil (gerekli bölümler eksik).');
    }

    var hatalar = [];
    function hata(m) { hatalar.push(m); }
    var tumIdler = {};
    function idKontrol(x, etiket) {
      if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) { hata(etiket + ': kimlik (id) eksik.'); return false; }
      if (tumIdler[x.id]) { hata(etiket + ': "' + x.id + '" kimliği birden fazla kayıtta kullanılmış.'); return false; }
      tumIdler[x.id] = true;
      return true;
    }
    function adKontrol(x, etiket) {
      if (typeof x.ad !== 'string' || !x.ad.trim()) hata(etiket + ': ad eksik.');
    }

    var dM = {}, sM = {}, cM = {};
    d.daireler.forEach(function (x, i) {
      var et = 'Daire başkanlığı #' + (i + 1);
      if (idKontrol(x, et)) { adKontrol(x, et); dM[x.id] = x; }
    });
    d.subeler.forEach(function (x, i) {
      var et = 'Şube müdürlüğü #' + (i + 1);
      if (!idKontrol(x, et)) return;
      adKontrol(x, et);
      if (!dM[x.daireId]) hata(et + ' ("' + x.ad + '"): bağlı olduğu daire başkanlığı bulunamadı.');
      sM[x.id] = x;
    });
    d.kategoriler.forEach(function (x, i) {
      var et = 'Kategori #' + (i + 1);
      if (!idKontrol(x, et)) return;
      adKontrol(x, et);
      if (!sM[x.subeId]) hata(et + ' ("' + x.ad + '"): bağlı olduğu şube müdürlüğü bulunamadı.');
      cM[x.id] = x;
    });

    var numaralar = {};
    d.klasorler.forEach(function (k, i) {
      var et = 'Klasör #' + (i + 1);
      if (!idKontrol(k, et)) return;
      if (k.tamNumara) et += ' (' + k.tamNumara + ')';
      if (!dM[k.daireId]) hata(et + ': daire başkanlığı bulunamadı.');
      if (!sM[k.subeId] || (sM[k.subeId] && sM[k.subeId].daireId !== k.daireId)) hata(et + ': şube müdürlüğü bağlantısı hatalı.');
      if (!cM[k.kategoriId] || (cM[k.kategoriId] && cM[k.kategoriId].subeId !== k.subeId)) hata(et + ': kategori bağlantısı hatalı.');
      var birim = k.konumTuru === 'birim';
      var beklenen = null;
      if (birim) {
        if (!tamSayiMi(k.klasorNo) || typeof k.onEk !== 'string' || !Records.ONEK_DESENI.test(k.onEk) || typeof k.konumAdi !== 'string' || !k.konumAdi.trim()) {
          hata(et + ': arşiv dışı klasörün konum adı, ön eki veya sıra numarası geçersiz.');
        } else beklenen = Records.birimNumara(k.onEk, k.klasorNo);
      } else if (!['odaNo', 'dolapNo', 'rafNo', 'klasorNo'].every(function (a) { return tamSayiMi(k[a]); })) {
        hata(et + ': oda, dolap, raf veya klasör numarası geçersiz.');
      } else beklenen = Records.tamNumara(k.odaNo, k.dolapNo, k.rafNo, k.klasorNo);
      if (beklenen !== null) {
        var na = Records.numaraAnahtari(k.tamNumara || '');
        if (k.tamNumara !== beklenen) hata(et + ': tam numara, klasörün konum/sıra bilgileriyle uyuşmuyor.');
        else if (numaralar[na]) hata(et + ': ' + k.tamNumara + ' numarası dosyada birden fazla kez geçiyor.');
        else numaralar[na] = true;
      }
      if (k.klasorAdi !== undefined && k.klasorAdi !== null && typeof k.klasorAdi !== 'string') hata(et + ': klasör adı hatalı.');
      if (!Records.tarihGecerli(k.baslangicTarihi || '') || !Records.tarihGecerli(k.bitisTarihi || '')) hata(et + ': tarih biçimi hatalı.');
    });

    if (hatalar.length) {
      var e = new Error('Yedek dosyası hatalı olduğu için reddedildi. Mevcut verilerinizde hiçbir değişiklik yapılmadı.');
      e.hatalar = hatalar;
      throw e;
    }

    // Derin kopya ve eksik alanların tamamlanması
    var temiz = Storage.tamamla(JSON.parse(JSON.stringify(d)));
    temiz.kategoriler.forEach(function (c) { c.daireId = sM[c.subeId].daireId; });
    temiz.klasorler.forEach(function (k) {
      if (k.konumTuru === 'birim') { k.odaNo = null; k.dolapNo = null; k.rafNo = null; }
      ['klasorAdi', 'aciklama', 'notlar', 'baslangicTarihi', 'bitisTarihi'].forEach(function (a) { if (typeof k[a] !== 'string') k[a] = ''; });
      if (!k.kayitTarihi) k.kayitTarihi = Storage.simdi();
      if (!k.guncellemeTarihi) k.guncellemeTarihi = k.kayitTarihi;
    });

    return {
      veri: temiz,
      tarih: obj.disaAktarmaTarihi || null,
      ozet: {
        daire: temiz.daireler.length, sube: temiz.subeler.length,
        kategori: temiz.kategoriler.length, klasor: temiz.klasorler.length
      }
    };
  }

  /** Geri yükleme öncesinde mevcut verileri hem dosya olarak indirir hem tarayıcıda saklar. */
  function geriYuklemeOncesiYedekle() {
    if (!Storage.veri().klasorler.length && !Storage.veri().daireler.length) return;
    var metin = jsonDisaAktar('geri-yukleme-oncesi-yedek');
    Storage.oncekiKopyaKaydet(metin);
  }

  /** Mevcut verileri tamamen yedekteki verilerle değiştirir. */
  function jsonDegistir(dogrulanmis) {
    geriYuklemeOncesiYedekle();
    var yeni = dogrulanmis.veri;
    // Bu bilgisayardaki tercihler korunur
    yeni.ayarlar.hizliKayit = Storage.veri().ayarlar.hizliKayit;
    yeni.ayarlar.konumKoru = Storage.veri().ayarlar.konumKoru;
    if (!dogrulanmis.veri.ayarlar || !dogrulanmis.veri.ayarlar.dolapVarsayilan) yeni.ayarlar.dolapVarsayilan = Storage.veri().ayarlar.dolapVarsayilan;
    Storage.tumunuDegistir(yeni);
  }

  /**
   * Birleştirme planı: Yedekteki kayıtların hangilerinin ekleneceğini,
   * hangilerinin çakışma nedeniyle atlanacağını hesaplar. Veriyi değiştirmez.
   */
  function birlestirmePlani(dogrulanmis) {
    var g = dogrulanmis.veri;
    var v = Storage.veri();
    var plan = { yeniDaire: [], yeniSube: [], yeniKategori: [], eklenecek: [], atlanan: [], ayniKayit: 0, dolapAyarlari: g.dolapAyarlari || {} };

    function idIle(liste, id) { for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i]; return null; }

    var hedefDaireler = v.daireler.slice();
    var hedefSubeler = v.subeler.slice();
    var hedefKategoriler = v.kategoriler.slice();

    var dEsle = {};
    g.daireler.forEach(function (d) {
      var h = idIle(hedefDaireler, d.id) || hedefDaireler.filter(function (x) { return norm(x.ad) === norm(d.ad); })[0];
      if (!h) {
        h = { id: d.id, ad: d.ad, olusturmaTarihi: d.olusturmaTarihi || Storage.simdi(), guncellemeTarihi: Storage.simdi() };
        hedefDaireler.push(h);
        plan.yeniDaire.push(h);
      }
      dEsle[d.id] = h.id;
    });

    var sEsle = {};
    g.subeler.forEach(function (s) {
      var hedefDaire = dEsle[s.daireId];
      var h = idIle(hedefSubeler, s.id);
      if (h && h.daireId !== hedefDaire) h = null;
      if (!h) h = hedefSubeler.filter(function (x) { return x.daireId === hedefDaire && norm(x.ad) === norm(s.ad); })[0];
      if (!h) {
        h = { id: idIle(hedefSubeler, s.id) ? Storage.uid('s') : s.id, daireId: hedefDaire, ad: s.ad,
          olusturmaTarihi: s.olusturmaTarihi || Storage.simdi(), guncellemeTarihi: Storage.simdi() };
        hedefSubeler.push(h);
        plan.yeniSube.push(h);
      }
      sEsle[s.id] = h.id;
    });

    var cEsle = {};
    g.kategoriler.forEach(function (c) {
      var hedefSube = sEsle[c.subeId];
      var h = idIle(hedefKategoriler, c.id);
      if (h && h.subeId !== hedefSube) h = null;
      if (!h) h = hedefKategoriler.filter(function (x) { return x.subeId === hedefSube && norm(x.ad) === norm(c.ad); })[0];
      if (!h) {
        var sb = idIle(hedefSubeler, hedefSube);
        h = { id: idIle(hedefKategoriler, c.id) ? Storage.uid('c') : c.id, subeId: hedefSube, daireId: sb.daireId, ad: c.ad,
          olusturmaTarihi: c.olusturmaTarihi || Storage.simdi(), guncellemeTarihi: Storage.simdi() };
        hedefKategoriler.push(h);
        plan.yeniKategori.push(h);
      }
      cEsle[c.id] = h.id;
    });

    var fiziksel = {}, org = {}, idler = {};
    v.klasorler.forEach(function (k) {
      fiziksel[Records.numaraAnahtari(k.tamNumara)] = k;
      org[Records.siraAnahtari(k)] = k;
      idler[k.id] = k;
    });

    g.klasorler.forEach(function (k) {
      var y = JSON.parse(JSON.stringify(k));
      y.daireId = dEsle[k.daireId];
      y.subeId = sEsle[k.subeId];
      y.kategoriId = cEsle[k.kategoriId];
      var mevcut = idler[k.id];
      if (mevcut && mevcut.tamNumara === k.tamNumara) { plan.ayniKayit++; return; }
      var na = Records.numaraAnahtari(y.tamNumara);
      if (fiziksel[na]) {
        plan.atlanan.push({ tamNumara: y.tamNumara, klasorAdi: y.klasorAdi, neden: 'Bu numara mevcut verilerde zaten kayıtlı ("' + Records.adGoster(fiziksel[na]) + '").' });
        return;
      }
      var ok = Records.siraAnahtari(y);
      if (org[ok]) {
        plan.atlanan.push({ tamNumara: y.tamNumara, klasorAdi: y.klasorAdi, neden: 'Aynı kategori altında ' + y.klasorNo + ' sıra numarası zaten kullanılıyor (' + org[ok].tamNumara + ').' });
        return;
      }
      if (mevcut) y.id = Storage.uid('k');
      fiziksel[na] = y;
      org[ok] = y;
      idler[y.id] = y;
      plan.eklenecek.push(y);
    });
    return plan;
  }

  function birlestir(plan) {
    geriYuklemeOncesiYedekle();
    return Storage.guncelle(function (v) {
      plan.yeniDaire.forEach(function (x) { v.daireler.push(x); });
      plan.yeniSube.forEach(function (x) { v.subeler.push(x); });
      plan.yeniKategori.forEach(function (x) { v.kategoriler.push(x); });
      plan.eklenecek.forEach(function (x) { v.klasorler.push(x); });
      Object.keys(plan.dolapAyarlari || {}).forEach(function (k) {
        if (!v.dolapAyarlari[k]) v.dolapAyarlari[k] = plan.dolapAyarlari[k];
      });
      return plan.eklenecek.length;
    });
  }

  /** "Geri yükleme öncesi" kopyasına geri döner. */
  function oncekiKopyayaDon() {
    var k = Storage.oncekiKopyaAl();
    if (!k) throw new Error('Geri dönülecek kopya bulunamadı.');
    var d = jsonDogrula(k.metin);
    Storage.tumunuDegistir(d.veri);
    Storage.oncekiKopyaSil();
  }

  // ---------------------------------------------------------------
  // CSV
  // ---------------------------------------------------------------
  var SUTUNLAR = [
    { a: 'daire', baslik: 'Daire Başkanlığı', esler: ['daire baskanligi', 'daire baskanliklari', 'daire'], zorunlu: true },
    { a: 'sube', baslik: 'Şube Müdürlüğü', esler: ['sube mudurlugu', 'sube mudurlukleri', 'sube'], zorunlu: true },
    { a: 'kategori', baslik: 'Kategori', esler: ['kategori'], zorunlu: true },
    { a: 'oda', baslik: 'Oda', esler: ['oda', 'oda no', 'oda numarasi'] },
    { a: 'dolap', baslik: 'Dolap', esler: ['dolap', 'dolap no', 'dolap numarasi'] },
    { a: 'raf', baslik: 'Raf', esler: ['raf', 'raf no', 'raf numarasi'] },
    { a: 'klasor', baslik: 'Klasör Sıra No', esler: ['klasor sira no', 'klasor sira numarasi', 'klasor no', 'sira no', 'klasor sira'], zorunlu: true },
    { a: 'ad', baslik: 'Klasör Adı', esler: ['klasor adi', 'klasor ismi', 'ad'] },
    { a: 'aciklama', baslik: 'Açıklama', esler: ['aciklama'] },
    { a: 'bas', baslik: 'Başlangıç Tarihi', esler: ['baslangic tarihi', 'dosya baslangic tarihi', 'baslangic'] },
    { a: 'bit', baslik: 'Bitiş Tarihi', esler: ['bitis tarihi', 'dosya bitis tarihi', 'bitis'] },
    { a: 'notlar', baslik: 'Ek Notlar', esler: ['ek notlar', 'notlar', 'not'] },
    { a: 'konum', baslik: 'Arşiv Dışı Konum', esler: ['arsiv disi konum', 'konum adi', 'konum', 'bulundugu yer'] },
    { a: 'onek', baslik: 'Ön Ek', esler: ['on ek', 'onek', 'numara on eki'] }
  ];

  function baslikNorm(s) {
    return norm(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /** CSV metnini satır/hücre dizisine ayırır. Ayırıcıyı (; , sekme) kendisi bulur. */
  function csvAyristir(metin) {
    metin = String(metin).replace(/^﻿/, '');
    var ilk = metin.split(/\r?\n/)[0] || '';
    var aday = [';', ',', '\t'];
    var ayirici = ';', enCok = -1;
    aday.forEach(function (a) {
      var sayi = 0, tirnak = false;
      for (var i = 0; i < ilk.length; i++) {
        if (ilk[i] === '"') tirnak = !tirnak;
        else if (!tirnak && ilk[i] === a) sayi++;
      }
      if (sayi > enCok) { enCok = sayi; ayirici = a; }
    });

    var satirlar = [], satir = [], hucre = '', tirnakta = false;
    for (var i = 0; i < metin.length; i++) {
      var c = metin[i];
      if (tirnakta) {
        if (c === '"') {
          if (metin[i + 1] === '"') { hucre += '"'; i++; } else { tirnakta = false; }
        } else {
          hucre += c;
        }
      } else if (c === '"') {
        tirnakta = true;
      } else if (c === ayirici) {
        satir.push(hucre); hucre = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && metin[i + 1] === '\n') i++;
        satir.push(hucre); satirlar.push(satir); satir = []; hucre = '';
      } else {
        hucre += c;
      }
    }
    if (hucre !== '' || satir.length) { satir.push(hucre); satirlar.push(satir); }
    return { satirlar: satirlar, ayirici: ayirici };
  }

  /** 15.03.2020, 15/03/2020, 2020-03-15 → 2020-03-15. Geçersizse null. Boşsa ''. */
  function tarihCevir(s) {
    s = String(s || '').trim();
    if (!s) return '';
    var m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) {
      s = m[1] + '-' + ikiHane(+m[2]) + '-' + ikiHane(+m[3]);
    } else if ((m = s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/))) {
      s = m[3] + '-' + ikiHane(+m[2]) + '-' + ikiHane(+m[1]);
    } else {
      return null;
    }
    return Records.tarihGecerli(s) ? s : null;
  }

  function tarihTR(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : iso;
  }

  /**
   * CSV satırlarını doğrular ve önizleme için analiz eder. Veriyi değiştirmez.
   */
  function csvAnaliz(metin) {
    var ayr = csvAyristir(metin);
    var satirlar = ayr.satirlar;
    while (satirlar.length && satirlar[satirlar.length - 1].every(function (h) { return !String(h).trim(); })) satirlar.pop();
    if (satirlar.length < 2) throw new Error('CSV dosyasında başlık satırı ve en az bir kayıt satırı bulunmalıdır.');

    var baslik = satirlar[0].map(baslikNorm);
    var konum = {};
    SUTUNLAR.forEach(function (s) {
      for (var i = 0; i < baslik.length; i++) {
        if (s.esler.indexOf(baslik[i]) !== -1) { konum[s.a] = i; break; }
      }
    });
    var eksik = SUTUNLAR.filter(function (s) { return s.zorunlu && konum[s.a] === undefined; }).map(function (s) { return s.baslik; });
    var arsivSutunu = ['oda', 'dolap', 'raf'].every(function (a) { return konum[a] !== undefined; });
    var birimSutunu = konum.konum !== undefined && konum.onek !== undefined;
    if (!arsivSutunu && !birimSutunu) eksik.push('Oda, Dolap, Raf (veya arşiv dışı klasörler için Arşiv Dışı Konum ve Ön Ek)');
    if (eksik.length) {
      throw new Error('CSV dosyasında şu sütunlar bulunamadı: ' + eksik.join(', ') + '. Şablon dosyasını indirip kullanabilirsiniz.');
    }

    var v = Storage.veri();
    var dAd = {}, sAd = {}, cAd = {};
    v.daireler.forEach(function (d) { dAd[d.id] = norm(d.ad); });
    v.subeler.forEach(function (s) { sAd[s.id] = norm(s.ad); });
    v.kategoriler.forEach(function (c) { cAd[c.id] = norm(c.ad); });

    var mevcutDaire = {}, mevcutSube = {}, mevcutKategori = {};
    v.daireler.forEach(function (d) { mevcutDaire[dAd[d.id]] = true; });
    v.subeler.forEach(function (s) { mevcutSube[dAd[s.daireId] + '|' + sAd[s.id]] = true; });
    v.kategoriler.forEach(function (c) {
      var s = Records.sube(c.subeId);
      if (s) mevcutKategori[dAd[s.daireId] + '|' + sAd[s.id] + '|' + cAd[c.id]] = true;
    });

    var fiziksel = {}, org = {};
    function turAnahtari(birim, onEk) { return birim ? 'b:' + norm(onEk) : 'a'; }
    v.klasorler.forEach(function (k) {
      fiziksel[Records.numaraAnahtari(k.tamNumara)] = 'mevcut kayıt: "' + Records.adGoster(k) + '"';
      org[dAd[k.daireId] + '|' + sAd[k.subeId] + '|' + cAd[k.kategoriId] + '|' + turAnahtari(!Records.arsivMi(k), k.onEk) + '|' + k.klasorNo] = 'mevcut kayıt: ' + k.tamNumara;
    });
    var silinen = {};
    v.silinenNumaralar.forEach(function (s) { silinen[Records.numaraAnahtari(s.tamNumara)] = true; });

    var yeniDaire = {}, yeniSube = {}, yeniKategori = {};
    var sonuc = [];

    for (var r = 1; r < satirlar.length; r++) {
      var h = satirlar[r];
      if (h.every(function (x) { return !String(x).trim(); })) continue;
      var al = function (a) { return konum[a] === undefined ? '' : String(h[konum[a]] === undefined ? '' : h[konum[a]]).trim(); };
      var s = {
        satirNo: r + 1,
        daire: Records.adTemizle(al('daire')), sube: Records.adTemizle(al('sube')), kategori: Records.adTemizle(al('kategori')),
        oda: al('oda'), dolap: al('dolap'), raf: al('raf'), klasor: al('klasor'),
        ad: Records.adTemizle(al('ad')), aciklama: al('aciklama'), bas: al('bas'), bit: al('bit'), notlar: al('notlar'),
        konum: Records.adTemizle(al('konum')), onek: al('onek'),
        hatalar: [], uyarilar: []
      };
      // Oda boş, arşiv dışı konum veya ön ek dolu ise arşiv dışı klasör
      s.birim = !s.oda && !s.dolap && !s.raf && !!(s.konum || s.onek);
      if (!s.daire) s.hatalar.push('Daire başkanlığı boş.');
      if (!s.sube) s.hatalar.push('Şube müdürlüğü boş.');
      if (!s.kategori) s.hatalar.push('Kategori boş.');
      if (s.birim) {
        if (!s.konum) s.hatalar.push('Arşiv dışı konum boş.');
        else if (s.konum.length > 150) s.hatalar.push('Konum adı 150 karakterden uzun.');
        if (!s.onek) s.hatalar.push('Ön ek boş.');
        else if (!Records.ONEK_DESENI.test(s.onek)) s.hatalar.push('Ön ek geçersiz ("' + s.onek + '"); harfle başlamalı, boşluk/tire içermemeli.');
      }
      (s.birim ? [['klasor', 'Klasör sıra no']] : [['oda', 'Oda'], ['dolap', 'Dolap'], ['raf', 'Raf'], ['klasor', 'Klasör sıra no']]).forEach(function (p) {
        if (!s[p[0]]) s.hatalar.push(p[1] + ' boş.');
        else if (Records.sayiAl(s[p[0]]) === null) s.hatalar.push(p[1] + ' sayı olmalı ("' + s[p[0]] + '").');
      });
      if ([s.daire, s.sube, s.kategori].some(function (x) { return x.length > 150; })) s.hatalar.push('Organizasyon adı 150 karakterden uzun.');
      if (s.ad.length > 300) s.hatalar.push('Klasör adı 300 karakterden uzun.');
      var bas = tarihCevir(s.bas), bit = tarihCevir(s.bit);
      if (bas === null) s.hatalar.push('Başlangıç tarihi okunamadı ("' + s.bas + '").');
      if (bit === null) s.hatalar.push('Bitiş tarihi okunamadı ("' + s.bit + '").');
      if (bas && bit && bit < bas) s.hatalar.push('Bitiş tarihi başlangıçtan önce.');

      if (!s.hatalar.length) {
        var no = { o: Records.sayiAl(s.oda), d: Records.sayiAl(s.dolap), r: Records.sayiAl(s.raf), k: Records.sayiAl(s.klasor) };
        s.tamNumara = s.birim ? Records.birimNumara(s.onek, no.k) : Records.tamNumara(no.o, no.d, no.r, no.k);
        var nd = norm(s.daire), ns = nd + '|' + norm(s.sube), nc = ns + '|' + norm(s.kategori);
        var ok = nc + '|' + turAnahtari(s.birim, s.onek) + '|' + no.k;
        var na = Records.numaraAnahtari(s.tamNumara);
        if (fiziksel[na]) s.hatalar.push(s.tamNumara + ' numarası zaten kullanılıyor (' + fiziksel[na] + ').');
        if (org[ok]) s.hatalar.push('Bu kategori altında ' + no.k + ' sıra numarası zaten kullanılıyor (' + org[ok] + ').');
        if (!s.hatalar.length) {
          fiziksel[na] = 'dosyada satır ' + s.satirNo;
          org[ok] = 'dosyada satır ' + s.satirNo;
          if (silinen[na]) s.uyarilar.push('Bu numara daha önce silinmiş bir klasöre aitti.');
          if (!mevcutDaire[nd] && !yeniDaire[nd]) yeniDaire[nd] = s.daire;
          if (!mevcutSube[ns] && !yeniSube[ns]) yeniSube[ns] = s.sube;
          if (!mevcutKategori[nc] && !yeniKategori[nc]) yeniKategori[nc] = s.kategori;
          s.temiz = {
            konumTuru: s.birim ? 'birim' : 'arsiv', konumAdi: s.birim ? s.konum : '', onEk: s.birim ? s.onek : '',
            odaNo: s.birim ? null : no.o, dolapNo: s.birim ? null : no.d, rafNo: s.birim ? null : no.r, klasorNo: no.k, tamNumara: s.tamNumara,
            klasorAdi: s.ad, aciklama: s.aciklama, baslangicTarihi: bas, bitisTarihi: bit, notlar: s.notlar
          };
        }
      }
      sonuc.push(s);
    }

    var gecerli = sonuc.filter(function (s) { return !s.hatalar.length; });
    return {
      satirlar: sonuc,
      gecerli: gecerli.length,
      hatali: sonuc.length - gecerli.length,
      yeniDaire: Object.keys(yeniDaire).map(function (k) { return yeniDaire[k]; }),
      yeniSube: Object.keys(yeniSube).map(function (k) { return yeniSube[k]; }),
      yeniKategori: Object.keys(yeniKategori).map(function (k) { return yeniKategori[k]; })
    };
  }

  /** Analizde geçerli bulunan satırları aktarır. Hatalı satırlar aktarılmaz. */
  function csvIceAktar(analiz) {
    return Storage.guncelle(function (v) {
      var eklenen = 0, atlanan = [];
      var zaman = Storage.simdi();
      function bulVeyaOlustur(liste, kosul, olustur) {
        for (var i = 0; i < liste.length; i++) if (kosul(liste[i])) return liste[i];
        var y = olustur();
        liste.push(y);
        return y;
      }
      analiz.satirlar.forEach(function (s) {
        if (s.hatalar.length || !s.temiz) return;
        var d = bulVeyaOlustur(v.daireler, function (x) { return norm(x.ad) === norm(s.daire); }, function () {
          return { id: Storage.uid('d'), ad: s.daire, olusturmaTarihi: zaman, guncellemeTarihi: zaman };
        });
        var sb = bulVeyaOlustur(v.subeler, function (x) { return x.daireId === d.id && norm(x.ad) === norm(s.sube); }, function () {
          return { id: Storage.uid('s'), daireId: d.id, ad: s.sube, olusturmaTarihi: zaman, guncellemeTarihi: zaman };
        });
        var c = bulVeyaOlustur(v.kategoriler, function (x) { return x.subeId === sb.id && norm(x.ad) === norm(s.kategori); }, function () {
          return { id: Storage.uid('c'), subeId: sb.id, daireId: d.id, ad: s.kategori, olusturmaTarihi: zaman, guncellemeTarihi: zaman };
        });
        var t = {};
        Object.keys(s.temiz).forEach(function (a) { t[a] = s.temiz[a]; });
        t.daireId = d.id; t.subeId = sb.id; t.kategoriId = c.id;
        // Önizlemeden sonra veri değişmiş olabilir: son bir kez kontrol et
        var cak = Records.cakismalar(t, null);
        if (cak.fiziksel || cak.organizasyon) {
          atlanan.push({ satirNo: s.satirNo, tamNumara: t.tamNumara });
          return;
        }
        v.klasorler.push(Records.kayitOlustur(t, zaman));
        eklenen++;
      });
      return { eklenen: eklenen, atlanan: atlanan };
    });
  }

  function csvHucre(x, ayirici) {
    var s = String(x === null || x === undefined ? '' : x);
    if (s.indexOf('"') !== -1 || s.indexOf(ayirici) !== -1 || /[\r\n]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function csvOlustur(satirlar) {
    return '﻿' + satirlar.map(function (s) {
      return s.map(function (h) { return csvHucre(h, ';'); }).join(';');
    }).join('\r\n');
  }

  /** Bütün klasörleri Excel uyumlu CSV olarak indirir. */
  function csvDisaAktar() {
    var liste = Search.sirala(Search.tumu(), 'daire', 1);
    var basliklar = SUTUNLAR.map(function (s) { return s.baslik; }).concat(['Tam Numara', 'Kayıt Tarihi', 'Güncelleme Tarihi']);
    var satirlar = [basliklar];
    liste.forEach(function (x) {
      var k = x.k;
      satirlar.push([
        x.daireAd, x.subeAd, x.kategoriAd, k.odaNo, k.dolapNo, k.rafNo, k.klasorNo, k.klasorAdi, k.aciklama,
        tarihTR(k.baslangicTarihi), tarihTR(k.bitisTarihi), k.notlar, k.konumAdi || '', k.onEk || '', k.tamNumara,
        tarihTR((k.kayitTarihi || '').slice(0, 10)), tarihTR((k.guncellemeTarihi || '').slice(0, 10))
      ]);
    });
    indir('arsiv-klasorler_' + dosyaZamani() + '.csv', csvOlustur(satirlar), 'text/csv;charset=utf-8');
    return liste.length;
  }

  /** Boş CSV şablonunu indirir. */
  function csvSablonIndir() {
    var satirlar = [
      SUTUNLAR.map(function (s) { return s.baslik; }),
      ['Emlak İşleri Dairesi Başkanlığı', 'Kamulaştırma Şube Müdürlüğü', 'Kamulaştırma', '1', '1', '1', '1', 'Örnek klasör adı', 'Örnek açıklama', '01.01.2020', '31.12.2020', '', '', ''],
      ['Emlak İşleri Dairesi Başkanlığı', 'Kamulaştırma Şube Müdürlüğü', 'İSG', '', '', '', '1', 'Arşiv dışı örnek (oda/dolap/raf boş)', '', '', '', '', 'Şube Müdürü Odası', 'isg']
    ];
    indir('arsiv-csv-sablonu.csv', csvOlustur(satirlar), 'text/csv;charset=utf-8');
  }

  return {
    indir: indir,
    dosyaMetniOku: dosyaMetniOku,
    jsonDisaAktar: jsonDisaAktar,
    jsonDogrula: jsonDogrula,
    jsonDegistir: jsonDegistir,
    birlestirmePlani: birlestirmePlani,
    birlestir: birlestir,
    oncekiKopyayaDon: oncekiKopyayaDon,
    csvAyristir: csvAyristir,
    csvAnaliz: csvAnaliz,
    csvIceAktar: csvIceAktar,
    csvDisaAktar: csvDisaAktar,
    csvSablonIndir: csvSablonIndir,
    tarihCevir: tarihCevir
  };
})();
