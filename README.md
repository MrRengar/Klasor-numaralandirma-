# Dijital Arşiv Kayıt ve Klasör Bulma Sistemi

Fiziksel arşiv klasörlerini kaydetmek, numara çakışmasını önlemek ve bir klasörün yerini
saniyeler içinde bulmak için çevrimdışı çalışan web uygulaması (HTML, CSS, JavaScript).

**Site adresi (GitHub Pages açıldıktan sonra):** https://mrrengar.github.io/Klasor-numaralandirma-/

## Kullanım
- **Bilgisayarda:** `index.html` dosyasını Edge veya Chrome ile açın. Kurulum gerekmez.
  Tek dosya isterseniz `arsiv-tek-dosya.html` de aynı uygulamadır.
- **Telefonda:** Site adresini açın.
  - Android (Chrome): ⋮ menü → *Uygulamayı yükle*
  - iPhone (Safari): Paylaş → *Ana Ekrana Ekle*

## Veriler
Kayıtlar yalnızca kullanıldığı cihazın tarayıcısında saklanır; bu siteye veya GitHub'a
gönderilmez. Cihazlar arasında taşımak için uygulamadaki **Yedekleme ve Aktarım** ekranından
JSON yedeği alıp diğer cihazda geri yükleyin.

> Yedek dosyalarını (JSON/CSV) bu depoya yüklemeyin; içlerinde bütün kayıtlar bulunur.

## Özellikler
- Oda-Dolap-Raf-Sıra numarasıyla klasör kaydı, numara çakışması kontrolü
- Kağıttan toplu kayıt (raf başına ilk–son sıra)
- Arşiv dışındaki klasörler (ör. şube müdürü odasında `isg-1`, `kam-20`)
- Klasör arama (Türkçe karakter ve büyük/küçük harf duyarsız, eski numaralarla da)
- Fiziksel arşiv: ön/arka yüzlü dolap çizimi, raf doluluğu
- "Nerede kaldım?": şubeye göre verilen son numaralar
- Tek tek veya toplu klasör taşıma (eski numara geçmişte saklanır)
- JSON yedekleme/geri yükleme, Excel uyumlu CSV içe/dışa aktarma

Ayrıntılı kullanım için `BENIOKU.txt` dosyasına bakın.

## Güncelleme
Dosyaları değiştirip yeniden yüklediğinizde `service-worker.js` içindeki `SURUM` değerini
artırın (ör. `dijital-arsiv-v9` → `dijital-arsiv-v10`); telefonlar yeni sürümü böyle alır.
