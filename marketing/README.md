# NOVALITERA Marketing Engine

Interní nástroj pro přípravu příspěvků v češtině, angličtině, španělštině, francouzštině a ruštině. Přebírá ověřené údaje, originální obálky, logo a vizuální identitu webu. Nepotřebuje placené služby ani AI API.

## Místní práce

Vyžaduje Node.js 22 nebo 24, npm a písma DejaVu Sans a DejaVu Serif nebo odpovídající systémové náhrady s podporou latinky a cyrilice. CI používá hostovaný Linux a balíček sharp z uzamčených npm závislostí.

```sh
npm ci
npm run marketing
npm run marketing:plan
```

Otevřete `http://127.0.0.1:4177`. Rozhraní je pouze místní. Koncepty, schválení, záznamy o publikaci a statistiky ukládá do ignorovaného souboru `.marketing/state.json`. Port lze změnit pomocí `MARKETING_PORT`, cestu k souboru pomocí `MARKETING_STATE` a základní adresu odkazů pomocí `SITE_URL`. Sestavení Pages tyto soubory ani administraci nekopíruje.

1. Připravte koncept nebo importujte texty. Výběr knih upřednostňuje tituly s ověřenou bezplatnou dostupností v USA a datum ověření uvádí i na grafice. Zkontrolujte aktuální dostupnost pro cílovou zemi.
2. Zkontrolujte popisek, obálku, odkazy a případný zdroj ukázky. Slogan je označen jako propagační text. U ukázek ověřte přesné znění a oprávnění k použití. Schválení sváže příspěvek s konkrétním zněním a termínem.
3. Exportujte text včetně alt textu, odkazu na knihu a sérii a PNG **1080 × 1080**, **1000 × 1500** nebo **1080 × 1920**. Pro Instagram a Pinterest zvolte ruční zveřejnění a zaznamenejte veřejnou URL v kalendáři.
4. Pro Journal vyberte kanál `journal` a exportujte koncept Markdown. Uložte jej do správné jazykové složky podle [redakčního návodu](../content/journal/README.md). Po redakční kontrole změňte stav na `published` a použijte běžný postup schválení změny webu. Článek se při nasazení objeví na Journalu i v jeho RSS.

Texty lze importovat jako JSON pole objektů nebo CSV s hlavičkou. Formáty jsou `square`, `portrait`, `story`, typy `slogan`, `excerpt`, `annotation`, `intro` a podporované platformy `bluesky`, `mastodon`, `pinterest`, `instagram`, `journal`. Sloupce mají názvy jako tento jednoduchý záznam k ručnímu doplnění:

```json
[
  {
    "bookId": "q8olEgAAQBAJ",
    "lang": "cs",
    "platform": "pinterest",
    "kind": "intro",
    "format": "portrait",
    "scheduledFor": "2027-01-15",
    "campaign": "cesky-katalog"
  }
]
```

Volitelná pole jsou `text`, `graphicText` a `source`. U sloganu dodejte vlastní text, u ukázky text i zdroj. Termíny ve frontě jsou kalendářní dny v UTC. U delších textů pro Bluesky nebo Mastodon doplňte kratší schválenou verzi včetně prostoru pro odkaz.

## GitHub Actions

Naplánovaná úloha jednou týdně kontroluje veřejný katalog v režimu dry-run. Ruční spuštění workflow má také výchozí dry-run. Místní `npm run marketing:plan` ukáže počet schválených, splatných příspěvků ve vlastní frontě. Tyto režimy nevolají publikační API.

Pro volitelné skutečné publikování zřiďte prostředí GitHub `marketing-live` a omezte ho na `main`. Pokud to vaše nastavení GitHubu podporuje, zapněte požadované schválení prostředí. Workflow nespouštějte s vlastními účty, dokud nezkontrolujete pravidla vybraných platforem a povolení k publikaci.

- GitHub Actions variable `MARKETING_STATE_REPO` musí ukazovat na soukromý repozitář určený pro marketingová data. Na jeho větvi `main` vytvořte ze souboru místního stavu kořenový `marketing-state.json`. Upravujte ho přes místní administraci spuštěnou s `MARKETING_STATE` nastaveným na soubor v soukromém pracovním adresáři. Před editací stáhněte aktuální stav. Po kontrole změny uložte do soukromého repozitáře bez přepisování historie. Tím si nevymažete publikační evidenci z workflow.
- V prostředí `marketing-live` uložte `MARKETING_STATE_TOKEN` jako GitHub Secret s minimálními oprávněními Contents read/write pouze pro soukromý repozitář. Pro Bluesky přidejte Secrets `BLUESKY_HANDLE` a `BLUESKY_APP_PASSWORD` pro účet na bsky.social. Pro Mastodon přidejte Actions variable `MASTODON_INSTANCE` s adresou HTTPS instance a Secret `MASTODON_TOKEN` s oprávněními k obrázkům a příspěvkům. Pro vlastní doménu použijte variable `MARKETING_SITE_URL`. Hodnoty přístupových údajů nepatří do stavu ani do verzovaných souborů.
- V záložce Actions spusťte **NOVALITERA Marketing Engine** na větvi `main` s volbou `publish`. Job zpracuje nejvýše jeden schválený a splatný příspěvek za 24 hodin napříč oběma sociálními platformami. Konfigurace používá oficiální API Bluesky a Mastodon. Záznam o pokusu se ukládá před odesláním pod podmínkou aktuální verze souboru. Mastodon dostává také klíč idempotence.
- Po nejistém výsledku ověřte účet na platformě. Pokud příspěvek vznikl, uložte jeho URL. Jinak položku uzavřete v administraci. Workflow takovou položku automaticky neodešle znovu. Omezení uvedené v hlavičce `Retry-After` blokuje další pokusy do vypršení intervalu.

Workflow nevytváří veřejné artefakty se soukromými údaji. Produkční publikace vyžaduje vlastní přístupové údaje a soukromé úložiště. Ani jedno není nutné pro místní přípravu, export, testy nebo plánovanou kontrolu.

## Statistiky

Odkazy na lokalizované knižní detaily přidávají `utm_source`, `utm_medium`, `utm_campaign` a `utm_content`. Přehled vychází z importovaných výkazů a publikační evidence. Samotné UTM parametry návštěvnost neměří. Web kvůli modulu nepřidává měření ani sledovací skripty.

- Návštěvnost importujte jako CSV/TSV s `date`, `platform` (nebo `utm_source`) a `visits` (nebo `sessions`). Volitelně přidejte `clicks`, `impressions` a `engagements`.
- Pro prodeje použijte výkaz z Google Play Books Partner Center. Import rozpoznává např. `Transaction Date`, `Primary ISBN`, `Qty`, `Publisher Revenue` a `Currency of Publisher Revenue`. Vlastní přehled může použít sloupce `date,book_id,units,net_revenue,currency`. Datum převeďte na `YYYY-MM-DD`, pokud má export jiný formát. Výnosy se sčítají odděleně podle měny a ignorované sloupce se neukládají. Stejná dávka se nepočítá dvakrát. Importujte výkazy za nepřekrývající se období.

## Ověření

`npm test` ověřuje katalog, importy, všechny rozměry PNG, schvalování, kontrolu duplicit, evidenci, API adaptéry se simulovanými odpověďmi, soukromé úložiště a lokální rozhraní. `npm run build` sestaví stávající veřejný web.
