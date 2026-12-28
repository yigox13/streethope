# Hope Street

Los Angeles'ta geçen, hikâyeli, açık dünya bir zombi oyunu. Tarayıcıda çalışır, three.js ile yazıldı.

*An open-world, story-driven zombie shooter set in Los Angeles, running in the browser with three.js. Game text and voices are in Turkish. English contributions are welcome.*

![Hope Street](ekran-goruntuleri/nisan-ve-ozellestirme.jpg)

## Çalıştırma

Node 22 ya da yenisi gerekir.

    git clone https://github.com/yigox13/streethope.git
    cd streethope
    npm install
    npm run dev

Sonra http://localhost:5188 adresini güncel bir tarayıcıyla aç (Safari 27 ve Brave'de denendi).

## Modlar

- **Hikâye**: sinematik giriş, on bölüm, iki final. Hope Caddesi'nden Los Angeles Nehri'ndeki kampa, oradan şehir merkezindeki kuleye ve iskeleye uzanır. Bütün konuşmalar Türkçe seslendirilir.
- **Serbest dolaşım**: 1090 x 870 metrelik şehir, Los Angeles Nehri kanalı ve hayatta kalanların kampı, 24 erzak sandığı, binilebilen arabalar, içine girilip aranabilen binden fazla oda.
- **Hayatta kalma**: dalga dalga zombi.

Zombiler sürü hâlinde koşar, yanlardan kuşatır, alçak engellerin üstünden aşar. Saldırı müziği tehdit büyüdükçe yükselir. Şehirdeki arabalara bütün modlarda binilebilir.

## Tuşlar

| Tuş | İş |
| --- | --- |
| W A S D | Yürü ya da sür |
| Shift, Boşluk | Koş, zıpla (arabada el freni) |
| Sol tuş, sağ tuş | Ateş, nişan |
| R, F | Şarjör değiştir, it |
| 1, 2 | Tabanca, tüfek |
| H | İlk yardım çantası |
| T | Silah özelleştirme |
| E | Kullan, arabaya bin ya da in |
| M | Harita |
| Esc | Duraklat |

Silah özelleştirme hikâyede 3. bölümde açılır, serbest dolaşımda ve hayatta kalmada baştan açıktır. Zombi 1, kafadan vuruş 2, erzak sandığı 8, dalga 6 parça kazandırır.

## Geliştirme

| Yer | İçerik |
| --- | --- |
| `src/world.js`, `src/city.js` | Hikâye mahallesi ve çevredeki şehir |
| `src/nehir.js`, `src/tekne.js` | Los Angeles Nehri, köprü, demiryolu, kamp; balıkçı teknesi |
| `src/icmekan.js`, `src/kapi.js` | Oda türleri ve eşyalar; hazır bina modellerine kapı açma |
| `src/ic.js` | Odalarda bekleyen zombiler ve arama |
| `src/story.js` | Bölümler, ara sahneler, replikler |
| `src/roam.js` | Serbest dolaşım ve harita |
| `src/car.js` | Arabaya binme, sürüş fiziği, takip kamerası |
| `src/weapon.js`, `src/ozel.js` | Silahlar, kollar, özelleştirme |
| `src/zombie.js`, `src/npc.js` | Zombiler ve insanlar |
| `src/audio.js` | Ses motoru. `GUNS` her silahın ses ayarıdır |
| `src/post.js` | Görüntü zinciri: ortam gölgesi, parlama, zamansal biriktirme ile büyütme |

- Mahallenin geometrisi değişirse `public/assets/pvs.json` yeniden üretilmeli (`tools/pvs.js`).
- `public/assets/mobilya.glb` dosyasını `tools/optimize-mobilya.mjs` üretir.
- `tools/bot.js` hikâyeyi baştan sona oynayan deneme botudur.
- Bir repliği değiştirince sesini `tools/ses/uret.py` ile yeniden üret. Sesi olmayan replik altyazıyla geçer.
- Saldırı müziği `node tools/ses/savas.mjs cikis.wav`, silah sesleri `tools/ses/silah.py` ile üretilir.
- Netlik ve hız dengesi `src/main.js` içinde: sahne en çok 0,96 MP, çıktı oranı `OUT`. Işık sayısını oyun sırasında değiştirmek takılma yapar.
- macOS uygulaması: `npx vite build`, sonra `ELECTRON_DIST=<Electron dist klasörü> zsh tools/app/paket.sh "Hedef.app"`.

## Lisans

Kod [MIT](LICENSE) lisanslıdır. Modeller, dokular ve seslerin kendi açık lisansları vardır, hepsi [CREDITS.md](CREDITS.md) içinde yazar.
