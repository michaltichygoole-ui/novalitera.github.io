# NOVALITERA Marketing Engine 1.0

Engine čte ověřený katalog knih a sérií, zachovává odkaz na originální vydání a podporuje češtinu, angličtinu, španělštinu, francouzštinu a ruštinu. Pole edice přebírá z katalogu, když je vyplněné. Interní data jsou v ignorované složce `.marketing/` nebo v samostatném soukromém repozitáři. GitHub Pages používají stávající veřejné sestavení.

## Instalace na Ubuntu

Po sloučení změn a aktualizaci místní větve `main` spusť ve složce tohoto projektu:

```bash
bash scripts/setup-marketing.sh
```

Instalátor zkontroluje Git, GitHub CLI, Node.js 22+ a npm. Chybějící balíčky nabídne nainstalovat z Ubuntu nebo přes Node.js 24 ze Snap Store. Použije platné přihlášení GitHub CLI nebo otevře standardní přihlášení v prohlížeči. Přihlášený účet potřebuje přístup ke čtení soukromého repozitáře a správu Actions Variables a Environment Secrets v tomto repozitáři. Instalátor nežádá další organizační oprávnění.

Nastaví požadované proměnné. Hodnotu `MARKETING_ENABLED` zachová. Případnou vlastní adresu webu zachová. Zkontroluje, že repozitář se stavem je soukromý, že má `marketing-state.json` na větvi `main` a že je soubor platný pro Engine. Soubor ze vzdáleného repozitáře pouze čte. Soukromá místní kopie pro editaci vznikne jen tehdy, když cesta dosud neexistuje. Místní úpravy se samy nesynchronizují se vzdáleným repozitářem.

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

## Facebook a Instagram

Engine umí publikovat přes oficiální Meta Graph API na **Facebook stránku** a na veřejný **profesionální účet Instagramu** připojený k této stránce. Osobní profily Facebooku nejsou cílem adaptéru. Propojení může vyžadovat nastavení aplikace, přístup ke stránce a schválení oprávnění podle účtu a režimu aplikace.

1. V aplikaci Meta přidej příslušné produkty a získej **Page Access Token** cílové Facebook stránky. Pro Facebook použij oprávnění `pages_manage_posts` a `pages_read_engagement`. Pro Instagram s Facebook Login potřebuješ také `instagram_basic` a `instagram_content_publish`. Při výběru stránky může být potřeba `pages_show_list`.
2. Přidej GitHub Actions proměnnou `META_PAGE_ID` s číselným ID Facebook stránky. Pro Instagram přidej `INSTAGRAM_USERNAME` s názvem účtu bez zavináče. Volitelná `META_GRAPH_VERSION` mění verzi podporovanou aplikací. Výchozí je `v27.0`.
3. Token ulož přímo do Environment Secrets prostředí `marketing-live` pod názvem `META_PAGE_ACCESS_TOKEN`.

   ```bash
   gh secret set META_PAGE_ACCESS_TOKEN --env marketing-live --repo michaltichygoole-ui/novalitera.github.io
   ```

4. Pro každý kanál zvlášť spusť `verify-connection`. Kontrola ověří identitu stránky a u Instagramu také propojený účet. Ověření identity samo neověřuje všechna publikační oprávnění a nic nezveřejní.

   ```bash
   gh workflow run marketing.yml --ref main -f mode=verify-connection -f platform=facebook
   gh workflow run marketing.yml --ref main -f mode=verify-connection -f platform=instagram
   ```

5. Přidej položky s platformou `facebook` nebo `instagram` do soukromé fronty. Teprve poté nastav `MARKETING_FACEBOOK_ENABLED=true` nebo `MARKETING_INSTAGRAM_ENABLED=true` pro účty, které chceš skutečně zapojit do denního plánu. Oba kanály respektují `MARKETING_ENABLED`, pravidlo schvalování, datum, publikační evidenci a denní limit.

Facebook zpracuje vlastní grafiku s alternativním textem nebo textový příspěvek. Instagram publikuje do feedu ověřenou obálku knihy. GitHub Pages pro něj generuje veřejné JPEGy v poměru 4:5 pod `assets/instagram/`, takže soukromá fronta ani návrhy nemusejí být veřejné. Instagram Stories, Reels a karusely tento adaptér nepokrývá. Odkazy v popisku Instagramu nejsou běžně klikatelné. Klikatelný odkaz na web lze nastavit v profilu.

## X a TikTok

