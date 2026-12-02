# NOVALITERA 2.0

**Ideas without borders.** Vícejazyčný statický web nezávislého mezinárodního digitálního nakladatelství.

## Místní vývoj

Potřebujete Node.js 22 nebo 24. Pro místní HTTP server je potřeba Python 3.

```sh
npm ci
npm test
npm run build
npm run serve
```

Server zpřístupní adresář `dist/` na portu 3000. Angličtina je v kořeni, čeština na `/cs/`, španělština na `/es/`, francouzština na `/fr/` a ruština na `/ru/`. Každá verze má samostatný katalog, detaily knih, Journal a vlastní RSS. Katalog vybere jazyk stránky. V nabídce **Jazyk** lze vybrat **Vše** a současně filtrovat podle žánru a autora. Další výsledky se zobrazují po 24.

## Nasazení

Workflow [GitHub Pages](.github/workflows/pages.yml) testuje pull requesty a nasazuje větev `main` po sloučení. Repozitář musí mít v **Settings → Pages → Build and deployment → Source** vybraný zdroj **GitHub Actions**. Workflow použije skutečnou základní adresu z nastavení Pages. Pro místní sestavení s vlastní adresou lze použít `SITE_URL=https://example.org/ npm run build`.

Kanonické adresy, alternativy `hreflang`, Open Graph, sitemap a RSS používají zadanou základní adresu. Odkazy v HTML fungují v kořeni vlastní domény i pod podsložkou projektového webu. Výstup obsahuje také `robots.txt`. U projektové adresy vyhledávače vyžadují soubor robots v kořeni hostitele. Sitemapu lze odeslat přímo do vyhledávače.

## Katalog a zdroje

[Zdrojový katalog](src/catalog.json) obsahuje pět sérií a 30 knih. Názvy, autoři, jazyky a žánry zachovávají zápis ve zdroji. Filtr žánrů používá přeložené hlavní kategorie z původních údajů `genrePaths`. Všech pět jazykových verzí detailu používá původní anotaci ve správně označeném jazyce knihy.

[Anotace, data vydání a dostupnost zdarma](src/book-details.json) byly doplněny z jednotlivých stránek Google Play Books, ověřených 2. prosince 2026 v obchodě pro USA. Bezplatný štítek mají jen plné knihy s bezplatnou nabídkou. Bezplatná ukázka nestačí. Při změně nabídky aktualizujte datum kontroly nebo odeberte položku `free`. Obálky jsou originály z webu distributora a podávají se jako lokální WebP ve dvou velikostech.

Při přidání knihy použijte stabilní ID a existující vztah k sérii, přiřaďte ověřená metadata a případně přidejte obálku do `assets/covers/` a větší variantu do `assets/covers-large/`. Nový žánr doplňte do [překladů žánrů](src/genres.mjs). Pole `edition` je vyhrazeno pro redakčně doložené přiřazení knihy k edici. Výběr na titulní stránce aktuálně doporučuje svazky 1, 3 a 5 daného jazyka. Nejnovější tituly se řadí podle data vydání a při shodě podle pořadí v sérii.

## Journal a marketingová integrace

- [Redakční návod](content/journal/README.md) popisuje přidání článku Markdown, jazykových verzí a vazeb na knihy. Koncepty zůstávají mimo výstup a články bez překladu neodkazují vyhledávače na neexistující jazykovou verzi.
- `/journal/rss.xml` a odpovídající cesty v ostatních jazycích poskytují RSS 2.0. Veřejný Journal čeká na první skutečné články.
- Verzované soubory `catalog.json` a `journal.json` obsahují veřejná metadata pro budoucí marketingovou automatizaci. Knihy mají adresy všech lokalizovaných detailů a články seznam souvisejících ID knih. Budoucí agent může načítat feedy a připravovat návrhy kampaní k redakčnímu schválení. Přihlašovací údaje a publikační oprávnění patří do prostředí samostatného agenta.
- Statické HTML se vytváří při sestavení. Detaily se generují dávkově, katalog používá verzované zdrojové soubory, lokální filtry a postupně načítané obálky. Jediná přímá závislost je bezplatný Markdown parser používaný při sestavení. Web nepotřebuje API, analytiku ani externí fonty. Licence fontů jsou v [assets/fonts](assets/fonts).

## Marketing Engine

[Interní marketingový modul](marketing/README.md) připravuje a schvaluje materiály, exportuje grafiku a vede publikační evidenci mimo veřejný web.
