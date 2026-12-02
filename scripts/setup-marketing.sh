#!/usr/bin/env bash
# shellcheck shell=bash
set +x
set -euo pipefail
umask 077
unset GH_DEBUG BASH_XTRACEFD
export GH_PROMPT_DISABLED=1 GH_NO_UPDATE_NOTIFIER=1 GH_PAGER=cat

readonly PUBLIC_REPO=michaltichygoole-ui/novalitera.github.io
readonly STATE_REPO=michaltichygoole-ui/novalitera-marketing-state
readonly LIVE_ENV=marketing-live
readonly MIN_NODE=22
readonly WAIT_SECONDS=120
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

say() { printf '%s\n' "$*"; }
die() { say "$*" >&2; exit 1; }
ask() {
  local answer
  [[ -t 0 ]] || return 1
  printf '%s [a/N] ' "$1" > /dev/tty
  IFS= read -r answer < /dev/tty || return 1
  [[ $answer == [aAyY] || $answer == ano || $answer == yes ]]
}

dependencies() {
  local missing=() major
  command -v git >/dev/null || missing+=(git)
  command -v gh >/dev/null || missing+=(gh)
  command -v fc-match >/dev/null || missing+=(fontconfig fonts-dejavu-core)
  if (( ${#missing[@]} )); then
    ask "Nainstalovat chybějící balíčky z Ubuntu (${missing[*]})?" || die 'Chybí potřebné balíčky.'
    sudo apt-get update
    sudo apt-get install -y -- "${missing[@]}"
  fi
  if ! command -v node >/dev/null || ! command -v npm >/dev/null ||
      ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= $MIN_NODE ? 0 : 1)"; then
    ask 'Nainstalovat Node.js 24 a npm z oficiálního balíčku Node ve Snap Store?' ||
      die "Nainstaluj Node.js $MIN_NODE nebo novější s npm a spusť instalaci znovu."
    command -v snap >/dev/null || sudo apt-get install -y snapd
    if snap list node >/dev/null 2>&1; then
      sudo snap refresh node --channel=24/stable
    else
      sudo snap install node --classic --channel=24/stable
    fi
    export PATH="/snap/bin:$PATH"
    hash -r
  fi
  for major in git gh node npm; do command -v "$major" >/dev/null || die "Chybí $major."; done
  node -e "process.exit(Number(process.versions.node.split('.')[0]) >= $MIN_NODE ? 0 : 1)" ||
    die "Vyžadováno Node.js $MIN_NODE nebo novější."
}

github_login() {
  if ! gh api --hostname github.com user --jq '.login' >/dev/null 2>&1; then
    [[ -z ${GH_TOKEN:-}${GITHUB_TOKEN:-} ]] || die 'Aktuální token pro GitHub CLI není platný. Odeber ho z prostředí a použij přihlášení v prohlížeči.'
    say 'Přihlas se ke GitHubu standardním postupem v prohlížeči.'
    GH_PROMPT_DISABLED=0 gh auth login --hostname github.com --web --git-protocol https
  fi
}

repositories() {
  local visibility env_policy branch_policy
  gh api "repos/$PUBLIC_REPO" --jq .full_name >/dev/null || die 'Veřejný repozitář není dostupný.'
  visibility=$(gh api "repos/$STATE_REPO" --jq '[.private,.visibility] | @tsv') ||
    die 'Soukromý repozitář není dostupný pro přihlášený účet.'
  [[ $visibility == $'true\tprivate' ]] || die 'Datový repozitář musí být soukromý.'
  env_policy=$(gh api "repos/$PUBLIC_REPO/environments/$LIVE_ENV" --jq '[.deployment_branch_policy.custom_branch_policies,.deployment_branch_policy.protected_branches] | @tsv') ||
    die 'Prostředí marketing-live není dostupné.'
  branch_policy=$(gh api --paginate "repos/$PUBLIC_REPO/environments/$LIVE_ENV/deployment-branch-policies" \
    --jq '.branch_policies[] | [.name,.type] | @tsv') || die 'Pravidla větví nelze přečíst.'
  [[ $env_policy == $'true\tfalse' && $branch_policy == $'main\tbranch' ]] ||
    die 'Prostředí marketing-live musí povolovat pouze větev main.'
  gh api "repos/$PUBLIC_REPO/contents/scripts/setup-marketing.sh?ref=main" --jq .type >/dev/null ||
    die 'Nejdřív musí být Pull Request s instalátorem sloučený do main.'
}

prepare_state() {
  npm ci
  local original count
  original=$(gh api "repos/$STATE_REPO/contents/marketing-state.json?ref=main" \
    --jq 'select(.type == "file" and .encoding == "base64") | .content') ||
    die 'Soubor marketing-state.json na větvi main není dostupný.'
  [[ -n $original ]] || die 'GitHub nevrátil obsah marketing-state.json.'
  count=$(printf '%s' "$original" | base64 --decode | node "$(pwd)/marketing/validate-state.mjs") ||
    die 'Vzdálený stav nelze načíst.'
  say "Soukromá fronta ověřena ($count příspěvků)."
  local local_state=${MARKETING_STATE:-.marketing/state.json}
  if [[ ! -e $local_state && ! -L $local_state ]]; then
    mkdir -p -- "$(dirname -- "$local_state")"
    # noclobber preserves a file created concurrently.
    (set -o noclobber; printf '%s' "$original" | base64 --decode > "$local_state")
    say 'Lokální administrace má počáteční kopii soukromé fronty.'
  else
    node "$(pwd)/marketing/validate-state.mjs" "$local_state" >/dev/null ||
      die 'Existující lokální stav nelze načíst. Nastav MARKETING_STATE na jinou cestu.'
    say 'Existující lokální stav byl zachován.'
  fi
  unset original
}

set_variables() {
  local setting current key value method endpoint
  local variables
  variables=$(gh api --paginate "repos/$PUBLIC_REPO/actions/variables" --jq '.variables[] | [.name,.value] | @tsv') ||
    die 'Přihlášený účet potřebuje správu Actions Variables v cílovém veřejném repozitáři.'
  for setting in "$@"; do
    key=${setting%%=*}
    value=${setting#*=}
    current=$(awk -F '\t' -v key="$key" '$1==key { print $2 }' <<< "$variables")
    # Keep a configured custom domain. The other values target the requested accounts.
    if [[ $key == MARKETING_SITE_URL && -n $current ]]; then continue; fi
    [[ $current != "$value" ]] || continue
    method=POST
    endpoint="repos/$PUBLIC_REPO/actions/variables"
    if awk -F '\t' -v key="$key" '$1==key {found=1} END {exit !found}' <<< "$variables"; then
      method=PATCH
      endpoint+="/$key"
    fi
    gh api --method "$method" "$endpoint" -f "name=$key" -f "value=$value" >/dev/null
  done
}

configure_variables() {
  set_variables "MARKETING_STATE_REPO=$STATE_REPO" \
      'BLUESKY_HANDLE=novalitera.bsky.social' 'BLUESKY_SERVICE=https://bsky.social' \
      'MASTODON_HANDLE=novalitera' 'MASTODON_BASE_URL=https://mastodon.social' \
      'MARKETING_SITE_URL=https://michaltichygoole-ui.github.io/novalitera.github.io/'

}

store_secret() {
  local name=$1 url=$2 instructions=$3 entered_secret
  if grep -Fqx -- "$name" <<< "$known_secrets"; then
    say "$name už je v prostředí nastavený."
    return
  fi
  say "$instructions"
  say "$url"
  if [[ -n ${DISPLAY:-}${WAYLAND_DISPLAY:-} ]] && command -v xdg-open >/dev/null; then
    xdg-open "$url" >/dev/null 2>&1 &
  fi
  printf '%s (skrytý vstup): ' "$name" > /dev/tty
  IFS= read -r -s entered_secret < /dev/tty || die 'Zadávání bylo přerušeno.'
  printf '\n' > /dev/tty
  [[ -n $entered_secret ]] || die 'Prázdný přístupový údaj nebyl uložen.'
  if [[ $name == META_PAGE_ACCESS_TOKEN ]]; then
    command -v node >/dev/null || die 'Pro ověření Meta tokenu nainstaluj Node.js pomocí základní instalace.'
    local graph_version verified_secret
    graph_version=$(variable_value META_GRAPH_VERSION)
    verified_secret=$(printf '%s' "$entered_secret" |
      node marketing/meta-setup.mjs 1409334285605655 "$graph_version") ||
      die 'Přístupový údaj nebyl nahrazen. V Exploreru vyber správnou aplikaci a přístup ke stránce NOVALITERA.'
    entered_secret=$verified_secret
    unset verified_secret
  fi
  if ! printf '%s' "$entered_secret" | gh secret set "$name" --repo "$PUBLIC_REPO" --env "$LIVE_ENV"; then
    unset entered_secret
    die "Uložení $name se nezdařilo."
  fi
  unset entered_secret
}

configure_secrets() {
  local known_secrets
  known_secrets=$(gh api --paginate "repos/$PUBLIC_REPO/environments/$LIVE_ENV/secrets" --jq '.secrets[].name') ||
    die 'Přihlášený účet potřebuje správu Environment Secrets v marketing-live.'
  store_secret MARKETING_STATE_TOKEN https://github.com/settings/personal-access-tokens/new \
    'Vytvoř fine-grained token pouze pro novalitera-marketing-state s Contents: Read and write.'
  store_secret BLUESKY_APP_PASSWORD https://bsky.app/settings/app-passwords \
    'Vytvoř heslo aplikace pro novalitera.bsky.social. Oprávnění k soukromým zprávám není potřeba.'
  store_secret MASTODON_ACCESS_TOKEN https://mastodon.social/settings/applications \
    'Vytvoř aplikaci na mastodon.social a použij vlastní Access Token s read:accounts, write:media a write:statuses.'
}

run_check() {
  local mode=$1 platform=$2 marker run_id='' ticks
  marker="setup-$(date -u +%s)-$$-$RANDOM"
  gh workflow run marketing.yml --repo "$PUBLIC_REPO" --ref main \
    -f "mode=$mode" -f "platform=$platform" -f "setup_id=$marker" || return 1
  for ((ticks=0; ticks<WAIT_SECONDS; ticks+=4)); do
    run_id=$(gh api "repos/$PUBLIC_REPO/actions/workflows/marketing.yml/runs" \
      --jq ".workflow_runs[] | select(.display_title == \"Marketing $marker\" and .event == \"workflow_dispatch\" and .head_branch == \"main\") | .id") || return 1
    [[ -z $run_id ]] || break
    sleep 4
  done
  [[ $run_id =~ ^[0-9]+$ ]] || return 1
  say "Kontrola $mode / $platform na GitHubu https://github.com/$PUBLIC_REPO/actions/runs/$run_id"
  timeout 600 gh run watch "$run_id" --repo "$PUBLIC_REPO" --interval 5 --exit-status >/dev/null
}

main() {
  dependencies
  github_login
  repositories
  configure_variables
  prepare_state
  configure_secrets
  local bluesky='selhalo' mastodon='selhalo' dry='selhal'
  if run_check verify-connection bluesky; then bluesky='ověřeno'; fi
  if run_check verify-connection mastodon; then mastodon='ověřeno'; fi
  if run_check dry-run all && npm run marketing:plan; then dry='prošel'; fi
  say "Bluesky: $bluesky | Mastodon: $mastodon | dry-run: $dry"
  say 'Globální nastavení publikování bylo zachováno.'
  say "Lokální administrace: http://127.0.0.1:${MARKETING_PORT:-4177}/"
  if ask 'Spustit lokální administraci v tomto terminálu?'; then
    npm run marketing
  fi
  [[ $bluesky == ověřeno && $mastodon == ověřeno && $dry == prošel ]]
}

variable_value() {
  gh api --paginate "repos/$PUBLIC_REPO/actions/variables" --jq '.variables[] | [.name,.value] | @tsv' |
    awk -F '\t' -v key="$1" '$1==key { print $2 }'
}

channel_flag() {
  case "$1" in bluesky|mastodon|facebook|instagram|threads|telegram|tumblr) ;; *) die 'Neplatný kanál.' ;; esac
  printf 'MARKETING_%s_ENABLED' "${1^^}"
}

configure_channel() {
  local name=$1 known_secrets identifier key pattern secret url
  known_secrets=$(gh api --paginate "repos/$PUBLIC_REPO/environments/$LIVE_ENV/secrets" --jq '.secrets[].name')
  case "$name" in
    meta)
      if [[ ${2:-} == --rotate-token ]]; then
        known_secrets=$(awk '$0 != "META_PAGE_ACCESS_TOKEN"' <<< "$known_secrets")
      fi
      set_variables 'META_PAGE_ID=1409334285605655' 'INSTAGRAM_USERNAME=novalitera.books' 'META_INSTAGRAM_ID=17841462361385894'
      if [[ -z $(variable_value META_GRAPH_VERSION) ]]; then set_variables 'META_GRAPH_VERSION=v27.0'; fi
      store_secret META_PAGE_ACCESS_TOKEN https://developers.facebook.com/tools/explorer/ 'Vlož Page Access Token NOVALITERA nebo uživatelský token aplikace s přístupem k této stránce.'
      local channel
      for channel in facebook instagram; do run_check verify-connection "$channel" || return 1; done
      ;;
    threads|tumblr|telegram)
      case "$name" in
        threads) key=THREADS_USERNAME; pattern='^[a-zA-Z0-9._]+$'; secret=THREADS_ACCESS_TOKEN; url=https://developers.facebook.com/docs/threads/ ;;
        tumblr) key=TUMBLR_BLOG; pattern='^[a-z0-9][a-z0-9-]*\.tumblr\.com$'; secret=TUMBLR_ACCESS_TOKEN; url=https://www.tumblr.com/oauth/apps ;;
        telegram) key=TELEGRAM_CHANNEL; pattern='^@[a-zA-Z][a-zA-Z0-9_]{4,31}$'; secret=TELEGRAM_BOT_TOKEN; url=https://t.me/BotFather ;;
      esac
      identifier=$(variable_value "$key")
      if [[ -z $identifier ]]; then
        printf '%s: ' "$key" > /dev/tty
        read -r identifier < /dev/tty || die 'Nastavení přerušeno.'
        [[ $identifier =~ $pattern ]] || die 'Identifikátor účtu má neplatný formát.'
        set_variables "$key=$identifier"
      fi
      store_secret "$secret" "$url" 'Vlož přístupový údaj pro tento kanál.'
      run_check verify-connection "$name"
      ;;
    pinterest) say 'Pinterest používá ruční export. Podmínky připojení jsou v MARKETING.md.' ;;
  esac
}

