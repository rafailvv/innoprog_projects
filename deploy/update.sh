#!/usr/bin/env bash
# Two persistent slot names. The inactive slot must be empty before a release.
set -euo pipefail
cd "$(dirname "$0")/.."
export REVISION=${1:?full pushed SHA}
old=${2:?current live SHA}
[[ $REVISION =~ ^[a-f0-9]{40}$ && $old =~ ^[a-f0-9]{40}$ && $old != "$REVISION" ]]
exec 8<>/run/lock/innoprog/production-maintenance.lock
flock -w 900 8
git fetch -q origin main
[[ $(git rev-parse FETCH_HEAD) == "$REVISION" && $(git rev-parse HEAD) == "$REVISION" && -z $(git status --porcelain) ]]
git merge-base --is-ancestor "$old" "$REVISION"
host=projects.innoprog.ru
site=/etc/nginx/sites-enabled/$host
base=/opt/innoprog/data/projects
next=/etc/nginx/sites-available/projects.next
render() {
  cat deploy/http.conf
  sed "s/RELEASE_SHA/$1/g;s/SLOT_PORT/$2/g" deploy/https.conf
}
reload(){ sudo -n /usr/local/sbin/innoprog-nginx-safe-reload; }
probe(){ curl --max-time 8 -fsS "https://$host/$1"; }
revision(){ probe revision.txt | grep -Fxq "$1"; }
healthy(){
  [[ $(docker inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}} {{.State.Health.Status}} {{.Config.Image}}' "$1") == "$2 healthy innoprog-projects:$2" ]] || return 1
  if [[ $2 == "$REVISION" && ${INNOPROG_PREBUILT_DIGEST+x} ]]; then
    [[ $(docker inspect -f '{{.Image}}' "$1") == "$INNOPROG_PREBUILT_DIGEST" ]] || return 1
  fi
}
revision "$old"
blue=innoprog-projects
green=innoprog-projects-green
if render "$old" 18920 | sudo -n cmp -s - "$site"; then
  active=$blue; before=18920; target=$green; export SLOT_PORT=18921
elif render "$old" 18921 | sudo -n cmp -s - "$site"; then
  active=$green; before=18921; target=$blue; export SLOT_PORT=18920
else
  echo 'Unexpected Nginx configuration' >&2
  exit 1
fi
previous=$(docker inspect -f '{{.Id}}' "$active-web-1")
healthy "$previous" "$old"
[[ $(docker port "$previous" 8000/tcp) == "127.0.0.1:$before" ]]
[[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$previous") == "$PWD/deploy/compose.yml" ]]
compose(){ sudo -n env REVISION="$REVISION" SLOT_PORT="$SLOT_PORT" docker compose -p "$target" -f deploy/compose.yml "$@"; }
[[ -z $(compose ps -aq web) && -z $(ss -lntH "( sport = :$SLOT_PORT )") ]]
if [[ ${INNOPROG_PREBUILT_DIGEST+x} ]]; then
  digest=$INNOPROG_PREBUILT_DIGEST
  tag=innoprog-projects:$REVISION
  [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || { echo 'Invalid prebuilt image ID' >&2; exit 1; }
  metadata=$(docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}} {{index .Config.Labels "org.opencontainers.image.revision"}}' "$digest")
  [[ $metadata == "$digest linux/amd64 $REVISION" ]] || { echo 'Prebuilt image mismatch' >&2; exit 1; }
  existing=$(docker image ls --no-trunc --quiet "$tag")
  if [[ -z $existing ]]; then
    docker image tag "$digest" "$tag"
  elif [[ $existing != "$digest" ]]; then
    echo "Refusing to overwrite $tag" >&2
    exit 1
  fi
  [[ $(docker image inspect --format '{{.Id}}' "$tag") == "$digest" ]] || { echo 'Unexpected tagged image ID' >&2; exit 1; }
else
  compose build web
fi
compose run --rm --no-deps web python manage.py check --deploy --fail-level ERROR
if [[ ${3:-} == --catalog-0002 ]]; then
  compose run --rm --no-deps web python manage.py showmigrations lite | grep -Fx ' [ ] 0002_catalog_editing'
  compose run --rm --no-deps web python manage.py migrate lite 0002_catalog_editing --noinput
fi
if [[ ${3:-} == --examples-0003 ]]; then
  compose run --rm --no-deps web python manage.py showmigrations lite | grep -Fx ' [ ] 0003_projectexample'
  compose run --rm --no-deps web python manage.py migrate lite 0003_projectexample --noinput
fi
compose run --rm --no-deps web python manage.py migrate --check
switched=0
recover(){
  trap - EXIT
  if (( switched )); then
    render "$old" "$before" | sudo -n tee "$next" >/dev/null
    sudo -n mv -T "$next" "$site"
    reload
    sleep 5
    revision "$old"
    probe api/health/ >/dev/null
  fi
  compose stop web
  compose rm -f web
  exit 1
}
trap recover EXIT
compose up --wait --wait-timeout 120 -d --no-build web
id=$(compose ps -q web)
healthy "$id" "$REVISION"
curl -fsS --max-time 10 -H "Host: $host" -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$SLOT_PORT/api/health/" >/dev/null
if [[ ! -e $base/$REVISION ]]; then
  stage=$(sudo -n mktemp -d "$base/.stage-XXXXXXXX")
  sudo -n docker cp "$id:/www/." "$stage/"
  sudo -n test -s "$stage/index.html"
  # Preserve the preceding release's lazy chunks for tabs that are already open.
  sudo -n cp -an "$base/$old/assets/." "$stage/assets/"
  echo "$REVISION" | sudo -n tee "$stage/revision.txt" >/dev/null
  sudo -n chmod -R a+rX "$stage"
  sudo -n mv -T "$stage" "$base/$REVISION"
fi
sudo -n grep -Fxq "$REVISION" "$base/$REVISION/revision.txt"
render "$REVISION" "$SLOT_PORT" | sudo -n tee "$next" >/dev/null
sudo -n chmod 644 "$next"
switched=1
sudo -n mv -T "$next" "$site"
reload
for i in {1..30}; do revision "$REVISION" && break; sleep 1; done
revision "$REVISION"
probe api/health/ >/dev/null
asset=$(grep -oE 'assets/index-[a-zA-Z0-9_-]+\.js' "$base/$REVISION/index.html" | head -1)
# The platform injects browser diagnostics into HTML through sub_filter.
probe '' | grep -F "src=\"/$asset\"" >/dev/null
probe "$asset" | cmp - "$base/$REVISION/$asset"
[[ $(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' "https://$host/api/lite/profile/") == 401 ]]
sleep 10
revision "$REVISION"
healthy "$id" "$REVISION"
trap - EXIT
docker stop -t 45 "$previous"
docker rm "$previous"
echo "Public release $REVISION ready on $target"
