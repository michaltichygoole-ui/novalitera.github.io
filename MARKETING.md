# NOVALITERA Marketing Engine 1.0

Engine čte ověřený katalog knih a sérií, zachovává odkaz na originální vydání a podporuje češtinu, angličtinu, španělštinu, francouzštinu a ruštinu. Pole edice přebírá z katalogu, když je vyplněné. Interní data jsou v ignorované složce `.marketing/` nebo v samostatném soukromém repozitáři. GitHub Pages používají stávající veřejné sestavení.

## Instalace na Ubuntu

Po sloučení změn a aktualizaci místní větve `main` spusť ve složce tohoto projektu:

```bash
bash scripts/setup-marketing.sh
```

Instalátor zkontroluje Git, GitHub CLI, Node.js 22+ a npm. Chybějící balíčky nabídne nainstalovat z Ubuntu nebo přes Node.js 24 ze Snap Store. Použije platné přihlášení GitHub CLI nebo otevře standardní přihlášení v prohlížeči. Přihlášený účet potřebuje přístup ke čtení soukromého repozitáře a správu Actions Variables a Environment Secrets v tomto repozitáři. Instalátor nežádá další organizační oprávnění.

Nastaví požadované proměnné a potvrdí `MARKETING_ENABLED=false`. Případnou vlastní adresu webu zachová. Zkontroluje, že repozitář se stavem je soukromý, že má `marketing-state.json` na větvi `main` a že je soubor platný pro Engine. Soubor ze vzdáleného repozitáře pouze čte. Soukromá místní kopie pro editaci vznikne jen tehdy, když cesta dosud neexistuje. Místní úpravy se samy nesynchronizují se vzdáleným repozitářem.

Instalátor otevře stránky pro vytvoření výhradně chybějících přístupových údajů. V terminálu je zadáš skrytě a GitHub CLI je převezme přes standardní vstup přímo do Environment Secrets. Pokud jsou údaje uložené, ale ověření selže, nahraď příslušný údaj bezpečně přes `gh secret set NÁZEV --env marketing-live --repo michaltichygoole-ui/novalitera.github.io` a spusť instalaci znovu. Dříve sdílené nebo zneplatněné hodnoty nepoužívej.

Po nastavení spustí dvě samostatné kontroly identity a jeden vzdálený dry-run. Výstup ukáže odkazy na konkrétní běhy, jejich výsledek a nabídne spuštění místní administrace. Kontrola příznaku vypnutí, ověření účtů a dry-run neposílají veřejné příspěvky. Kontrola soukromého JSON souboru používá přihlášení GitHub CLI. Samotné právo vzdáleného přístupového údaje zapisovat do soukromého repozitáře se bez zápisu nezkouší.

Pokud instalátor odmítne stav, prohlédni obsah souboru v soukromém repozitáři. Musí to být JSON objekt s `version: 1`, `queue` a `imports`. Pro první instalaci použij ověřený soubor `marketing-state.json` se 100 koncepty. Pokud už soubor obsahuje publikační evidenci, zachovej ji při slučování.

## Lokální administrace

V kořeni projektu spusťte `npm ci` a `npm run marketing`. Použijte Node.js 22 nebo 24. Otevřete `http://127.0.0.1:4177/` na počítači, kde proces běží. Port mění `MARKETING_PORT`. Stav je v `.marketing/state.json` a vlastní cestu určuje `MARKETING_STATE`.

Importujte soubor `navrhy.json` z neveřejného balíčku v části **Nový materiál**. Obsahuje 20 návrhů pro každý jazyk, všechny ve stavu konceptu. Balíček má i samostatnou importovatelnou kopii stavu pro nové soukromé úložiště. V kalendáři upravte text a datum, zobrazte grafiku, zkontrolujte odkaz a schvalte vybrané položky. Schválení se vztahuje na konkrétní znění. Příspěvek vrácený do konceptů se schvaluje znovu.

Doporučená skladba v dodaných konceptech je 40 % satira, 20 % představování knih, 15 % úvodní tituly s ověřenou bezplatnou dostupností, 15 % otázky a 10 % informace o nakladatelství. Dostupnost zdarma se může lišit podle země. Slogany publikujeme jako samostatný text bez uvozovek. Skutečné ukázky mají vlastní označení a zdroj. Šest šablon používá originální logo a obálky, formáty 1080 × 1080, 1200 × 630 a 1080 × 1350 i původní exporty pro Stories a Pinterest. CSV a JSON import podporuje volitelná pole `template`, `hashtags`, `alt` a `textOnly`.

