![Baby Turtle Brawl](media/banner.png)

*Želvy se dožívají až 150 let. Zdejší populace se od tohoto průměru poněkud odchyluje.*

**[Hrát v prohlížeči](https://kudlap.github.io/baby-turtle-brawl/hra/)** · [Stáhnout pro Windows](https://github.com/kudlap/baby-turtle-brawl/releases/latest) · [Zdrojový kód](hra/) · [ZIP](https://github.com/kudlap/baby-turtle-brawl/archive/refs/heads/master.zip)

V prohlížeči i ve Windows si můžeš zahrát na jednom počítači nebo přes internet. Pro LAN použij instalaci nebo spusť hru ze zdrojů.

## Multiplayer

**Online** vyžaduje stejnou verzi hry u všech hráčů. S aktuálním webem se instalace 0.3.0 nespojí. Pro společnou hru otevřete web všichni. Nikdo se nemusí registrovat.

1. Zvol **Multiplayer → Online → Založit místnost**. Nastav počet místních hráčů a botů a klikni na **Otevřít místnost**.
2. Pošli spoluhráčům kód nebo použij **Kopírovat odkaz**. Host otevře odkaz a potvrdí připojení. Kód může zadat i přes **Multiplayer → Online → Připojit se**. Na pomlčce ani velikosti písmen nezáleží.
3. V čekárně si každý upraví jméno a ovládání. Hosté zvolí **Jsem připraven**, zakladatel pak **Spustit zápas**. Celkem mohou hrát čtyři lidé a až čtyři boti. Klávesa **P** pozastaví hru všem.

Zakladatel počítá svět v pevných krocích 60× za sekundu. Přes internet posílá 30 stavů za sekundu, přes LAN až 60. Každý prohlížeč mezi nimi dopočítává pohyb želv a střel podle obnovovací frekvence obrazovky. Při kolísání sítě může být obraz o něco opožděný.

Pokud se připojení zastaví, rozbal u obou hráčů **Průběh připojení**. V konzoli prohlížeče lze stejné zprávy vyhledat podle `BTB Online`. Pro diagnostiku sdílej jen text výpisu. Kód místnosti a pozvánku si nech pro spoluhráče. Pokud host čeká na odpověď, ověř, že zakladatel má otevřenou čekárnu a oba používáte aktuální web. Po přijetí ANSWER už se prohlížeče snaží spojit přímo.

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

### Tráva a osobní bonusy

Vylosovaná přezdívka zůstane celá i nad želvou. Trávou můžeš volně proběhnout. Po zásahu se želva překulí na krunýř a za 1,05 sekundy je zpět.

Seber barevný žeton a na 30 sekund dostaneš jeho schopnost. Čas najdeš dole u svých zbraní. Bonus ti zůstane i po zásahu. Další můžeš sebrat, až první vyprší.

- **Zelený Odraz** dovolí nové střele až pět odrazů od okraje. Pozor, může trefit i tebe.
- **Oranžový Průlet** pošle střelu z protější strany zpět do arény.
- **Fialová Výměna** při úskoku prohodí tvoji želvu s náhodným ozbrojeným soupeřem. Za pět sekund můžeš výměnu zopakovat. Mezitím uskakuješ normálně.

Připojení soupeři tvoji kartu bonusu nevidí. Hráči u jedné obrazovky vidí všechny místní karty.

[Co je nového](CHANGELOG.md) · [Nahlásit nežádoucí chování](https://github.com/kudlap/baby-turtle-brawl/issues/new)
