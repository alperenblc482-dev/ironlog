# IronLog v0.7

GitHub Pages mevcut adresinde yerel modda çalışır. Eski cihaz profilleri ilk açılışta okunur. Yeni kayıtlar ayrı bir depolama anahtarına yazılır. Profilleri taşımadan önce eski verinin bulunduğu **her cihazda** Ayarlar bölümünden iki profili birlikte JSON olarak yedekleyin.

## İki cihazla hesap pilotu

1. [Supabase panelinde](https://supabase.com/dashboard) hesabınıza giriş yapın. **New project** ile IronLog için boş bir proje oluşturun. Veritabanı parolasını kendi parola yöneticinizde saklayın.
2. Projenin **SQL Editor** ekranında yeni bir sorgu açın. Bu depodaki `supabase.sql` içeriğini bir defa çalıştırın. Betik özel profilleri, paylaşım izinlerini ve yalnızca tamamlanan Full Body setlerini içeren arkadaş görünümünü oluşturur.
3. **Authentication → URL Configuration** altında Site URL değerini canlı IronLog adresine ayarlayın. E-posta ile kayıt ve e-posta doğrulaması etkin olsun.
4. Projenin **Connect** ekranındaki Project URL ve publishable key değerlerini `cloud-config.js` içine girin. Tarayıcı yapılandırması yalnızca bu iki açık değeri kullanır. Ayar değişikliğini yayımlarken uygulama ve PWA önbellek sürümünü birlikte artırın.
5. Kendi cihazınızda hesap oluşturun, e-postanızı doğrulayın ve giriş yapın. Eski kayıtların bulunduğu cihaz ve tarayıcıda, kendi programınızı seçin ve **Bu cihazdaki seçili profili kendi hesabıma aktar** kutusunu işaretleyin. Özet doğruysa onaylayın. Önce eski kayıtları içeren cihazı kullanın. Aynı hesaba başka cihazdan giriş yapılınca bulut kopyası açılır.
6. Ece kendi hesabını ve programını aynı şekilde kurabilir. Antrenmanlarını görmek için kendi arkadaş kodunuzu Ece’ye verin. Ece kendi Ayarlar ekranına kodunuzu girip **Antrenmanlarımı paylaş** düğmesine dokunabilir. Kararı geri almak için aynı kodla **Paylaşımı durdur** düğmesini kullanabilir.
7. Deneme sırasında çevrimdışı bir antrenman tamamlayın. Bağlantıyı açtıktan sonra Ayarlar'da **Eşitlendi** durumunu, diğer cihazda gösterilen hareketleri ve paylaşım kapatıldığında erişimin kalktığını kontrol edin.

Hesaba özel kopyalar cihazda tutulur. Eşzamanlı farklı cihaz güncellemelerinde bulut sürümünü seçmeden önce yerel sürümü dışa aktarabilirsiniz. JSON yedeklerini cihaz dışında saklayın.

## Testler

`node --test ironlog.test.cjs` komutu ek paket gerektirmeden işlevsel testleri çalıştırır. GitHub Actions her push ve pull request üzerinde aynı testleri çalıştırır.

Kalori özeti, dinlenmeler dahil geçen dakika ve son kayıtlı vücut ağırlığıyla hesaplanan yaklaşık toplam enerjidir. Kilo yoksa tahmin gösterilmez. Model, çok hareketli direnç antrenmanı için 3,5 MET kullanır. [Compendium of Physical Activities](https://pacompendium.com/conditioning-exercise/)
