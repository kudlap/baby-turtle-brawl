# Co je nového

## 0.4.1

- Hlavní nabídka má tři volby. Ovládání najdeš u nastavení zápasu, v čekárně a v pauze. Kliknutím vedle podnabídky se vrátíš zpět.
- Během zápasu Esc zapíná i vypíná pauzu stejně jako P.
- V aréně leží nejvýš dva bonusy současně. Zbraně a bonusy se doplňují s odstupem alespoň 125 herních pixelů.
- V Akci střely při míření myší létají z ústí zbraně přímo ke kurzoru v libovolném úhlu. Platí i pro hosty v síti.
- V Akci přestane želva sledovat nehybný kurzor po 0,3 sekundy, pokud nedržíš levé tlačítko.
- Animované ukázky při startu představují Klasiku se čtyřmi směry a Akci s osmi směry a mířením myší nebo pravou páčkou. V síťovém zápase vybírá režim zakladatel.
- Bonusy mají nové kreslené symboly. Na kartě hráče se u bonusu zobrazuje jen symbol a odpočet. Během čekání na další Výměnu symbol zeslábne.
- Menší symboly bonusů se objevují mezi stébly a na okraji trsů. Přední řada trávy je částečně zakrývá. Každý další sebraný symbol nahradí předchozí bonus a spustí nových 20 sekund.
- S modrým Průchodem želva plynule projde hranou nebo rohem. Zasáhnout ji lze na obou stranách, bod se započítá jen jednou. Oranžový Průlet dál platí pro střely.
- Černá díra a její výstupy se vyhýbají trsům trávy.

### Další změny od verze 0.3.0
- Simulace běží v pevných krocích 60× za sekundu. Prohlížeč plynule vykresluje pohyb mezi stavy hry. Online dál přenáší 30 stavů za sekundu.
- V režimu Online mohou oba hráči rozbalit průběh připojení. Host vidí, na který krok čeká.
- Celé přezdívky hráčů a botů v aréně i ve skóre.
- Výměnu spustí úskok.
- Devět průchozích trsů trávy se čtyřmi řadami stébel.
- Nový zásah s hvězdičkami, pádem na krunýř a svatozáří. Doba návratu zůstala 1,05 sekundy.
- Opraveno načítání ikon zbraní po spuštění zápasu přes přímou LAN pozvánku.
- Pro síťový zápas použijte na všech zařízeních web nebo instalaci 0.4.1.

## 0.3.0

- V nabídce **Multiplayer** si vybereš LAN nebo Online. Přes internet se spojíš kódem či odkazem bez registrace, i mezi prohlížečem a instalací pro Windows.
- Zůstává společná čekárna, čtyři místa pro lidi, až čtyři boti, vlastní inventář a společná pauza.
- Online potřebuje přímé spojení WebRTC. TURN zatím není aktivní.
- Instalátor správně zobrazuje české znaky.

## 0.2.3

Do výběhu dorazili Marod, Pařez, Nečum a dalších 35 želv. Kdo se jmenuje „Přicházíme v míru“, má v aréně nad hlavou jen „MÍR“. Na míření to nemá vliv.

Vlastní jméno ti zůstane. Pro nové klikni na svou přezdívku a zvol **Vylosovat**.

## Webová verze

- [Místní zápas v prohlížeči](https://kudlap.github.io/baby-turtle-brawl/hra/) funguje i bez WebGPU.
- [Zdrojové soubory hry](hra/) obsahují také grafiku, videa a server pro LAN.

## 0.2.2

Želvy dostaly vlastní výběh na GitHubu. Při spuštění si hra sama stáhne jen to, co se změnilo.
