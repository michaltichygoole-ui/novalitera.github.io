# NOVALITERA

**Ideas without borders.** Vícejazyčný statický web nezávislého mezinárodního digitálního nakladatelství.

## Místní vývoj

Potřebujete Node.js 22 nebo 24. Pro místní HTTP server je potřeba Python 3. Projekt nemá balíčky k instalaci.

```sh
npm test
npm run build
npm run serve
```

Server zpřístupní adresář `dist/` na portu 3000. Angličtina je v kořeni, čeština na `/cs/`, španělština na `/es/`, francouzština na `/fr/` a ruština na `/ru/`. Pro ověření filtrů kombinujte angličtinu, žánr Nature a autora uvedeného na anglické kartě. Výsledkem je *Life as a Millennial 4: The Battery-Powered Generation*. Tlačítko pro zrušení filtrů obnoví celý katalog.

## Nasazení

Před sloučením PR zvolte v repozitáři **Settings → Pages → Build and deployment → Source → GitHub Actions**. Workflow [Pages](.github/workflows/pages.yml) ověří každý PR proti `main`. Po sloučení sestaví web se skutečnou základní adresou Pages a nasadí jej. Stejný workflow lze na větvi `main` spustit ručně v záložce Actions.

Místní sestavení používá výchozí adresu projektového webu. Pro vlastní doménu lze předat například `SITE_URL=https://example.org/ npm run build`. Tato hodnota řídí kanonické adresy, Open Graph, jazykové alternativy a sitemapu. Výstup obsahuje také `robots.txt`. U projektové adresy vyhodnocují vyhledávače pokyny robots z kořene hostitele. Sitemapu lze odeslat přímo do vyhledávače.

## Katalog a zdroje

[Zdrojový katalog](src/catalog.json) obsahuje pět sérií a 30 knih. Dne 2. prosince 2026 byly členství titulů v sériích, názvy, autoři, jazyky a žánry ověřeny na veřejných stránkách Google Play Books uložených v položkách `url`. Obálky vycházejí z obrázků uvedených v metadatech těchto stránek a web je poskytuje lokálně. Názvy a jména zachovávají zápis ve zdroji, včetně ruského zápisu jména autora. Filtr žánrů používá přeložené hlavní kategorie z původních údajů `genrePaths`.

Při aktualizaci ověřte členství každé knihy na stránce série a údaje na stránce samotné knihy. Uložte datum kontroly do `checkedOn`. Pokud zdroj autora, jazyk nebo žánr neuvádí, ponechte příslušné pole prázdné vynecháním klíče. Při doplnění nového žánru přidejte překlady do [genres.mjs](src/genres.mjs). Pro ověřenou obálku nastavte `coverSource` a uložte soubor `assets/covers/<id>.webp`.

Society, Kids, Nature, Fiction a Knowledge jsou edice nakladatelství. Google Play u těchto titulů edici NOVALITERA neuvádí. Pole `edition` je připravené pro doložené redakční přiřazení.

## Architektura a marketingová integrace

- [Generátor](src/build.mjs) sestaví samostatnou HTML stránku pro každý jazyk, metadata Schema.org a soubory pro vyhledávače.
- [Lokalizace](src/locales.mjs) obsahuje texty rozhraní a popisy edic. [Filtry](src/filters.mjs) pracují lokálně nad statickým katalogem.
- [Marketingový modul](src/marketing.mjs) generuje verzovaný veřejný feed `catalog.json`. Budoucí agent ho může načíst jako vstup, připravit návrhy kampaní a podat je k redakčnímu schválení. Přihlašovací údaje a publikační oprávnění patří do prostředí samostatného agenta.
- Web nevyžaduje API, účty ani analytiku. Statický výstup obsahuje pouze veřejné bibliografické údaje a odkazy. Fonty Cormorant Garamond a Manrope jsou poskytovány lokálně s licencemi SIL OFL v [assets/fonts](assets/fonts).
