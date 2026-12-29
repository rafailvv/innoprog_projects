#!/usr/bin/env bash
# Run update.sh in a separate shell per scenario so Bash errexit stays active.
set -euo pipefail
new=$(printf '%040d' 1)
live=$(printf '%040d' 2)
image=sha256:$(printf '%064d' 3)
other=sha256:$(printf '%064d' 4)

if [[ $# == 2 ]]; then
  scenario=$1
  tmp=$2
  log(){ echo "$*" >>"$tmp/events"; }
  unset INNOPROG_ALLOW_LOCAL_BUILD
  export INNOPROG_PREBUILT_DIGEST=$image
  case $scenario in
    local|wrong_head) unset INNOPROG_PREBUILT_DIGEST; export INNOPROG_ALLOW_LOCAL_BUILD=1 ;;
    absent) unset INNOPROG_PREBUILT_DIGEST ;;
    bad_flag) unset INNOPROG_PREBUILT_DIGEST; export INNOPROG_ALLOW_LOCAL_BUILD=true ;;
    both) export INNOPROG_ALLOW_LOCAL_BUILD=1 ;;
    empty) INNOPROG_PREBUILT_DIGEST='' ;;
    invalid) INNOPROG_PREBUILT_DIGEST=latest ;;
  esac
  flock(){ :; }
  ss(){ :; }
  sleep(){ :; }
  git(){
    if [[ $1 == rev-parse ]]; then
      if [[ $scenario == wrong_head ]]; then echo "$live"; else echo "$new"; fi
    fi
  }
  docker(){
    log "$@"
    case "$*" in
      "build --quiet --platform linux/amd64 --build-arg REVISION=$new -") cat >/dev/null; echo "$image" ;;
      'inspect -f {{.Id}} innoprog-projects-web-1') echo previous ;;
      *config_files*) echo "$PWD/deploy/compose.yml" ;;
      *Health.Status*previous) echo "$live healthy innoprog-projects:$live" ;;
      *Health.Status*candidate) echo "$new healthy innoprog-projects:$new" ;;
      'port previous 8000/tcp') echo 127.0.0.1:18920 ;;
      'image inspect --format {{.Id}} innoprog-projects:'"$new")
        if [[ $scenario == wrong_tag ]]; then echo "$other"; else echo "$image"; fi ;;
      'image inspect --format {{.Id}} '"$image") echo "$image" ;;
      'image inspect '*"$image")
        case $scenario in
          missing) return 1 ;;
          revision) echo "$image linux/amd64 $live" ;;
          platform) echo "$image linux/arm64 $new" ;;
          digest) echo "$other linux/amd64 $new" ;;
          *) echo "$image linux/amd64 $new" ;;
        esac ;;
      'image ls --no-trunc --quiet innoprog-projects:'"$new")
        case $scenario in
          conflict) echo "$other" ;;
          retry) echo "$image" ;;
          unavailable) return 1 ;;
        esac ;;
      "image tag $image innoprog-projects:$new"|'stop -t 45 previous'|'rm previous') ;;
      'inspect -f {{.Image}} candidate')
        if [[ $scenario == wrong_container ]]; then echo "$other"; else echo "$image"; fi ;;
      *) return 1 ;;
    esac
  }
  sudo(){
    shift
    case $1 in
      cmp) cat >/dev/null ;;
      env) shift 9; log "compose $*"; if [[ $* == 'ps -q web' ]]; then echo candidate; fi ;;
      grep) command "$@" ;;
      tee) cat >"$tmp/next" ;;
      chmod|mv) ;;
      */innoprog-nginx-safe-reload)
        if grep -q "$new" "$tmp/next"; then echo "$new" >"$tmp/current"; else echo "$live" >"$tmp/current"; fi
        log "reload $(cat "$tmp/current")" ;;
      *) return 1 ;;
    esac
  }
  curl(){
    case "${!#}" in
      */revision.txt) cat "$tmp/current" ;;
      */api/health/) ;;
      */api/lite/profile/) echo 401 ;;
      */assets/index-test.js) if [[ $scenario == rollback ]]; then echo broken; else echo bundle; fi ;;
      https://projects.innoprog.ru/) cat "$tmp/$new/index.html" ;;
      *) return 1 ;;
    esac
  }
  source "$tmp/update.sh" "$new" "$live"
  exit
fi

cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/$new/assets"
echo '<script src="/assets/index-test.js"></script>' >"$tmp/$new/index.html"
echo bundle >"$tmp/$new/assets/index-test.js"
echo "$new" >"$tmp/$new/revision.txt"
sed 's|/run/lock/innoprog/production-maintenance.lock|"$tmp/lock"|;s|^base=.*|base=$tmp|' deploy/update.sh >"$tmp/update.sh"
fail(){ echo "Failed: $scenario $*" >&2; cat "$tmp/output" "$tmp/events" >&2; exit 1; }
expect(){ grep -Fxq "$*" "$tmp/events" || fail "expected $*"; }
reject(){ if grep -Fq "$*" "$tmp/events"; then fail "unexpected $*"; fi; }
for scenario in absent bad_flag both wrong_head local prebuilt retry empty invalid missing revision platform digest conflict unavailable wrong_tag wrong_container rollback; do
  : >"$tmp/events"
  echo "$live" >"$tmp/current"
  result=0
  bash deploy/test-update.sh "$scenario" "$tmp" >"$tmp/output" 2>&1 || result=$?
  reject 'compose build web'
  if [[ $scenario == local ]]; then expect "build --quiet --platform linux/amd64 --build-arg REVISION=$new -"; else reject 'build --quiet'; fi
  case $scenario in
    local|prebuilt|retry)
      [[ $result == 0 && $(cat "$tmp/current") == "$new" ]] || fail
      expect 'compose run --rm --no-deps web python manage.py migrate --check'
      expect 'rm previous'
      if [[ $scenario != retry ]]; then expect "image tag $image innoprog-projects:$new"; else reject 'image tag'; fi ;;
    *)
      [[ $result != 0 && $(cat "$tmp/current") == "$live" ]] || fail
      reject 'stop -t 45 previous'
      case $scenario in
        rollback) expect "reload $new"; expect "reload $live"; expect 'compose rm -f web' ;;
        wrong_container) reject reload; expect 'compose rm -f web' ;;
        wrong_tag) reject 'compose run' ;;
        *) reject 'image tag'; reject 'compose run' ;;
      esac ;;
  esac
  echo "PASS $scenario"
done
