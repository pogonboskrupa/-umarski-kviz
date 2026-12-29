# Šumarski kviz

Web kviz iz šumarstva na fakultetskom nivou (87 pitanja, 4 ponuđena odgovora), sa 6 grupa
pitanja (uređivanje šuma, uzgajanje šuma, ekonomika šumarstva, iskorištavanje šuma,
dendrometrija, mix) i admin panelom za upravljanje pitanjima i praćenje rezultata.

## 1. Kako se kviz "pravi" — odakle dolaze pitanja

Postoje dva načina, i mogu se kombinovati:

- **Ugrađena pitanja** (`questions.js`) — 87 gotovih pitanja koja rade odmah, bez ikakvog
  podešavanja. Ovo je polazna tačka; ako ih želite mijenjati bez admin panela, uređujete
  direktno taj fajl (svako pitanje ima `category`, `q` — tekst pitanja, `a` — niz od 4
  odgovora, `correct` — indeks tačnog odgovora u `a`).
- **Admin panel** (`admin.html`) — preporučeni način. Nakon što povežete Firebase (uputstvo
  u dijelu 3), admin panel vam daje formu za dodavanje/uređivanje/brisanje pitanja bez
  ikakvog programiranja, uz uvoz ugrađenih pitanja jednim klikom kao polaznu osnovu.

Bez Firebase-a, kviz radi na osnovu `questions.js` i tako i ostaje (ne možete ga mijenjati
kroz admin panel — samo ručnim uređivanjem fajla). Sa Firebase-om, kviz uvijek prvo
pokušava učitati pitanja iz baze; ako baza nema pitanja ili nije dostupna, automatski
koristi ugrađena kao rezervu — aplikacija se nikad ne "sruši" zbog toga.

## 2. Tri načina održavanja kviza

| Način | Kada | Šta uraditi | Gdje su rezultati |
|---|---|---|---|
| **Online** | Radnici imaju internet | Podijelite link na `index.html` | Zajednička rang lista uživo (traži Firebase, dio 5) |
| **Online link, nestabilan internet** | Veza u sali puca | Neka svako otvori link jednom dok ima mreže. Poslije se stranica otvara i bez interneta | Čuvaju se na uređaju i sami se šalju kad se veza vrati |
| **Offline fajl** | Interneta nema uopšte | Na početnom ekranu kliknite **Preuzmi offline verziju** i prenesite `sumarski-kviz-offline.html` USB-om na računare | Na svakom uređaju; spajaju se ručno (ispod) |

**Offline fajl** se otvara dvoklikom i sadrži sve: pitanja, izgled i fontove. U njega ulaze
pitanja koja su aktivna u trenutku preuzimanja, pa ga nakon izmjene pitanja preuzmite ponovo.
Dugme za preuzimanje postoji samo kad je kviz otvoren preko linka (http/https). Fajl je
namijenjen browseru na računaru; na telefonima ga pregledač fajlova često otvara bez trajne
pohrane, pa tamo radije koristite link.

**Spajanje rezultata bez interneta:** na svakom uređaju otvorite **Rang lista → Za
organizatora → Sačuvaj rezultate u fajl**. Sve fajlove prenesite na jedan računar i tamo
izaberite **Uvezi rezultate** (može više fajlova odjednom). Isti rezultat se nikad ne broji
dvaput. Ako ih uvezete na online stranici povezanoj s Firebase-om, šalju se i u bazu.

**Jedan računar za sve:** nakon svakog kviza kliknite **Sljedeći učesnik**.

### Dvije stranice

- **`index.html`** je za učesnike i ne traži prijavu.
- **`admin.html`** je samo za organizatora (email i lozinka iz Firebase Authentication) i
  uvijek traži internet.

### Objavljivanje linka

**Da bi grupa mogla otvoriti kviz na svojim telefonima/računarima, sajt mora biti online.**
Najjednostavniji besplatan način je GitHub Pages:

1. Na GitHub-u otvorite ovaj repozitorij → **Settings → Pages**.
2. Pod "Build and deployment" → "Source" izaberite **Deploy from a branch**.
3. Pod "Branch" izaberite granu na kojoj su fajlovi (npr. `main`) i folder `/ (root)`,
   pa **Save**.
4. Nakon par minuta GitHub prikazuje link oblika:
   `https://<vaš-github-username>.github.io/<naziv-repozitorija>/`
5. **Taj link (bez ičega dodatnog na kraju) je link koji dijelite učesnicima** — on
   automatski otvara `index.html`. Za sebe kao organizatora, na kraj tog istog linka
   dodajte `admin.html`, npr.:
   `https://<vaš-github-username>.github.io/<naziv-repozitorija>/admin.html`

Svaka naredna izmjena (nova pitanja u `questions.js`, izmjene stila i sl.) koju pushate na
tu granu automatski se objavljuje na isti link u roku od par minuta — ne treba ništa
posebno pokretati.

## 3. Kako ispitati grupu ljudi

1. Podijelite `index.html` link (korak 2) svim učesnicima.
2. Svako na svom telefonu/računaru otvori link, odabere grupu pitanja, unese svoje ime i
   klikne "Započni kviz".
3. Svako prolazi kroz do 20 pitanja nezavisno (redoslijed pitanja i odgovora je nasumičan
   za svakog, tako da ne mogu prepisivati); na kraju vidi svoj rezultat, ocjenu i pregled
   tačnih/netačnih odgovora.
4. Ako je Firebase povezan (upute ispod), svi rezultati sa svih uređaja stižu u admin panel
   uživo — organizator vidi ko je šta odgovorio bez ikakvog prikupljanja podataka ručno.

