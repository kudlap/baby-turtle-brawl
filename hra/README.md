# Baby Turtle Brawl ze zdrojů

[Hrát v prohlížeči](https://kudlap.github.io/baby-turtle-brawl/hra/) · [Stáhnout zdroje a herní média](https://github.com/kudlap/baby-turtle-brawl/archive/refs/heads/master.zip)

Pro místní zápas i Online stačí prohlížeč. Pro LAN rozbal ZIP, otevři terminál ve složce `hra` a spusť `python serve.py`. Stačí Python 3 se standardní knihovnou. Pokud se prohlížeč sám neotevře, otevři adresu vypsanou v terminálu.

## Kde co je

| Soubor | Obsah |
|---|---|
| index.html, style.css, menus.css | Menu a herní plocha |
| game.js, arena-npc.js | Pravidla zápasu a boti |
| match-setup.js, player-names.js | Ovládání a přezdívky |
| webgpu-renderer.js, sprite-contact.js | WebGPU, záložní Canvas 2D a kontakt postav s portálem |
| online.js, rtc.js | Online místnosti, PeerServer, STUN a WebRTC |
| serve.py, lan-host.js, lan-guest.js, lan-view.js | Místní server, čekárna a síťová hra |
| assets/ | Připravené animace, grafika a videa |

Tato složka obsahuje samotnou hru. Windows instalátor a spouštěč s aktualizacemi se vydávají samostatně.