if (( $# == 0 )); then
  main
else
  mode=$1
  channel=${2:-}
  case "$mode" in
    --status|--meta|--threads|--pinterest|--tumblr|--telegram|--all|--verify|--enable|--disable) ;;
    *) die 'Použij --status, --meta, --threads, --pinterest, --tumblr, --telegram, --all, --verify, --enable nebo --disable.' ;;
  esac
  command -v gh >/dev/null || die 'Nejdřív nainstaluj GitHub CLI nebo spusť základní instalaci.'
  github_login
  repositories
  case "$mode" in
    --status)
      for name in global bluesky mastodon facebook instagram threads tumblr telegram; do
        if [[ $name == global ]]; then key=MARKETING_ENABLED; else key=$(channel_flag "$name"); fi
        value=$(variable_value "$key")
        if [[ -z $value && ( $name == bluesky || $name == mastodon ) ]]; then value=true; fi
        say "$name: ${value:-false}"
      done
      say 'Nastavené názvy Environment Secrets:'
      gh api --paginate "repos/$PUBLIC_REPO/environments/$LIVE_ENV/secrets" --jq '.secrets[].name'
      ;;
    --meta)
      [[ -z $channel || $channel == --rotate-token ]] || die 'Použij --meta nebo --meta --rotate-token.'
      configure_channel meta "$channel"
      ;;
    --threads|--pinterest|--tumblr|--telegram) configure_channel "${mode#--}" ;;
    --all)
      configure_channel meta
      for name in threads tumblr telegram; do
        if ask "Nastavit také $name?"; then configure_channel "$name"; fi
      done
      configure_channel pinterest
      ;;
    --verify)
      if [[ -z $channel || $channel == all ]]; then
        run_check verify-state all
        run_check verify-connection all
      else
        channel_flag "$channel" >/dev/null
        run_check verify-connection "$channel"
      fi
      ;;
    --enable)
      key=$(channel_flag "$channel")
      run_check verify-connection "$channel" || die 'Připojení musí nejprve projít ověřením.'
      run_check verify-state all || die 'Soukromou frontu se nepodařilo ověřit.'
      ask "Zapnout pravidelné publikování pro $channel podle soukromé fronty?" || die 'Zapnutí zrušeno.'
      set_variables "$key=true"
      ;;
    --disable) key=$(channel_flag "$channel"); set_variables "$key=false" ;;
  esac
fi
