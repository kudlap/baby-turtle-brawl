![Baby Turtle Brawl](media/banner.png)

*Želvy se dožívají až 150 let. Zdejší populace se od tohoto průměru poněkud odchyluje.*

**[Hrát v prohlížeči](https://kudlap.github.io/baby-turtle-brawl/hra/)** · [Stáhnout pro Windows](https://github.com/kudlap/baby-turtle-brawl/releases/latest) · [Zdrojový kód](hra/) · [ZIP](https://github.com/kudlap/baby-turtle-brawl/archive/refs/heads/master.zip)

V prohlížeči i ve Windows si můžeš zahrát na jednom počítači nebo přes internet. Pro LAN použij instalaci nebo spusť hru ze zdrojů.

## Multiplayer

**Online** vyžaduje stejnou verzi hry u všech hráčů. Použijte aktuální web nebo Windows 0.4.1. Starší instalace před připojením aktualizujte. Nikdo se nemusí registrovat.

1. Zvol **Multiplayer → Online → Založit místnost**. Nastav počet místních hráčů a botů a klikni na **Otevřít místnost**.
2. Pošli spoluhráčům kód nebo použij **Kopírovat odkaz**. Host otevře odkaz a potvrdí připojení. Kód může zadat i přes **Multiplayer → Online → Připojit se**. Na pomlčce ani velikosti písmen nezáleží.
3. V čekárně si každý upraví jméno a ovládání. Hosté zvolí **Jsem připraven**, zakladatel pak **Spustit zápas**. Celkem mohou hrát čtyři lidé a až čtyři boti. Klávesou **P** nebo **Esc** zápas všem pozastavíš i znovu spustíš. V nastavení ovládání Esc zruší změnu nebo zavře nastavení.

Zakladatel počítá svět v pevných krocích 60× za sekundu. Přes internet posílá 30 stavů za sekundu, přes LAN až 60. Každý prohlížeč mezi nimi dopočítává pohyb želv a střel podle obnovovací frekvence obrazovky. Při kolísání sítě může být obraz o něco opožděný.

Pokud se připojení zastaví, rozbal u obou hráčů **Průběh připojení**. V konzoli prohlížeče lze stejné zprávy vyhledat podle `BTB Online`. Pro diagnostiku sdílej jen text výpisu. Kód místnosti a pozvánku si nech pro spoluhráče. Pokud host čeká na odpověď, ověř, že zakladatel má otevřenou čekárnu a oba používáte stejnou verzi hry. Po přijetí ANSWER už se prohlížeče snaží spojit přímo.

**LAN** funguje dál bez internetu. Zvol **Multiplayer → LAN**. Host vybere místnost ze seznamu v domácí síti a případně zadá šestimístný kód. Může také otevřít místní odkaz od zakladatele.

Pozvánku sdílej jen s lidmi, kterým důvěřuješ. Online používá pro navázání spojení PeerServer a Cloudflare STUN. Tyto služby vidí síťové údaje a při přímém spojení může protistrana vidět tvoji IP adresu. Hra posílá vstupy a stav zápasu šifrovaně přes WebRTC. Kameru ani mikrofon nepotřebuješ.

Pokud spojení selže, ověř verzi hry a kód. Některé sítě přímé spojení nedovolí. Přenos přes prostředníka TURN zatím není aktivní. Neměň kvůli hře pravidla sítě. Po odchodu zakladatele je pro další zápas potřeba nová místnost.

## Stručně o původu druhu

Po miliony let se želvy při sebemenším náznaku nebezpečí schovávaly do krunýře.

Pak jedna z nich objevila brokovnici.

Evoluce nabrala nečekaný směr.

## Záznam z pokusu č. 38

**08:00** Do výběhu byly umístěny čtyři želvy.

**08:02** Mistr Takayoshi zahájil meditaci.

**08:03** Pařez objevil prak.

**08:03** Mistr Takayoshi ukončil meditaci.

**08:05** Jedinec s označením „Přicházíme v míru“ zahájil palbu.

**08:07** Marod dostál svému jménu.

**08:11** Pokus byl z bezpečnostních důvodů ukončen.

**08:12** Želvy nebyly o ukončení pokusu informovány.

![Pařez se čtyřmi boty v aréně. Uprostřed přestřelky se otevře černá díra.](media/arena.gif)

K dalšímu pokusu se přihlásili **Kryju tě**, **Střílím nerad**, **Pachatel neznámý** a **Náhodný kolemjdoucí**.

Posledně jmenovaný trvá na tom, že se nikam nehlásil.

## Chov v domácích podmínkách

Jméno si můžeš změnit kliknutím na přezdívku. Tlačítkem **Vylosovat** svěříš svůj osud komisi pro pojmenování želv.

Na jedné klávesnici můžou hrát dva současně. Další dva si přinesou ovladače nebo vlastní počítače. V případě nedostatku přátel lze přizvat až čtyři boty. Rozdíl bývá patrný zejména ve slovní zásobě.

### Výběr režimu

Ovládání najdeš při nastavení zápasu, v čekárně a v pauze. Kliknutím mimo podnabídku se vrátíš o krok zpět. Otevřená místnost zůstane při kliknutí vedle aktivní.

Po spuštění si prohlédni obě animace. Vyber kliknutím nebo šipkami a Enterem. V menu můžeš režim změnit. V síťové hře rozhoduje zakladatel pro všechny hráče i boty.

- **Klasika** má čtyři směry. Jdi šipkami nebo WASD a střílej ve směru chůze klávesou J nebo mezerníkem. Po zastavení želva zůstává natočená.
- **Akce** přidává čtyři šikmé směry. První hráč na klávesnici na každém PC může mířit nezávisle myší. Želva se natočí do nejbližší z osmi póz. Střela míří z ústí zbraně přímo na kurzor i mezi těmito směry. U brokovnice tak míří prostřední brok. Po 0,3 sekundy bez pohybu myši zase míříš chůzí. Při držení levého tlačítka želva dál sleduje kurzor. Levé tlačítko střílí, pravé uskakuje a kolečko přepíná zbraně. Druhý hráč na klávesnici míří chůzí. Na gamepadu míříš pravou páčkou.

### Tráva a osobní bonusy

Vylosovaná přezdívka zůstane celá i nad želvou. Trávou můžeš volně proběhnout. Po zásahu se želva překulí na krunýř a za 1,05 sekundy je zpět.

Na ploše najdeš současně nejvýš dva bonusy ze čtyř druhů. Po sebrání se další objeví zhruba za 7 sekund. Zbraně i bonusy mají kolem sebe volné místo. Malé barevné symboly hledej v trávě a kolem trsů. Přední stébla část symbolu zakrývají a při průchodu se rozhrnou. Bonus platí **20 sekund** a zůstane ti i po zásahu. Když sebereš další symbol, původní schopnost hned nahradíš a odpočet začne znovu od 20 sekund. Na kartě u zbraní vidíš symbol bonusu a zbývající čas.

- **Modrý Průchod** dovolí želvě projít kterýmkoli okrajem arény a pokračovat na protější straně. Funguje i při úskoku a přes roh. Když je část želvy už na druhé straně, soupeř tě může zasáhnout na obou stranách.
- **Zelený Odraz** dovolí nové střele až pět odrazů od okraje. Pozor, může trefit i tebe.
- **Oranžový Průlet** pošle střelu z protější strany zpět do arény.
- **Fialová Výměna** při úskoku prohodí tvoji želvu s náhodným ozbrojeným soupeřem. Za pět sekund můžeš výměnu zopakovat. Dokud je symbol ztlumený, uskakuješ normálně.

Černá díra se otevírá mimo trsy trávy. Také výstupy hledej na volné ploše.

Připojení soupeři tvoji kartu bonusu nevidí. Hráči u jedné obrazovky vidí všechny místní karty.

[Co je nového](CHANGELOG.md) · [Nahlásit nežádoucí chování](https://github.com/kudlap/baby-turtle-brawl/issues/new)
