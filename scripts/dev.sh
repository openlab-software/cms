#!/usr/bin/env bash
# Modo dev interativo (make dev): sobe o CMS com hot reload, mostra as portas e abre um menu.
# O watch roda em segundo plano; Ctrl+C dentro dos logs volta ao menu.
set -uo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_FILE=docker-compose.yml:docker-compose.dev.yml
WATCH_LOG=$(mktemp -t cms-watch.XXXXXX.log)
WATCH_PID=

B=$'\e[1m'; D=$'\e[2m'; C=$'\e[36m'; G=$'\e[32m'; Y=$'\e[33m'; R=$'\e[31m'; N=$'\e[0m'

label() {
  case $1 in
    4321) echo "Site" ;;            5173) echo "Admin" ;;
    8080) echo "BFF (API)" ;;       9001) echo "MinIO (console)" ;;
    9000) echo "MinIO (S3)" ;;      4010) echo "API de cursos (exemplo)" ;;
    8180) echo "Login (Keycloak)" ;; 8082) echo "DbGate (banco)" ;;
    8090) echo "Registro de plugins" ;; 5432) echo "Postgres" ;;
    *) echo "" ;;
  esac
}

ports() {
  echo; echo "${B}Containers e portas${N}"
  docker compose ps --format '{{.Service}}|{{.State}}|{{.Health}}{{range .Publishers}}{{if .PublishedPort}}|{{.PublishedPort}}{{end}}{{end}}' |
  while IFS='|' read -r svc state health rest; do
    local st="${G}●${N}"
    [[ $state != running ]] && st="${R}●${N}"
    [[ $state == running && -n $health && $health != healthy ]] && st="${Y}●${N}"
    local seen="" first=1
    for p in ${rest//|/ }; do
      [[ " $seen " == *" $p "* ]] && continue; seen+=" $p"
      local url="http://localhost:$p"; [[ $p == 5432 ]] && url="postgres://localhost:5432"
      if ((first)); then printf "  %s %-20s %-28s %s\n" "$st" "$svc" "${C}${url}${N}" "${D}$(label "$p")${N}"; first=0
      else printf "    %-20s %-28s %s\n" "" "${C}${url}${N}" "${D}$(label "$p")${N}"; fi
    done
    ((first)) && printf "  %s %s\n" "$st" "${D}$svc${N}"
  done
  echo "  ${D}${G}●${D} pronto  ${Y}●${D} iniciando  ${R}●${D} parado${N}"
}

pick_service() {
  mapfile -t svcs < <(docker compose config --services | sort)
  echo >&2
  local i=1; for s in "${svcs[@]}"; do printf "  ${C}%2d${N} %s\n" "$i" "$s" >&2; ((i++)); done
  read -rp "Serviço (número, Enter cancela): " n >&2
  [[ $n =~ ^[0-9]+$ ]] && ((n >= 1 && n <= ${#svcs[@]})) && echo "${svcs[n-1]}"
}

menu() {
  echo
  echo "${B}[l]${N} logs de todos  ${B}[s]${N} logs de um serviço  ${B}[w]${N} eventos do watch  ${B}[p]${N} portas"
  echo "${B}[r]${N} reiniciar serviço  ${B}[b]${N} rebuild de serviço  ${B}[q]${N} sair   ${D}(Ctrl+C nos logs volta aqui)${N}"
}

start_watch() {
  docker compose watch --no-up >"$WATCH_LOG" 2>&1 &
  WATCH_PID=$!
}

quit() {
  [[ -n $WATCH_PID ]] && kill "$WATCH_PID" 2>/dev/null && wait "$WATCH_PID" 2>/dev/null
  rm -f "$WATCH_LOG"
  echo
  read -rp "Parar os containers também? [s/N] " ok
  [[ $ok == s ]] && docker compose stop
  exit 0
}

# Ctrl+C mata só o comando em primeiro plano (logs); o script volta ao menu.
trap 'echo' INT

echo "${B}Subindo o CMS em modo dev...${N}"
docker compose up -d --build --wait --wait-timeout 300 || echo "${Y}Algum serviço não ficou pronto; veja as portas e os logs.${N}"
start_watch
ports
menu

while true; do
  read -rsn1 key || quit
  case $key in
    l) docker compose logs -f --tail=50 ;;
    s) s=$(pick_service); [[ -n $s ]] && docker compose logs -f --tail=100 "$s" ;;
    w) echo "${D}Eventos do watch (sincronizações e rebuilds):${N}"; tail -n 20 -f "$WATCH_LOG" ;;
    p) ports ;;
    r) s=$(pick_service); [[ -n $s ]] && docker compose restart "$s" ;;
    b) s=$(pick_service); [[ -n $s ]] && docker compose up -d --build --wait "$s" ;;
    q) quit ;;
    *) continue ;;
  esac
  kill -0 "$WATCH_PID" 2>/dev/null || { echo "${Y}O watch parou; religando.${N}"; start_watch; }
  menu
done
