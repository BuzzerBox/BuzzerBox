#!/bin/bash
# Applies the per-box settings from buzzerbox.txt on the boot partition: the WiFi access point of NetworkManager, its
# counterpart on Ethernet (for a notebook on a cable, without a router), the names the box answers to in both, the WiFi
# country, the WiFi antenna, the WiFi the wireless buzzers are given, whether the box has analog buzzers, the touch
# display and what the Compute Module needs of the board it sits on (its device tree on a CM5, the fan).
# buzzerbox-settings.service runs it on every boot, before NetworkManager starts, with --boot: only then does it restart
# the box for a change in config.txt (the antenna, a CM5's device tree, the fan, the touch display). Values that are
# missing or invalid fall back to the defaults in /etc/buzzerbox/settings.defaults, which the setup wrote
# (provisioning/group_vars/all.yml). Files are only written when something changed.

set -euo pipefail

BOOT=false
if [ "${1:-}" = "--boot" ]; then
  BOOT=true
fi

DEFAULTS_FILE="/etc/buzzerbox/settings.defaults"
SETTINGS_FILE="/boot/firmware/buzzerbox.txt"
CMDLINE_FILE="/boot/firmware/cmdline.txt"
CONFIG_FILE="/boot/firmware/config.txt"
CONNECTION_FILE="/etc/NetworkManager/system-connections/buzzerbox-ap.nmconnection"
ETHERNET_CONNECTION_FILE="/etc/NetworkManager/system-connections/buzzerbox-ethernet.nmconnection"
DNSMASQ_FILE="/etc/NetworkManager/dnsmasq-shared.d/buzzerbox.conf"
# not in dnsmasq-shared.d, where every file is read as configuration
HOSTS_FILE="/etc/buzzerbox/hosts"
WIRELESS_BUZZERS_FILE="/etc/buzzerbox/wireless-buzzers.conf"
# boxSettingsFile in config.json
BOX_SETTINGS_FILE="/etc/buzzerbox/box.conf"
KIOSK_FILE="/etc/buzzerbox/kiosk.conf"
# the settings that extensions declare, one file per extension (docs/extensions.md, "Box settings")
EXTENSION_SETTINGS_DIR="/etc/buzzerbox/settings.d"
# fixed, so that the connection files stay the same as long as the settings do
CONNECTION_UUID="6f1d6a52-8c3b-4a51-9a2e-1b8e0c5d2b77"
ETHERNET_CONNECTION_UUID="0b6c3f0e-5d7a-4e21-8f4b-3c9a2d1e7f58"
# the addresses devices get, in the /24 network of SERVER_IP_ADDRESS and of ETHERNET_IP_ADDRESS
DHCP_FIRST=50
DHCP_LAST=150

log() {
  echo "buzzerbox-settings: $*" >&2
}

declare -A settings
# the extensions' settings: the pattern of each one's value, and their keys in the order they were declared
declare -A extensionPatterns
EXTENSION_KEYS=()