Pro X a TikTok je v administraci připravený ruční export grafiky a textu. Automatické publikování na X závisí na podmínkách a tarifu vývojářského účtu. Engine proto žádné požadavky na X neposílá. Podmínky ověř v [ceníku X API](https://docs.x.com/x-api/getting-started/pricing).

TikTok Direct Post podléhá auditu aplikace a požadavkům na souhlas uživatele s konkrétním obsahem. Neauditované aplikace mají omezenou viditelnost. Proto je TikTok pro tento interní autonomní nástroj připravený jako ruční export. [Pravidla TikTok Content Posting API](https://developers.tiktok.com/doc/content-posting-api-guidelines/)

## Univerzální Engine 2.0

| Kanál | Způsob | Co zbývá před skutečným zapnutím |
|---|---|---|
| Bluesky, Mastodon | Stávající automatické texty a obrázky | Stávající účty používají dosavadní plán a pravidla. |
| Facebook, Instagram | Graph API pro stránku a připojený profesionální účet | Uložit Page Access Token, ověřit přes `--meta` a povolit vybraný kanál. |
| Telegram | Bot API pro text a fotky na veřejný kanál | BotFather, veřejný `@kanál` a bot jako administrátor s právem publikovat. |
| Threads | Oficiální Threads API, text, odkazy a permalink | Aplikace Meta s Threads API, token se `threads_basic` a `threads_content_publish`. Přístup pro jiné uživatele může vyžadovat App Review. |
| Tumblr | Oficiální REST API, NPF text a tagy | Zaregistrovaná aplikace, OAuth 2.0 uživatelský token s oprávněním `write` pro daný blog. |
| Pinterest | Vertikální PNG a text k ručnímu vložení | Pro API je potřeba vývojářská aplikace, schválený přístup a oprávnění k vytvoření Pinů na vybrané nástěnce. |
| Reddit | Text a odkaz k ručnímu použití | Vývojářská aplikace, schválený přístup podle aktuálních Data API podmínek, OAuth `submit` a pravidla cílového subredditu. |
| LinkedIn | Text a PNG pro ruční použití | Pro stránku je potřeba schválený Community Management přístup, role správce a `w_organization_social`. Osobní sdílení má jiné oprávnění. |
| YouTube | Text, UTM a PNG pro miniaturu | Video, OAuth `youtube.upload`, kvóta a audit projektu pro veřejné nahrávky, pokud ho YouTube vyžaduje. Engine nevytváří video. |
| TikTok | Text a materiály k ručnímu použití | Direct Post audit, souhlas autora s publikací a u některých médií ověření domény. |
| X | Text a PNG pro ruční použití | Aktivní vývojářský tarif, ověřené ceny a oprávnění k zápisu. Žádné placené požadavky Engine neodesílá. |

Nové adaptéry jsou otestované se simulovanými odpověďmi. Živé ověření identity
proveď po autorizaci. Dostupnost produktů a aktuální ceníky se řídí pravidly
platformy. Přímý přístup k části dokumentace byl při vývoji zablokován cloudovou
sítí. Výchozí verze Graph API vychází z
[oficiálního Meta SDK v27.0.0](https://github.com/meta/facebook-nodejs-business-sdk/releases/tag/v27.0.0).
Meta ID jsou `1409334285605655` a `17841462361385894`, Instagram účet je
`novalitera.books`. Volitelný `META_APP_ACCESS_TOKEN` v Environment Secrets
umožní ověřit oprávnění a známé datum expirace přes `debug_token`. Při ověření
nebo odesílání API upozorní na expiraci do sedmi dnů, pokud ji nahlásí. S pouhým
Page Access Tokenem lze ověřit identitu, plný rozsah oprávnění a dobu platnosti
ale nelze nezávisle potvrdit.

### Instalátor a ověření

```bash
bash scripts/setup-marketing.sh --status
bash scripts/setup-marketing.sh --meta
bash scripts/setup-marketing.sh --verify facebook
bash scripts/setup-marketing.sh --verify instagram
```

`--meta` nastaví veřejné identifikátory a skrytě si vyžádá Page Access Token
jen tehdy, když secret chybí. Pro výměnu již uloženého tokenu použij `--meta --rotate-token`. `--threads`, `--tumblr`, `--telegram` nastavují
volitelné adaptéry. `--all` nabídne všechny podporované doplňky. `--pinterest`
vysvětlí ruční export. `--verify` bez platformy ověří frontu a zapnuté kanály.
`--enable facebook` a analogické příkazy nejdřív ověří účet a soukromou frontu,
poté žádají o výslovný souhlas. `--disable facebook` kanál vypne. Žádný nový
režim nepřepisuje globální `MARKETING_ENABLED` ani stávající Secrets Bluesky a
Mastodonu. Nové kanály vyžadují schválení každého příspěvku i při volbě bez
schvalování pro Bluesky a Mastodon.

### Obsah a statistiky

Soubor `novalitera-2-koncepty.json` obsahuje 100 neschválených variant ve
formátu pro import v administraci. Drží se odděleně od zdrojového kódu a Pages.
Import přidává položky pomocí stabilních ID. Existující stav si před sloučením
stáhni do místní kopie a po kontrole přenes změnu do soukromého repozitáře bez
přepisování jeho historie. V administraci lze vybrané koncepty schválit hromadně
a pro každou jejich jazykovou a platformní variantu otevřít vlastní náhled.

Místní panel kanálů ukazuje konfiguraci procesu, poslední ověření, plánované
položky, historii, chyby a importované metriky. Pro vzdálené nastavení a jeho
ověření slouží `--status` a `--verify`. Podporované sociální metriky lze
importovat CSV sloupci `visits`, `clicks`, `impressions`, `engagements`,
`reactions` a `shares`. Google Search Console přijímá denní soubor s
`Date,Clicks,Impressions` nebo českými názvy těchto sloupců. Export Google Play
Books zůstává podporovaný. Přehled uvádí pouze importované metriky a zaznamenané
publikace. Z chybějících metrik se neodvozuje nulová návštěvnost.

Dokumentace poskytovatelů:
[Threads](https://developers.facebook.com/docs/threads/) ·
[Telegram](https://core.telegram.org/bots/api) ·
[Tumblr](https://www.tumblr.com/docs/en/api/v2) ·
[Pinterest](https://developers.pinterest.com/docs/api/v5/) ·
[Reddit](https://developers.reddit.com/docs/) ·
[LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api) ·
[YouTube](https://developers.google.com/youtube/v3/docs/videos/insert) ·
[TikTok](https://developers.tiktok.com/doc/content-posting-api-guidelines/) ·
[X](https://docs.x.com/x-api/getting-started/pricing)
