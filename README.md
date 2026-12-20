# Baby Turtle Brawl

Želví aréna pro 1 až 4 hráče a až 4 boty. Zahraj si u jednoho počítače nebo ve stejné místní síti.

## První instalace na Windows x64

1. V [posledním vydání](https://github.com/kudlap/baby-turtle-brawl/releases/latest) otevři **Assets** a stáhni soubor začínající na **Instalovat-** a končící na **.exe**. Soubory `.bin` a `update.txt` používá spouštěč.
2. Spusť instalátor a potvrď vytvoření zástupce na ploše. Python je součástí hry. Pro vykreslování potřebuješ Edge nebo jiný prohlížeč s funkčním WebGPU.
3. Dvojklikem na **Baby Turtle Brawl** otevři hru. Po dohrání ji ukonči také v okně spouštěče na hlavním panelu.

Pokud máš verzi 0.2.1 nebo starší, nainstaluj jednorázově verzi 0.2.2 nebo novější. Obsahuje opravené připojení ke GitHubu.

## Automatické aktualizace

Dokud je repozitář soukromý, potřebuješ účet s přístupem a [GitHub CLI](https://cli.github.com/) ve výchozí složce Program Files. V Terminálu jednou spusť `gh auth login`, vyber GitHub.com a přihlas se v prohlížeči. Stav ověříš příkazem `gh auth status`. Při veřejném vydání přihlášení odpadá.

Spouštěč ověří podpis seznamu souborů a stáhne pouze změny. Beze změny verze stáhne jen seznam. Bez internetu nebo bez oprávnění zůstane dostupná nainstalovaná hra. Verzi ukazuje titulek spouštěče. Pokud aktualizace selže, zkontroluj `update.log` vedle `Hrat.exe`.

## Ovládání

| Akce | Levá strana | Pravá strana |
| --- | --- | --- |
| Pohyb | WASD | Šipky |
| Výstřel | Mezerník | J |
| Úkrok | V | K |
| Další zbraň | X | L |

**P** otevře pauzu. Menu ovládáš šipkami, Enterem a Esc. V Ovládání vyber akci, stiskni Enter a novou klávesu. Na jedné klávesnici mohou hrát dva hráči, další místní hráči potřebují gamepady.

## Společná hra

Všichni použijí stejnou verzi. V domácí síti zvol **Hra po LAN → Založit místnost**. Ostatní vyberou **Připojit se** a název místnosti. Kód z pozvánky patří jen k dané místnosti. Kliknutím na své jméno si nastavíš přezdívku. Zakladatel upraví počet botů tlačítky − a +. Hosté potvrdí připravenost a zakladatel spustí zápas.

## Návrat po aktualizaci

Ukonči hru. Přes zástupce otevři umístění souboru. Vedle `Hrat.exe` vytvoř prázdný `offline.txt`. Pokud existuje `previous`, přejmenuj `data` na volné jméno, například `data-nove`, a `previous` na `data`. Kontrolu aktualizací obnovíš odebráním `offline.txt`.

[Historie vydání](CHANGELOG.md) · [Pokyny pro správu vydání](AGENTS.md)