Přehled návštěvnosti vychází z importovaných měření a publikační evidence. CSV a JSON export obsahuje skutečně importované statistiky a zaznamenané publikace. Pro Pinterest a Instagram lze uložit PNG a text k ručnímu použití. Příspěvek pro Journal exportujte jako Markdown. RSS se aktualizuje po nasazení článku na web.

## Nastavení GitHub Actions

1. V tomto repozitáři vytvořte prostředí **Settings → Environments → marketing-live** a omezte ho na `main`. Pro ruční ověření účtů ponechte `MARKETING_ENABLED` prázdné nebo `false`.
2. Připravte soukromý repozitář pro neveřejný stav. Na jeho větvi `main` uložte soubor `marketing-state.json` v kořeni. Na prázdném repozitáři lze použít kopii z balíčku. Při dalších úpravách stáhněte aktuální verzi, spusťte administraci s `MARKETING_STATE` ukazující na tuto pracovní kopii a změny přeneste bez přepsání historie. Přepis existujícího stavu by vymazal evidenci publikací.
3. V **Settings → Secrets and variables → Actions → Variables** nastavte `MARKETING_STATE_REPO` jako `vlastník/repozitář`. Volitelné proměnné a jejich výchozí hodnoty jsou níže.
4. Výhradně do **Environment secrets** prostředí `marketing-live` přidejte `MARKETING_STATE_TOKEN` s oprávněním Contents read/write pouze pro soukromý repozitář. Pro Bluesky přidejte čerstvý `BLUESKY_APP_PASSWORD`. Pro Mastodon přidejte čerstvý `MASTODON_ACCESS_TOKEN` s právy k ověření účtu, příspěvkům a obrázkům. Klientský klíč a klientský secret adaptér za použití hotového Bearer tokenu nepotřebuje. Údaje sdílené v chatu nejdřív zneplatněte na platformách.
5. V **Actions → NOVALITERA Marketing Engine → Run workflow** na větvi `main` vyberte **verify-connection** a postupně ověřte oba kanály. Tento režim ověřuje identitu a nic nezveřejní. Výsledek loguje jen kanál a stav. Pro lokální ověření lze použít tlačítka v kalendáři a dodat stejné názvy nastavení jako neveřejné proměnné procesu.
6. Teprve po kontrole účtů a schválení příspěvků nastavte repozitářovou proměnnou `MARKETING_ENABLED` přesně na `true`. Ruční režim **publish** podporuje cílovou platformu a volitelné ID konkrétního příspěvku. Výchozí režim **dry-run** ověřuje grafiku a frontu bez síťového publikování. V Actions dry-run pracuje s veřejným katalogem, na místním počítači bere i schválené položky ze soukromé fronty.

| Volitelná proměnná | Výchozí hodnota |
|---|---|
| `BLUESKY_HANDLE` | `novalitera.bsky.social` |
| `BLUESKY_SERVICE` | `https://bsky.social` |
| `MASTODON_HANDLE` | `novalitera` |
| `MASTODON_BASE_URL` | `https://mastodon.social` |
| `MARKETING_SITE_URL` | stávající adresa na GitHub Pages |

Plánovaná úloha běží jednou denně. Po zapnutí zpracuje nejvýše jeden způsobilý příspěvek denně na platformu a střídá jazyky a tematické šablony. Termíny a denní limit vyhodnocuje v časovém pásmu Europe/Prague. U případné chyby zkontrolujte stav na platformě. Pokud příspěvek vznikl, doplňte jeho veřejnou URL. Pokud nevznikl, uzavřete položku v kalendáři. Nejednoznačně skončený pokus se automaticky neopakuje. Bluesky používá uložený klíč záznamu a před vytvořením zjišťuje, zda už záznam existuje. Mastodon používá klíč idempotence a limity oznámené instancí.

Testy spustíte přes `npm test`, dry-run přes `npm run marketing:plan` a web sestavíte příkazem `npm run build`.

## Publikování bez schvalování každé položky

Nastav v repozitáři proměnnou `MARKETING_REQUIRE_APPROVAL=false`, pokud má plán
pracovat přímo s koncepty pro Bluesky a Mastodon. Pořád platí datum publikace,
denní limit a ochrana proti duplicitám. Koncept zůstane ve frontě až do pokusu
o odeslání. Pokud jej před termínem nechceš použít, odstraň koncept v administraci
nebo změň datum. Pozastavené a nejednoznačně ukončené pokusy workflow
znovu automaticky neodešle. Ruční režim schvalování obnovíš smazáním proměnné
nebo nastavením na `true`.

`MARKETING_ENABLED` je samostatný vypínač skutečného publikování. Nastavení
povolení konceptů ho nezapíná. Místní dry-run pro frontu bez schvalování spustíš:

```bash
MARKETING_REQUIRE_APPROVAL=false npm run marketing:plan
```
