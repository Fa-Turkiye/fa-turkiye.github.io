# FA Türkiye editör paneli

Panelin yayın adresi `https://fa-turkiye.github.io/panel/`. Ekip üyeleri e-postalarına gelen tek kullanımlık bağlantıyla giriş yapar.

| Rol | Yetki |
| --- | --- |
| Yazar | Kendi taslaklarını oluşturur, düzenler ve incelemeye gönderir |
| Editör | Haberleri inceler. Tüm yayın sayfalarında metin, görsel, görünürlük ve yerleşimi düzenler, önizler ve yayımlar. |
| Yönetici | Editör yetkilerine ek olarak ekibe davet gönderir, yazar ve editör rollerini değiştirir, panel erişimini kaldırır |

Editör ve yönetici girişte **Sayfalar** ekranını açar. Rehberin ülke alt sayfaları ve 404 sayfası dahil tüm yayın sayfaları listelenir. Önizlemeden veya **Sayfadaki tüm öğeler** listesinden üst menü, logo, metin, görsel, düğme, çizim/animasyon, içerik kartı, form etiketi veya alt alanı seçebilirsin.

- Metni, bağlantıyı, görsel adresini ve açıklamasını değiştir. Çizimlerin renkleri ayrıca düzenlenebilir.
- **Yukarı taşı / Aşağı taşı** aynı alandaki sıralamayı değiştirir. **Başka bir alana taşı** ile hedef alan seçip başına veya sonuna yerleştir. Sürükleyip bırakma da kullanılabilir. Geçersiz iç içe yapılar ve döngüler engellenir.
- **Öğeyi sil** öğeyi ziyaretçilerin görünümünden kaldırır. **Silinen öğeler**, **Geri al** ve **Yeniden yap** ile geri getirilebilir. Kaynak dosyalar silinmez.
- **Boyut, renk ve boşluklar** yazı, zemin, genişlik, yükseklik, hizalama ve üst/alt boşlukları değiştirir. Boş bırakılan özellik kaynak tasarımını kullanır.
- **Bu sayfa** yalnız seçilen sayfayı düzenler. **Tüm sayfaların üst ve alt alanı** ortak menü, logo ve alt alan değişikliklerini tüm sitede uygular. Sayfaya özel ayarlar ortak ayarların önüne geçer.
- **Seçerek düzenle / Sayfayı kullan** ile seçim ve normal önizleme arasında geç. Telefon görünümü ve kaydırma düğmeleri dar ekranda da kullanılabilir.

**Taslak kaydet** düzeni ekiple saklar. **Düzeni yayımla** ziyaretçilerin gördüğü sürümü günceller. Yayın yetkileri mevcut Supabase oturumu ve editör/yönetici kurallarıyla doğrulanır. Çakışan kayıtlar sessizce ezilmez. **Bu düzeni aslına döndür** panel değişikliklerini temizler; bu işlem de geri alınabilir. Sekme kapanmadan önce kaydedilmemiş değişiklik uyarısı gösterilir. Geri alma geçmişi açık panel oturumunda tutulur.

Sonradan oluşturulan merkez kartları ve arama sonuçları yeniden indekslenir. Metin değişiklikleri dayandıkları kaynak metinle birlikte saklanır; kaynak güncellenmişse eski metin düzeltmesi yeni kaynağın üzerine yazılmaz.

## Düzen verisi ve kontroller

`page-layout.js` genel sayfa ve panel önizlemesinde aynı veri uygulamasını kullanır. Mevcut `version: 1`, `fields` ve `order` biçimi korunur; `hidden`, `styles` ve `placements` haritaları eklenmiştir. Eski kayıtlar okunabilir. Aynı taslak/yayın tabloları ve `fa_panel_publish_page` işlevi kullanılır; bu sürüm için veritabanı yetkisi veya şema değişikliği gerekmez.

Ortak düzen `fa-shared-layout.html` kayıt anahtarında saklanır. Ülke alt sayfaları, mevcut tablonun kök HTML adı kuralıyla uyumlu `fa-path-<UTF-8 hex>.html` anahtarını kullanır. Gerçek sayfa adresi değişmez. Ortak ayarlar ana içerik alanına uygulanmaz. Haricî kod/HTML enjekte edilmez; metin, izin verilen adresler ve sınırlı CSS özellikleri uygulanır.

`npm ci --ignore-scripts` ve `npm test`, silme/geri alma, taşıma, eski kayıt uyumu, kaynak güncellemesi, güvenli adresler, ortak kapsam ve dinamik içerik davranışını denetler. Test bağımlılıkları ziyaretçi sayfalarında yüklenmez. Yerel arayüz kontrolünde kullanılan kayıt taklitleri `.openai/` içinde tutulur ve yayımlanmaz.

Haber taslakları, kaynak kontrolü ve sayfa düzenleri Supabase'de tutulur. Kaynak kontrolünden geçen haber panelde **Yayına hazır** durumuna geçer. Haberin sitede yayımlanması için mevcut `editorial-news.json` yayın akışı kullanılır.

## Kurulum

1. FA Türkiye'nin Supabase projesini seç. Veritabanının mevcut tablolarını ve migration geçmişini kontrol et. Depodaki `supabase/migrations` geçişlerinden hedef projede eksik olanları uygula ve `fa-panel-invite` Edge Function'ını dağıt. İşlev, oturumu Supabase Auth ile ve yönetici yetkisini veritabanında doğrular. Depodaki işlev ayarı yeni Supabase imzalama anahtarlarıyla uyumludur. Supabase CLI v3 ile önce `supabase db push --remote=PROJE_REF --dry-run`, ardından `supabase db push --remote=PROJE_REF` ve `supabase functions deploy fa-panel-invite --remote=PROJE_REF --use-api` kullanılabilir.
2. Supabase Authentication ayarlarında e-posta sağlayıcısını ve e-posta doğrulamasını etkinleştir. Redirect URLs listesine tam panel adresini ekle. Ekip üyelerine e-posta göndermek için özel SMTP'yi yapılandır. Davet ve Magic Link şablonlarının `ConfirmationURL` bağlantısını kullandığını kontrol et.
3. İlk yöneticinin e-posta doğrulaması tamamlandıktan sonra, SQL Editor'da doğrulanmış e-posta adresiyle tek bir yönetici kaydı oluştur.

   ```sql
   insert into public.fa_panel_members (user_id, email, role)
   select id, lower(email), 'admin'
   from auth.users
   where lower(email) = lower('YONETICI_E_POSTASI')
     and email_confirmed_at is not null
     and not is_anonymous;
   ```

4. `panel/config.js` dosyasına proje URL'sini ve `sb_publishable_` ile başlayan tarayıcı anahtarını gir. Davet için gereken yönetim anahtarı Edge Function ortamından okunur.
5. Yayın ortamında yönetici girişi, ekip üyesi daveti, yazarın kendi taslağına erişimi ve editörün kaynak onayını doğrula.
