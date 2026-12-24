#!/bin/bash
# Builds the BuzzerBox image for the SD card or the eMMC of a Raspberry Pi 4, Compute Module 4 or 5, in a container.
# Needs Docker (Linux or macOS) and, unless --skip-compile is given, Node.js to build the client and the server.
#
#   provisioning/image/build.sh [--skip-compile] [--vars <ansible-vars-file>]
#
# --skip-compile uses install/.assets/compilations as it is. --vars passes extra Ansible variables, e.g. ssh_authorized_keys
# (see provisioning/group_vars/all.yml). The image lands in provisioning/image/out/.
# A build with other extensions sets BUZZERBOX_EXTRA_PAYLOAD and BUZZERBOX_VERSION_SUFFIX as for an update bundle
# (scripts/create-update-bundle.sh): the payload's files go into the release, and the playbook runs its
# hooks/post-install.d/*.sh in the image (docs/extensions.md, "Builds with other extensions"). It may also name the
# image with BUZZERBOX_IMAGE_NAME, since its tree of this repository has changes and its commit says little.
# On an x86-64 machine, the arm64 chroot needs emulation first: docker run --privileged --rm tonistiigi/binfmt --install arm64

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPILATIONS_DIR="${ROOT_DIR}/install/.assets/compilations"
OUTPUT_DIR="${SCRIPT_DIR}/out"
BUILDER_IMAGE="buzzerbox-image-builder"

usage() {
  sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
  exit 1
}

COMPILE=true
VARS_FILE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --skip-compile) COMPILE=false ;;
    --vars) [ $# -ge 2 ] || usage; VARS_FILE="$(realpath "$2")"; shift ;;
    *) usage ;;
  esac
  shift
done
if [ -n "${VARS_FILE}" ] && [[ "${VARS_FILE}" != "${ROOT_DIR}/"* ]]; then
  echo "The vars file has to be inside the repository, which is all the container sees"
  exit 1
fi

if [ "${COMPILE}" = true ]; then
  sh "${ROOT_DIR}/scripts/create-installation-files.sh"
fi
VERSION="$(node -p "require('${ROOT_DIR}/version.json').version" 2> /dev/null \
  || sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "${ROOT_DIR}/version.json")${BUZZERBOX_VERSION_SUFFIX:-}"
# as the update helper checks it, since the release is installed to releases/<version>
if [[ ! "${VERSION}" =~ ^[A-Za-z0-9.+-]+$ ]]; then
  echo "Invalid version '${VERSION}': BUZZERBOX_VERSION_SUFFIX may only have letters, digits, '.', '+' and '-'"
  exit 1
fi
EXTRA_PAYLOAD="${BUZZERBOX_EXTRA_PAYLOAD:-}"
if [ -n "${EXTRA_PAYLOAD}" ]; then
  if [ ! -d "${EXTRA_PAYLOAD}" ]; then
    echo "BUZZERBOX_EXTRA_PAYLOAD is not a folder: ${EXTRA_PAYLOAD}"
    exit 1
  fi
  EXTRA_PAYLOAD="$(cd "${EXTRA_PAYLOAD}" && pwd)"
  # as in an update bundle: only files the core doesn't have, and no links
  if [ -n "$(find "${EXTRA_PAYLOAD}" -type l)" ]; then
    echo "BUZZERBOX_EXTRA_PAYLOAD has symbolic links, which a release must not have"
    exit 1
  fi
  for core in frontend backend; do
    if [ -e "${EXTRA_PAYLOAD}/${core}" ]; then
      echo "BUZZERBOX_EXTRA_PAYLOAD would replace the core's ${core}/"
      exit 1
    fi
  done
fi
COMMIT="$(git -C "${ROOT_DIR}" rev-parse --short HEAD)$(git -C "${ROOT_DIR}" diff --quiet HEAD -- . ':!install/.assets/compilations' || echo '-dirty')"
# the release keeps the plain version, which the update bundles compare with; the image name tells the commit
RELEASE_ARCHIVE="${OUTPUT_DIR}/buzzerbox-release-${VERSION}.tar.gz"
IMAGE_NAME="${BUZZERBOX_IMAGE_NAME:-buzzerbox-${VERSION}-${COMMIT}}"
if [[ ! "${IMAGE_NAME}" =~ ^[A-Za-z0-9._+-]+$ ]]; then
  echo "Invalid image name '${IMAGE_NAME}': BUZZERBOX_IMAGE_NAME may only have letters, digits, '.', '_', '+' and '-'"
  exit 1
fi

mkdir -p "${OUTPUT_DIR}"
export COPYFILE_DISABLE=1
TAR_OPTIONS=()
if tar --version | grep -q bsdtar; then
  TAR_OPTIONS=(--no-mac-metadata --no-xattrs)
fi
# the core and the extensions' payload side by side, as an update bundle unpacks them into releases/<version>
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "${STAGE_DIR}"' EXIT
cp -R "${COMPILATIONS_DIR}/frontend" "${COMPILATIONS_DIR}/backend" "${STAGE_DIR}/"
if [ -n "${EXTRA_PAYLOAD}" ]; then
  cp -R "${EXTRA_PAYLOAD}/." "${STAGE_DIR}/"
  if [ -d "${STAGE_DIR}/hooks/post-install.d" ]; then
    find "${STAGE_DIR}/hooks/post-install.d" -name '*.sh' -exec chmod 755 {} +
  fi
fi
tar ${TAR_OPTIONS[@]+"${TAR_OPTIONS[@]}"} -czf "${RELEASE_ARCHIVE}" -C "${STAGE_DIR}" .

docker build -t "${BUILDER_IMAGE}" "${SCRIPT_DIR}"
# the base image is cached in a volume, so it is only downloaded once
docker run --rm --privileged \
  -v "${ROOT_DIR}:/src" -v buzzerbox-image-cache:/cache -e CACHE_DIR=/cache -e "IMAGE_NAME=${IMAGE_NAME}" \
  "${BUILDER_IMAGE}" \
  /src/provisioning/image/build-image.sh "/src/${RELEASE_ARCHIVE#"${ROOT_DIR}/"}" /src/provisioning/image/out \
  ${VARS_FILE:+"/src/${VARS_FILE#"${ROOT_DIR}/"}"}
rm -f "${RELEASE_ARCHIVE}"