### Obuka u kancelariji (15+ radnika)

Svako rješava kviz samostalno, svojim tempom, na telefonu ili računaru. Nakon Firebase-a
(dio 5) dugme **Rang lista** (na početnom ekranu i nakon kviza) prikazuje **zajedničku
rang-listu svih učesnika uživo** — za svaku osobu računa se najbolji rezultat (ime bez
razlike velikih/malih slova), pa ponovni pokušaji ne dupliciraju poredak. Rang-listu možete
otvoriti i na projektoru. Organizator prati sve rezultate i izvozi CSV u admin panelu.
Prije obuke obrišite probne rezultate u admin panelu.

## 4. Admin panel (`admin.html`)

Omogućava:

- **Upravljanje pitanjima** — dodavanje (uz pretragu postojećih, provjeru da nema
  identičnih ponuđenih odgovora i dugme "Sačuvaj i dodaj novo" za brzo unošenje više
  pitanja zaredom), uređivanje, brisanje, uključivanje/isključivanje pojedinačnih pitanja
  po grupama (isključeno pitanje se ne pojavljuje u kvizu).
- **Uvoz ugrađenih pitanja** — dugme koje jednim klikom ubaci svih 87 ugrađenih pitanja u
  bazu, odakle ih dalje uređujete.
- **Praćenje rezultata** — tabela svih rješavanja (ime, grupa, rezultat, datum), filter po
  grupi, statistika (broj rješavanja, prosjek, najbolji rezultat), izvoz u CSV, brisanje.

Admin panel **zahtijeva Firebase** (bez njega prikazuje samo upozorenje). Rezultati i pitanja
tada su dijeljeni — vidljivi sa svih uređaja, ne samo lokalno.

## 5. Postavljanje Firebase-a (jednom, ~10 minuta)

1. Idite na [console.firebase.google.com](https://console.firebase.google.com) i kliknite
   **Add project** (besplatno, Spark plan je dovoljan).
2. U projektu otvorite **Build → Firestore Database → Create database** (odaberite bilo koji
   region, mod "Start in production mode" — pravila ćete postaviti u koraku 5).
3. Otvorite **Build → Authentication → Get started → Sign-in method → Email/Password**,
   uključite ga. Zatim u tabu **Users** dodajte admin nalog (email + lozinka) — to su podaci
   kojima ćete se prijavljivati na `admin.html`.
4. Otvorite **Project settings** (zupčanik gore lijevo) → **General** → dolje pod
   "Your apps" kliknite web ikonu (`</>`), registrujte app (bilo koje ime). Dobit ćete
   `firebaseConfig` objekat — kopirajte vrijednosti u `firebase-config.js` u ovom repozitoriju
   (zamijenite `YOUR_API_KEY` i sl.).
5. U **Firestore Database → Rules** zalijepite sljedeća pravila i kliknite **Publish**:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /questions/{questionId} {
         allow read: if true;
         allow write: if request.auth != null;
       }
       match /results/{resultId} {
         allow read: if true;
         allow create: if request.resource.data.name is string
                       && request.resource.data.name.size() > 0
                       && request.resource.data.name.size() <= 40
                       && request.resource.data.percent is number
                       && request.resource.data.percent >= 0
                       && request.resource.data.percent <= 100;
         allow update, delete: if request.auth != null;
       }
     }
   }
   ```

   Ovim: svi mogu čitati pitanja i rezultate (potrebno za zajedničku rang-listu) i upisivati
   svoj rezultat (uz osnovnu provjeru ispravnosti), a samo prijavljeni admin može mijenjati
   pitanja te mijenjati/brisati rezultate. Ime i bodovi radnika su vidljivi svima s linkom.

6. Otvorite `admin.html`, prijavite se nalogom iz koraka 3, kliknite
   **"Uvezi ugrađena pitanja"** da napunite bazu, pa dalje uređujte po potrebi.
7. **Obavezno isključite samostalnu registraciju:** **Authentication → Settings → User actions**
   → uklonite kvačicu **Enable create (sign-up)**. Pravila iznad svakog prijavljenog korisnika
   smatraju adminom, pa bi inače bilo ko mogao sam sebi napraviti nalog i mijenjati pitanja.
8. Objavite promjene (commit + push) da `firebase-config.js` stigne na produkciju — ako
   koristite GitHub Pages (dio 2), to se desi automatski u roku od par minuta.

`firebase-config.js` vrijednosti nisu tajne (to je standardan Firebase klijentski konfig) —
stvarna zaštita je u Firestore Rules iz koraka 5.

## Struktura

- `index.html`, `style.css`, `script.js`: kviz za učesnike
- `store.js`: lokalno čuvanje rezultata, slanje u bazu, izvoz i uvoz
- `rings.js`: crtež presjeka stabla (svako pitanje je jedan god)
- `offline-builder.js`: pravi samostalni offline fajl
- `sw.js`, `manifest.webmanifest`, `icons/`: rad bez interneta i instalacija na uređaj
- `admin.html`, `admin.css`, `admin.js`: admin panel
- `questions.js`: 87 ugrađenih pitanja i popis oblasti (`CATEGORIES`)
- `firebase-config.js`, `firebase-init.js`: podaci i povezivanje Firebase projekta
- `utils.js`: zajedničke pomoćne funkcije
- `fonts/`: Barlow (SIL Open Font License)

Kad dodate novi fajl koji kviz učitava, upišite ga i u `ASSETS` u `sw.js`.
