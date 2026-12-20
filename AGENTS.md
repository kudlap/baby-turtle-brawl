# Správa vydání Baby Turtle Brawl

Tento repozitář slouží k distribuci hry pro Windows x64. Dokumentace je česky. Instalační soubory a aktualizace patří do GitHub Releases. Složka hra obsahuje spustitelné zdroje a herní média. GitHub Pages obsluhuje místní zápasy na /hra/. Windows instalátor se sestavuje zvlášť.

- Před změnou webu zkontroluj relativní cesty, velikost písmen v názvech, dostupnost nabídky LAN pouze v místní instalaci a oba režimy vykreslování. Zachovej .nojekyll.
- README.md obsahuje pokyny pro hráče. V CHANGELOG.md řaď změny od nejnovější verze. Označení vydání je vX.Y.Z.
- Udržuj stabilní adresu repozitáře, posledního vydání a souboru update.txt. Spouštěč je používá při startu.
- Tento distribuční repozitář je veřejný. Před vydáním zkontroluj obsah balíčků. Do souborů ani poznámek k vydání nevkládej hesla, tokeny, soukromé klíče, lokální cesty ani údaje o hráčích.
- Aktualizace vytváří vývojový projekt přes distribution/build.py a distribution/publish.py. Nepřepisuj vydané soubory. Starší vydání mohou obsahovat balíčky, které stále používá nejnovější podepsaný seznam.
- Před zveřejněním ověř instalaci, aktualizaci ze starší verze, odmítnutí poškozeného souboru, start offline a LAN se dvěma instancemi. Převzatou verzi testuj v oddělené složce.
- Při selhání aktualizace zkontroluj viditelnost, přístup, poslední vydání, podpis a dostupnost odkazovaných souborů. Zachovej kontrolu podpisu i SHA-256. Opravu vydej jako novou vyšší verzi.
