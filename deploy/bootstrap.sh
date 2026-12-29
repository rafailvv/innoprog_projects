#!/usr/bin/env bash
# First installation only. A rerun may complete TLS after DNS propagation.
set -euo pipefail
cd "$(dirname "$0")/.."
export REVISION=${1:?full pushed SHA} SLOT_PORT=18920
source deploy/release-image.sh
validate_image_request
exec 8<>/run/lock/innoprog/production-maintenance.lock
flock -w 900 8
checkout_status=$(git status --porcelain)
[[ $REVISION =~ ^[a-f0-9]{40}$ && $(git rev-parse HEAD) == "$REVISION" && -z $checkout_status ]] || exit 1
git fetch -q origin main
[[ $(git rev-parse FETCH_HEAD) == "$REVISION" ]] || exit 1
base=/opt/innoprog/data/projects
host=projects.innoprog.ru
site=/etc/nginx/sites-enabled/projects.innoprog.ru
release=$base/$REVISION
compose(){ sudo -n env REVISION="$REVISION" SLOT_PORT="$SLOT_PORT" docker compose -p innoprog-projects -f deploy/compose.yml "$@"; }
[[ ! -e $site ]] || sudo -n cmp -s deploy/http.conf "$site"
if [[ -z $(compose ps -aq web) ]]; then
  [[ -z $(ss -lntH '( sport = :18920 )') ]]
  sudo -n install -d -m 755 "$base"
  sudo -n install -d -m 750 -o 10001 -g 10001 "$base/media"
  prepare_image
  compose run --rm --no-deps web python manage.py check --deploy --fail-level ERROR
  compose run --rm --no-deps web python manage.py migrate --noinput
  compose up --wait --wait-timeout 120 -d --no-build web
fi
id=$(compose ps -q web)
[[ $(docker inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}} {{.State.Health.Status}}' "$id") == "$REVISION healthy" ]]
if [[ ${INNOPROG_PREBUILT_DIGEST+x} ]]; then
  [[ $(docker inspect -f '{{.Image}}' "$id") == "$INNOPROG_PREBUILT_DIGEST" ]]
fi
curl -fsS -H "Host: $host" http://127.0.0.1:18920/api/health/ -o /dev/null
if [[ ! -e $release ]]; then
  stage=$(sudo -n mktemp -d "$base/.stage-XXXXXXXX")
  sudo -n docker cp "$id:/www/." "$stage/"
  sudo -n test -s "$stage/index.html"
  echo "$REVISION"|sudo -n tee "$stage/revision.txt" >/dev/null
  sudo -n chmod -R a+rX "$stage"
  sudo -n mv -T "$stage" "$release"
fi
sudo -n install -d -m 755 /var/www/projects-acme
reload(){ sudo -n /usr/local/sbin/innoprog-nginx-safe-reload; }
if [[ ! -e $site ]];then
  sudo -n install -m 644 deploy/http.conf "$site"
  reload || { sudo -n rm "$site"; exit 1; }
fi
echo "Private release $REVISION ready"
[[ ${2:-} == --public ]] || exit 0
[[ $(dig +short A "$host") == 51.250.114.110 && -z $(dig +short AAAA "$host") ]]
sudo -n certbot certonly --non-interactive --webroot -w /var/www/projects-acme --keep-until-expiring -d "$host"
rollback(){ sudo -n install -m 644 deploy/http.conf "$site"; reload; }
trap rollback ERR
{ cat deploy/http.conf;sed "s/RELEASE_SHA/$REVISION/g;s/SLOT_PORT/$SLOT_PORT/g" deploy/https.conf; } |sudo -n tee "/etc/nginx/sites-available/projects.next" >/dev/null
sudo -n mv "/etc/nginx/sites-available/projects.next" "$site"
reload
curl -fsS "https://$host/revision.txt"|grep -Fx "$REVISION"
curl -fsS "https://$host/api/health/" -o /dev/null
curl -fsS "https://$host/" -o /dev/null
test "$(curl -sS -o /dev/null -w '%{http_code}' "https://$host/api/lite/profile/")" = 401
trap - ERR
echo "Public release $REVISION ready"