# Reads KEY=value lines into settings. Comments, empty values and Windows line endings are fine. When validating, only
# keys that the defaults have are taken.
# file::string
# ?validate::boolean::false: whether to check the values (the defaults are trusted)
readSettings() {
  local file="$1" validate="${2:-false}" line key value
  while IFS= read -r line || [ -n "${line}" ]; do
    # split on the first "=" only: IFS='=' read would drop a trailing "=" of the value (e.g. of a passphrase)
    if [[ "${line}" != *=* ]]; then
      continue
    fi
    key="${line%%=*}"
    value="${line#*=}"
    key="${key//$'\r'/}"
    value="${value//$'\r'/}"
    # trim spaces around the key and the value
    key="${key#"${key%%[![:space:]]*}"}"
    key="${key%"${key##*[![:space:]]}"}"
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"
    if [ -z "${key}" ] || [[ "${key}" == \#* ]] || [ -z "${value}" ]; then
      continue
    fi
    if [ "${validate}" = "true" ] && [ -z "${settings[${key}]+set}" ]; then
      log "Ignoring the unknown setting ${key} in ${file}"
      continue
    fi
    if [ "${validate}" = "true" ] && ! isValid "${key}" "${value}"; then
      log "Ignoring the invalid value of ${key} in ${file}, using the default"
      continue
    fi
    settings["${key}"]="${value}"
  done < "${file}"
}

# Reads the settings the extensions declare in EXTENSION_SETTINGS_DIR/*.conf, which their install hooks put there: a
# line per setting with its key, its default and the pattern its value must match (a bash extended regular expression,
# anchored by the extension), separated by tabs; lines starting with # are comments. Their defaults go into settings,
# so readSettings takes them from buzzerbox.txt, checked against their patterns, and they go into box.conf, where the
# extensions read them. A key of the core's, or one declared before, is ignored, as is a setting whose default doesn't
# match its own pattern. The same rules are in install/.assets/scripts/buzzerbox-settings.sh.
readExtensionSettings() {
  local file key default pattern
  for file in "${EXTENSION_SETTINGS_DIR}"/*.conf; do
    [ -f "${file}" ] || continue
    while IFS=$'\t' read -r key default pattern || [ -n "${key}" ]; do
      key="${key//$'\r'/}"
      pattern="${pattern//$'\r'/}"
      if [ -z "${key}" ] || [[ "${key}" == \#* ]]; then
        continue
      fi
      if [[ ! "${key}" =~ ^[A-Z][A-Z0-9_]*$ ]] || [ -n "${settings[${key}]+set}" ] || [ "${key}" = EDIT_IN_MASTER ] \
        || [ -z "${pattern}" ] \
        || [[ ! "${default}" =~ ${pattern} ]]; then
        log "Ignoring the extension setting ${key} in ${file}"
        continue
      fi
      extensionPatterns["${key}"]="${pattern}"
      EXTENSION_KEYS+=("${key}")
      settings["${key}"]="${default}"
    done < "${file}"
  done
}

# The same rules are in install/.assets/scripts/buzzerbox-settings.sh and shared/helper/box-settings.helper.ts, which
# change the settings for the master; change them together.
# key::string
# value::string
# -> 0 if the value is valid for the key
isValid() {
  local key="$1" value="$2" octet='(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])'
  # count bytes, not characters
  local LC_ALL=C
  case "${key}" in
    MODES) [[ "${value}" =~ ^[A-Za-z0-9-]+([[:space:]]*,[[:space:]]*[A-Za-z0-9-]+)*$ ]] ;;
    WIFI_SSID) [ "${#value}" -ge 1 ] && [ "${#value}" -le 32 ] ;;
    WIFI_PASSPHRASE) [[ "${value}" =~ ^[[:print:]]{8,63}$ ]] ;;
    WIFI_COUNTRY_CODE) [[ "${value}" =~ ^[A-Za-z]{2}$ ]] ;;
    WIFI_CHANNEL) [[ "${value}" =~ ^([1-9]|1[0-3])$ ]] ;;
    WIFI_ANTENNA) [[ "${value,,}" =~ ^(internal|external)$ ]] ;;
    CARRIER_BOARD) [[ "${value,,}" =~ ^(cm4io|cm5io)$ ]] ;;
    ANALOG_BUZZERS) [[ "${value,,}" =~ ^(yes|no)$ ]] ;;
    SERVER_IP_ADDRESS|ETHERNET_IP_ADDRESS)
      [[ "${value}" =~ ^${octet}\.${octet}\.${octet}\.${octet}$ ]] || return 1
      local last="${value##*.}"
      [ "${last}" -ge 1 ] && [ "${last}" -le 254 ] && { [ "${last}" -lt "${DHCP_FIRST}" ] || [ "${last}" -gt "${DHCP_LAST}" ]; }
      ;;
    SERVER_HOSTNAMES) [[ "${value}" =~ ^[A-Za-z0-9.-]+([[:space:]]+[A-Za-z0-9.-]+)*$ ]] ;;
    TOUCH_DISPLAY) [[ "${value,,}" =~ ^(none|5inch|7inch|10inch)$ ]] ;;
    TOUCH_DISPLAY_ROTATION) [[ "${value}" =~ ^(0|90|180|270)$ ]] ;;
    SCREEN_MODE) [[ "${value,,}" == auto ]] || [[ "${value}" =~ ^[1-9][0-9]{2,3}x[1-9][0-9]{2,3}(@[1-9][0-9]{1,2}(\.[0-9]{1,3})?)?$ ]] ;;
    TOUCH_DISPLAY_SCALE) [[ "${value,,}" == auto ]] || [[ "${value}" =~ ^(1(\.[0-9]{1,2})?|2(\.[0-9]{1,2})?|3(\.0{1,2})?)$ ]] ;;
    # only read by the game server (MasterAccessHelper): 4 to 8 digits, or none
    MASTER_PIN) [[ "${value,,}" == none ]] || [[ "${value}" =~ ^[0-9]{4,8}$ ]] ;;
    # only read by the server, which lets the master change the settings (buzzerbox-settings)
    EDIT_IN_MASTER) [[ "${value,,}" =~ ^(true|false)$ ]] ;;
    # an extension's setting (readExtensionSettings)
    *) [ -n "${extensionPatterns[${key}]+set}" ] && [[ "${value}" =~ ${extensionPatterns[${key}]} ]] ;;
  esac
}

# Writes stdin to a file if that changes it.
# file::string
# mode::string
# -> 0 if the file was written
writeIfChanged() {
  local file="$1" mode="$2" content
  content="$(cat)"
  if [ -f "${file}" ] && [ "$(cat "${file}")" = "${content}" ]; then
    return 1
  fi
  mkdir -p "$(dirname "${file}")"
  printf '%s\n' "${content}" > "${file}.tmp"
  chmod "${mode}" "${file}.tmp"
  mv -f "${file}.tmp" "${file}"
  log "Wrote ${file}"
}

readSettings "${DEFAULTS_FILE}"
# defaults written before CARRIER_BOARD lack it: those boxes sit on the CM4 IO Board
if [ -z "${settings[CARRIER_BOARD]+set}" ]; then
  settings[CARRIER_BOARD]=cm4io
fi
readExtensionSettings
if [ -f "${SETTINGS_FILE}" ]; then
  readSettings "${SETTINGS_FILE}" true
else
  # so that there is a file to edit
  log "${SETTINGS_FILE} is missing, writing the defaults to it"
  cp "${DEFAULTS_FILE}" "${SETTINGS_FILE}"
fi
COUNTRY="${settings[WIFI_COUNTRY_CODE]^^}"
# Channels 12 and 13 are allowed in most countries, but not in these: the access point would not come up at all
CHANNEL="${settings[WIFI_CHANNEL]}"
case "${COUNTRY}" in
  US|CA|TW)
    if [ "${CHANNEL}" -gt 11 ]; then
      log "WiFi channel ${CHANNEL} is not allowed in ${COUNTRY}, using channel 11"
      CHANNEL=11
    fi
    ;;
esac
IP="${settings[SERVER_IP_ADDRESS]}"
SUBNET_PREFIX="${IP%.*}"

# nmcli writes the connection file itself (--offline), which takes care of escaping the SSID and the passphrase
CONNECTION="$(nmcli --offline connection add \
  connection.id BuzzerBox connection.uuid "${CONNECTION_UUID}" connection.autoconnect yes \
  type wifi ifname wlan0 \
  802-11-wireless.mode ap 802-11-wireless.ssid "${settings[WIFI_SSID]}" \
  802-11-wireless.band bg 802-11-wireless.channel "${CHANNEL}" \
  wifi-sec.key-mgmt wpa-psk wifi-sec.psk "${settings[WIFI_PASSPHRASE]}" \
  wifi-sec.proto rsn wifi-sec.pairwise ccmp wifi-sec.group ccmp wifi-sec.pmf disable \
  ipv4.method shared ipv4.addresses "${IP}/24" \
  ipv4.shared-dhcp-range "${SUBNET_PREFIX}.${DHCP_FIRST},${SUBNET_PREFIX}.${DHCP_LAST}" \
  ipv6.method disabled)"
writeIfChanged "${CONNECTION_FILE}" 600 <<< "${CONNECTION}" || true

# The same for a notebook on a cable: any wired interface (the built-in port, or a USB adapter, whose name differs from
# box to box) hands out addresses in its own /24 network. Both networks can't share one.
ETHERNET_IP="${settings[ETHERNET_IP_ADDRESS]}"
if [ "${ETHERNET_IP%.*}" = "${SUBNET_PREFIX}" ]; then
  log "ETHERNET_IP_ADDRESS ${ETHERNET_IP} is in the WiFi's network ${SUBNET_PREFIX}.0/24, using the default"
  ETHERNET_IP="$(grep -E '^ETHERNET_IP_ADDRESS=' "${DEFAULTS_FILE}" | cut -d= -f2)"
fi
ETHERNET_PREFIX="${ETHERNET_IP%.*}"
if [ "${ETHERNET_PREFIX}" = "${SUBNET_PREFIX}" ]; then
  log "The default ETHERNET_IP_ADDRESS ${ETHERNET_IP} is in the WiFi's network too, leaving Ethernet off"
  ETHERNET_IP=""
  if [ -f "${ETHERNET_CONNECTION_FILE}" ]; then
    rm -f "${ETHERNET_CONNECTION_FILE}"
    log "Removed ${ETHERNET_CONNECTION_FILE}"
  fi
else
  ETHERNET_CONNECTION="$(nmcli --offline connection add \
    connection.id "BuzzerBox Ethernet" connection.uuid "${ETHERNET_CONNECTION_UUID}" connection.autoconnect yes \
    type ethernet \
    ipv4.method shared ipv4.addresses "${ETHERNET_IP}/24" \
    ipv4.shared-dhcp-range "${ETHERNET_PREFIX}.${DHCP_FIRST},${ETHERNET_PREFIX}.${DHCP_LAST}" \
    ipv6.method disabled)"
  writeIfChanged "${ETHERNET_CONNECTION_FILE}" 600 <<< "${ETHERNET_CONNECTION}" || true
fi

# NetworkManager runs a dnsmasq for each shared connection, and all of them read dnsmasq-shared.d. So the hostnames
# have both addresses, and localise-queries answers each network with the address in it.
read -r -a HOSTNAMES <<< "${settings[SERVER_HOSTNAMES]}"
{
  echo "${IP}	${HOSTNAMES[*]}"
  if [ -n "${ETHERNET_IP}" ]; then
    echo "${ETHERNET_IP}	${HOSTNAMES[*]}"
  fi
} | writeIfChanged "${HOSTS_FILE}" 644 || true
printf 'addn-hosts=%s\nlocalise-queries\n' "${HOSTS_FILE}" | writeIfChanged "${DNSMASQ_FILE}" 644 || true

# The game server gives the wireless buzzers the WiFi when they are plugged into the box over USB
# (BuzzerProvisioningService). It runs as a member of dialout, for the serial ports, which may read the passphrase.
printf 'WIFI_SSID=%s\nWIFI_PASSPHRASE=%s\nSERVER_IP_ADDRESS=%s\n' "${settings[WIFI_SSID]}" "${settings[WIFI_PASSPHRASE]}" "${IP}" \
  | writeIfChanged "${WIRELESS_BUZZERS_FILE}" 640 || true
chgrp dialout "${WIRELESS_BUZZERS_FILE}"

# The game server's settings of this box (BoxSettingsService), which it reads when it starts. Defaults from before
# ANALOG_BUZZERS don't have it: such a box has its analog buzzers, as before.
ANALOG_BUZZERS="${settings[ANALOG_BUZZERS]:-yes}"
# MODES: which of the quiz ("buzzer") and the extensions' modes the box runs, the first one at the start; the game
# server and the extensions' services read it from here. Defaults from before it don't have it: such a box runs every
# mode of its build, as before.
MODES="${settings[MODES]:-}"
MODES="${MODES,,}"
MODES="${MODES//[[:space:]]/}"
# The extensions' settings follow as they are (or their defaults), for the extensions' servers and services.
{
  printf 'ANALOG_BUZZERS=%s\n' "${ANALOG_BUZZERS,,}"
  if [ -n "${MODES}" ]; then
    printf 'MODES=%s\n' "${MODES}"
  fi
  for key in "${EXTENSION_KEYS[@]}"; do
    printf '%s=%s\n' "${key}" "${settings[${key}]}"
  done
} | writeIfChanged "${BOX_SETTINGS_FILE}" 644 || true

# The box itself needs the hostnames too: the master stores media as full URLs on the host it was opened under (e.g.
# http://buzzer.box:4202/media/...), and the kiosk loads them. The box doesn't ask that dnsmasq, so they go into
# /etc/hosts, on the loopback address so that they work while the WiFi is down.
HOSTS_MARKER="# buzzerbox-settings"
{
  grep -v -F "${HOSTS_MARKER}" /etc/hosts
  echo "127.0.0.1	${HOSTNAMES[*]}	${HOSTS_MARKER}"
} | writeIfChanged /etc/hosts 644 || true

# The WiFi country: for this boot through iw, and for the next ones (before NetworkManager) on the kernel command line,
# as raspi-config does it
iw reg set "${COUNTRY}" || log "Could not set the WiFi country to ${COUNTRY}"
CMDLINE="$(cat "${CMDLINE_FILE}")"
# changed where it is, so that the order the playbook (roles/base) writes stays the same
if [[ " ${CMDLINE} " == *" cfg80211.ieee80211_regdom="* ]]; then
  NEW_CMDLINE="$(echo "${CMDLINE}" | sed -E "s/(^| )cfg80211\.ieee80211_regdom=[^ ]*/\1cfg80211.ieee80211_regdom=${COUNTRY}/g")"
else
  NEW_CMDLINE="${CMDLINE} cfg80211.ieee80211_regdom=${COUNTRY}"
fi
if [ "${NEW_CMDLINE}" != "${CMDLINE}" ]; then
  # FAT has no file modes
  echo "${NEW_CMDLINE}" > "${CMDLINE_FILE}.tmp"
  mv -f "${CMDLINE_FILE}.tmp" "${CMDLINE_FILE}"
  log "Set the WiFi country ${COUNTRY} on the kernel command line"
fi
# Raspberry Pi OS keeps WiFi blocked until a country is set. Unblocking it for this boot is not enough: systemd-rfkill
# restores the saved state when the WiFi chip shows up, and NetworkManager keeps its own switch, which it turns off
# while WiFi is blocked. So the saved states are cleared as well, as raspi-config does it.
rfkill unblock wifi || true
for state in /var/lib/systemd/rfkill/*:wlan; do
  if [ -f "${state}" ]; then
    echo 0 > "${state}"
  fi
done
NM_STATE=/var/lib/NetworkManager/NetworkManager.state
if [ -f "${NM_STATE}" ]; then
  sed -i 's/^WirelessEnabled=.*/WirelessEnabled=true/' "${NM_STATE}"
fi

# The kiosk (roles/kiosk) opens the master on the touch display under the first hostname, for the reason above, turns
# the display the way it is mounted and draws the master at a scale that suits the display. All Touch Displays 2 are
# 720x1280 or 1200x1920, so they would show the master as small as a desktop monitor does. "auto" aims at about 150
# pixels of the page per inch, like a tablet: the 10" one (~224 ppi) gets 1.5, the 7" one (~210 ppi) 1.25, and the 5"
# one (~294 ppi) 1.5 rather than 2, which would leave the master no room beside the on-screen keyboard.
# touchDisplay=1 tells the client that it runs on the box's display (KioskHelper), where a long press opens no menu.
SCALE="${settings[TOUCH_DISPLAY_SCALE],,}"
if [ "${SCALE}" = "auto" ]; then
  case "${settings[TOUCH_DISPLAY],,}" in
    7inch) SCALE=1.25 ;;
    5inch | 10inch) SCALE=1.5 ;;
    *) SCALE=1 ;;
  esac
fi
# The game screen gets SCREEN_MODE on whichever HDMI port has the TV (buzzerbox-kiosk-session). Defaults from before
# the setting don't have it, so the kiosk's own default applies then.
SCREEN_MODE="${settings[SCREEN_MODE]:-}"
printf 'MASTER_URL=http://%s/master/?touchDisplay=1\nTOUCH_DISPLAY_ROTATION=%s\nTOUCH_DISPLAY_SCALE=%s\nSCREEN_MODE=%s\n' \
  "${HOSTNAMES[0]}" "${settings[TOUCH_DISPLAY_ROTATION]}" "${SCALE}" "${SCREEN_MODE,,}" \
  | writeIfChanged "${KIOSK_FILE}" 644 || true

# Puts a block of lines into config.txt between markers, where the block was before (so that the file stays the same
# when the lines do), or removes the block if there are no lines.
# name::string: names the markers
# lines::string
# -> 0 if config.txt changed, 1 if it already had the lines, 2 if it could not be written
setConfigBlock() {
  local name="$1" lines="$2" config new
  config="$(cat "${CONFIG_FILE}")"
  new="$(BEGIN="# BEGIN BuzzerBox ${name} (buzzerbox-settings)" END="# END BuzzerBox ${name} (buzzerbox-settings)" \
    LINES="${lines}" awk '
      function block() { if (ENVIRON["LINES"] != "") { print ENVIRON["BEGIN"]; print ENVIRON["LINES"]; print ENVIRON["END"] } }
      $0 == ENVIRON["BEGIN"] { skip = 1; if (!done) block(); done = 1 }
      !skip { print }
      $0 == ENVIRON["END"] { skip = 0 }
      END { if (!done) block() }' <<< "${config}")"
  if [ "${new}" = "${config}" ]; then
    return 1
  fi
  # FAT has no file modes
  printf '%s\n' "${new}" > "${CONFIG_FILE}.tmp"
  mv -f "${CONFIG_FILE}.tmp" "${CONFIG_FILE}"
  sync
  # only if the file really says so now, or the box would restart over and over
  if [ "$(cat "${CONFIG_FILE}")" != "${new}" ]; then
    log "Could not write ${CONFIG_FILE}"
    return 2
  fi
}

# The firmware reads config.txt before Linux starts, so changes there only count after a restart. This is last, so that
# the other settings are written before.
RESTART_FOR=()
MODEL="$(tr -d '\0' < /proc/device-tree/model 2>/dev/null || true)"

IS_COMPUTE_MODULE=false
if [[ "${MODEL}" == *"Compute Module 4"* || "${MODEL}" == *"Compute Module 5"* ]]; then
  IS_COMPUTE_MODULE=true
fi
IS_CM5=false
if [[ "${MODEL}" == *"Compute Module 5"* ]]; then
  IS_CM5=true
fi
CARRIER="${settings[CARRIER_BOARD],,}"

# The antenna of a CM4 or CM5 is chosen in config.txt: dtparam=ant2 is the external one, and without it the internal
# one is used. So only the external antenna gets a block, under [cm4] and [cm5], which a Raspberry Pi 4 (no connector)
# skips.
ANTENNA="${settings[WIFI_ANTENNA],,}"
ANTENNA_LINES=""
if [ "${ANTENNA}" = "external" ]; then
  ANTENNA_LINES=$'[cm4]\ndtparam=ant2\n[cm5]\ndtparam=ant2\n[all]'
fi
if setConfigBlock antenna "${ANTENNA_LINES}"; then
  log "Set the ${ANTENNA} WiFi antenna in ${CONFIG_FILE}"
  if [ "${IS_COMPUTE_MODULE}" != "true" ]; then
    log "This box (${MODEL:-unknown model}) has no antenna connector, WIFI_ANTENNA only counts on a Compute Module"
  else
    RESTART_FOR+=("the new antenna")
  fi
fi

# A CM5 takes the device tree of the CM5 IO Board unless config.txt names another one. On the CM4 IO Board, that one
# puts the I2C of DISP1 (the touch display's) on the wrong pins, so a CM5 there needs the board's own device tree, which
# differs for a CM5 with eMMC and a CM5 Lite (no eMMC, it starts from the SD card). Only a CM5 can tell which it is, so
# the block is written on a CM5 only: on its first start, the CM5 still has the wrong device tree, and the box restarts
# once with the right one. A CM4 or a Raspberry Pi 4 skips the block ([cm5]) and leaves it as it is, so the same card
# starts on either.
if [ "${IS_CM5}" = "true" ]; then
  DEVICE_TREE_LINES=""
  if [ "${CARRIER}" = "cm4io" ]; then
    DEVICE_TREE="bcm2712-rpi-cm5-cm4io.dtb"
    if [[ "${MODEL}" == *"Compute Module 5 Lite"* ]]; then
      DEVICE_TREE="bcm2712-rpi-cm5l-cm4io.dtb"
    fi
    DEVICE_TREE_LINES=$'[cm5]\n'"device_tree=${DEVICE_TREE}"$'\n[all]'
  fi
  if setConfigBlock "device tree" "${DEVICE_TREE_LINES}"; then
    log "Set the device tree of the ${CARRIER} for this ${MODEL} in ${CONFIG_FILE}"
    RESTART_FOR+=("the device tree")
  fi
fi

# The CM4 IO Board's fan connector is driven by an EMC2301 on the I2C bus of DISP1 (i2c_csi_dsi, GPIO 44 and 45 on a
# CM4, 38 and 39 on a CM5 with the board's device tree): with its driver, the fan runs by the temperature (from 50 °C,
# at full speed from 70 °C) rather than at full speed all the time. Without a fan, the driver does no harm.
FAN_LINES=""
if [ "${CARRIER}" = "cm4io" ]; then
  FAN_LINES=$'[cm4]\ndtoverlay=i2c-fan,emc2301,i2c_csi_dsi\n[cm5]\ndtoverlay=i2c-fan,emc2301,i2c_csi_dsi\n[all]'
fi
if setConfigBlock fan "${FAN_LINES}"; then
  log "Set the fan of the ${CARRIER} in ${CONFIG_FILE}"
  if [ "${IS_COMPUTE_MODULE}" = "true" ]; then
    RESTART_FOR+=("the fan")
  fi
fi

# A Compute Module doesn't detect DSI displays, so the Touch Display 2 is named in config.txt. It goes on DISP1 (the
# 10" one needs its four lanes). The overlay leaves it portrait: the kiosk turns it.
case "${settings[TOUCH_DISPLAY],,}" in
  5inch) TOUCH_OVERLAY="vc4-kms-dsi-ili9881-5inch" ;;
  7inch) TOUCH_OVERLAY="vc4-kms-dsi-ili9881-7inch" ;;
  10inch) TOUCH_OVERLAY="vc4-kms-dsi-ili79600-10-1inch" ;;
  *) TOUCH_OVERLAY="" ;;
esac
if setConfigBlock "touch display" "${TOUCH_OVERLAY:+$'[all]\n'dtoverlay=${TOUCH_OVERLAY}}"; then
  log "Set the touch display ${settings[TOUCH_DISPLAY],,} in ${CONFIG_FILE}"
  RESTART_FOR+=("the touch display")
fi

if [ "${#RESTART_FOR[@]}" -gt 0 ]; then
  if [ "${BOOT}" != "true" ]; then
    log "${RESTART_FOR[*]} only count after the next restart"
  else
    log "Restarting the box for ${RESTART_FOR[*]}"
    systemctl --no-block reboot
  fi
fi
