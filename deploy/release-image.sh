# Sourced by bootstrap.sh and update.sh with errexit enabled.
validate_image_request() {
  if [[ ${INNOPROG_PREBUILT_DIGEST+x} ]]; then
    [[ $INNOPROG_PREBUILT_DIGEST =~ ^sha256:[0-9a-f]{64}$ && ${INNOPROG_ALLOW_LOCAL_BUILD:-0} == 0 ]] && return 0
  elif [[ ${INNOPROG_ALLOW_LOCAL_BUILD:-0} == 1 ]]; then
    return 0
  fi
  echo 'Provide INNOPROG_PREBUILT_DIGEST or explicitly authorize an emergency local build' >&2
  return 2
}

prepare_image() {
  local tag=innoprog-projects:$REVISION metadata existing built
  # Called only after checking HEAD, clean checkout and origin/main under lock.
  if [[ ! ${INNOPROG_PREBUILT_DIGEST+x} ]]; then
    [[ ${INNOPROG_ALLOW_LOCAL_BUILD:-0} == 1 ]] || return 2
    built=$(git archive --format=tar "$REVISION" | docker build --quiet \
      --platform linux/amd64 --build-arg "REVISION=$REVISION" -)
    [[ $built =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
    INNOPROG_PREBUILT_DIGEST=$(docker image inspect --format '{{.Id}}' "$built")
    [[ $INNOPROG_PREBUILT_DIGEST =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
  fi
  local digest=$INNOPROG_PREBUILT_DIGEST
  metadata=$(docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}} {{index .Config.Labels "org.opencontainers.image.revision"}}' "$digest")
  [[ $metadata == "$digest linux/amd64 $REVISION" ]] || { echo 'Release image mismatch' >&2; return 1; }
  existing=$(docker image ls --no-trunc --quiet "$tag")
  if [[ -z $existing ]]; then
    docker image tag "$digest" "$tag"
  elif [[ $existing != "$digest" ]]; then
    echo "Refusing to overwrite $tag" >&2
    return 1
  fi
  [[ $(docker image inspect --format '{{.Id}}' "$tag") == "$digest" ]] || { echo 'Unexpected tagged image ID' >&2; return 1; }
}
