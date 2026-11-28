#!/bin/bash
# Part of every update bundle (see scripts/create-update-bundle.sh). buzzerbox-update runs it as root after it unpacked
# the bundle into releases/<version> and switched current to it, before it restarts the server. It gets INSTALL_DIR and
# PREVIOUS_VERSION from the environment.
#
# It brings the update helper, the settings helper (with its sudo rule), the nginx site and the server service of this
# version onto the box, and then runs the hooks of the extensions this bundle was built with (post-install.d/*.sh, see
# docs/extensions.md). They stay when an update is rolled back, so they have to keep working with older versions.
#
# Two variables come from an update helper that knows them (this version's or later); an older helper runs this hook
# without them:
#   BUZZERBOX_CHECKS_NGINX=1   the helper checks nginx itself (nginx -t) and rolls the update back if nginx refuses it
#   BUZZERBOX_HOOK_REPORT      a file to write the names of the extensions' hooks that failed to, for the update's status

set -euo pipefail

HOOKS_DIR="$(cd "$(dirname "$0")" && pwd)"

# a new file instead of overwriting the old one, since the running helper still reads from it
sed "s|__INSTALL_DIR__|${INSTALL_DIR}|g" "${HOOKS_DIR}/buzzerbox-update.sh" > /usr/local/sbin/buzzerbox-update.new
chmod 755 /usr/local/sbin/buzzerbox-update.new
mv -f /usr/local/sbin/buzzerbox-update.new /usr/local/sbin/buzzerbox-update

# the service file says User=pi, but a box set up with another user (buzzerbox_user in provisioning/) keeps its own
SERVICE_FILE=/etc/systemd/system/buzzerbox-server.service
SERVER_USER="$(sed -n 's/^User=//p' "${SERVICE_FILE}" 2> /dev/null | head -n 1)"

# the master shows and changes the settings in buzzerbox.txt through it (only boxes with that file use it)
cp "${HOOKS_DIR}/buzzerbox-settings.sh" /usr/local/sbin/buzzerbox-settings.new
chmod 755 /usr/local/sbin/buzzerbox-settings.new
mv -f /usr/local/sbin/buzzerbox-settings.new /usr/local/sbin/buzzerbox-settings
SUDOERS_TMP="$(mktemp)"
sed "s|^pi ALL|${SERVER_USER:-pi} ALL|" "${HOOKS_DIR}/buzzerbox-settings.sudoers" > "${SUDOERS_TMP}"
# a broken file in sudoers.d would break sudo altogether, so it is checked first
if visudo -cf "${SUDOERS_TMP}" > /dev/null; then
  chmod 440 "${SUDOERS_TMP}"
  mv -f "${SUDOERS_TMP}" /etc/sudoers.d/buzzerbox-settings
else
  rm -f "${SUDOERS_TMP}"
  echo "post-install: the sudo rule of the settings helper is invalid, the master can't change the settings" >&2
fi

# the save games and media the master stores on the box (config.json: storage.boxPath), for boxes from before it
mkdir -p /var/lib/buzzerbox/storage
chown "${SERVER_USER:-pi}:" /var/lib/buzzerbox/storage

sed -e "s|__INSTALL_DIR__|${INSTALL_DIR}|g" -e "s|^User=.*|User=${SERVER_USER:-pi}|" "${HOOKS_DIR}/buzzerbox-server.service" \
  > "${SERVICE_FILE}"
systemctl daemon-reload

# the site with the include of the release's nginx/*.conf, for boxes set up before it; buzzerbox-update checks the
# whole configuration with nginx -t before it reloads nginx
NGINX_SITE=/etc/nginx/sites-available/default
NGINX_REFUSED=""
if [ -f "${HOOKS_DIR}/nginx-site.conf" ] && [ -d "$(dirname "${NGINX_SITE}")" ]; then
  if [ -f "${NGINX_SITE}" ]; then
    cp -p "${NGINX_SITE}" "${NGINX_SITE}.before-update"
  fi
  sed "s|__INSTALL_DIR__|${INSTALL_DIR}|g" "${HOOKS_DIR}/nginx-site.conf" > "${NGINX_SITE}.new"
  chmod 644 "${NGINX_SITE}.new"
  mv -f "${NGINX_SITE}.new" "${NGINX_SITE}"
  # An older update helper doesn't check nginx: with a broken nginx/*.conf of an extension, nginx would keep running
  # until the next boot and then not start at all, which takes the box's pages away. So the site goes back to the one
  # before, without this release's include, and the box stays reachable (without the extension's pages).
  if [ "${BUZZERBOX_CHECKS_NGINX:-}" != 1 ] && command -v nginx > /dev/null && ! nginx -t -q 2> /dev/null; then
    if [ -f "${NGINX_SITE}.before-update" ]; then
      mv -f "${NGINX_SITE}.before-update" "${NGINX_SITE}"
    fi
    NGINX_REFUSED=1
    echo "post-install: nginx refuses this version's configuration (an extension's nginx/*.conf), so the site before it stays" >&2
  fi
  rm -f "${NGINX_SITE}.before-update"
fi

# The extensions' hooks, in the order of their names, with the same environment. One that fails is logged and the
# others still run; the update goes on, as with this hook.
FAILED_HOOKS=""
for hook in "${HOOKS_DIR}/post-install.d/"*.sh; do
  [ -f "${hook}" ] || continue
  echo "post-install: running $(basename "${hook}")" >&2
  if ! INSTALL_DIR="${INSTALL_DIR}" PREVIOUS_VERSION="${PREVIOUS_VERSION}" bash "${hook}"; then
    echo "post-install: $(basename "${hook}") failed" >&2
    FAILED_HOOKS="${FAILED_HOOKS} $(basename "${hook}")"
  fi
done
if [ -n "${FAILED_HOOKS}" ] && [ -n "${BUZZERBOX_HOOK_REPORT:-}" ]; then
  printf '%s\n' "${FAILED_HOOKS# }" > "${BUZZERBOX_HOOK_REPORT}"
fi
if [ -n "${FAILED_HOOKS}" ] || [ -n "${NGINX_REFUSED}" ]; then
  exit 1
fi
