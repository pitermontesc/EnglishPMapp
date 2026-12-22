#!/bin/sh
# Builds the app for iPhone and installs it on the first iPhone connected to this Mac (by cable, or paired
# for Wi-Fi in Xcode → Devices and Simulators). Nothing is opened unless asked: OPEN=1 npm run iphone:install
# The first time, on the iPhone:
#   1. Plug it in and tap "Trust This Computer".
#   2. Settings → Privacy & Security → Developer Mode → on (the iPhone restarts).
#   3. After the first install: Settings → General → VPN & Device Management → your Apple ID → Trust.
# Needs Xcode 27 or newer (Capacitor 9) and your team selected in Signing & Capabilities (automatic signing
# adds the iPhone to your provisioning profile). With a free Personal Team the app stops opening after
# 7 days: run this again to renew it. Several iPhones connected? Pick one with IPHONE="<name or UDID>".
set -e
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
DERIVED=build/iphone/DerivedData
CONFIG="${CONFIG:-Release}"
BUNDLE_ID=com.pitermontes.dailyenglish
LIST=build/iphone/devices.json

# 1. Find the iPhone before spending a minute on the build.
mkdir -p build/iphone
xcrun devicectl list devices --json-output "$LIST" -q >/dev/null 2>&1 || true
# Prints "<CoreDevice id> <UDID> <developer mode> <name>" for the iPhone to use, or nothing.
FOUND=$(node -e '
  const fs = require("fs");
  let list = [];
  try { list = JSON.parse(fs.readFileSync(process.argv[1], "utf8")).result.devices || []; } catch (e) { /* no list */ }
  const want = process.env.IPHONE || "";
  const phones = list.map((d) => {
    const p = d.properties || {}, hw = p.hardware || {}, st = p.state || {}, cn = p.connection || {};
    const ohw = d.hardwareProperties || {}, odp = d.deviceProperties || {}, ocn = d.connectionProperties || {};
    return {
      id: d.identifier,
      udid: hw.udid || ohw.udid || "",
      name: st.name || odp.name || "iPhone",
      family: hw.productFamily || ohw.deviceType || "",
      real: (hw.fidelity || ohw.reality || "") !== "simulated",
      paired: (cn.pairingState || ocn.pairingState) === "paired",
      online: (cn.state || ocn.tunnelState || "") !== "unavailable",
      devMode: st.developerModeStatus || odp.developerModeStatus || "unknown",
    };
  }).filter((d) => d.family === "iPhone" && d.real && d.paired && d.online)
    .filter((d) => !want || d.name === want || d.udid === want || d.id === want);
  if (phones.length) { const d = phones[0]; console.log([d.id, d.udid, d.devMode, d.name].join(" ")); }
' "$LIST")

if [ -z "$FOUND" ]; then
  echo "No iPhone found${IPHONE:+ named \"$IPHONE\"}." >&2
  echo "Plug the iPhone in with a cable, unlock it, tap \"Trust This Computer\" if asked," >&2
  echo "turn on Settings → Privacy & Security → Developer Mode, and run this again." >&2
  echo "(Xcode → Window → Devices and Simulators shows whether this Mac sees it.)" >&2
  exit 1
fi
DEVICE_ID=$(echo "$FOUND" | cut -d' ' -f1)
UDID=$(echo "$FOUND" | cut -d' ' -f2)
DEV_MODE=$(echo "$FOUND" | cut -d' ' -f3)
NAME=$(echo "$FOUND" | cut -d' ' -f4-)
echo "Installing on $NAME ($UDID)"
if [ "$DEV_MODE" = "disabled" ]; then
  echo "Developer Mode is off on $NAME: Settings → Privacy & Security → Developer Mode → on, then run this again." >&2
  exit 1
fi

# 2. Build, signed for this iPhone.
npm run build
npx cap sync ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration "$CONFIG" \
  -destination "platform=iOS,id=$UDID" \
  -derivedDataPath "$DERIVED" -allowProvisioningUpdates -allowProvisioningDeviceRegistration -quiet build

# 3. Install (replaces the previous version and keeps its data).
APP="$DERIVED/Build/Products/$CONFIG-iphoneos/App.app"
if ! xcrun devicectl device install app --device "$DEVICE_ID" "$APP"; then
  echo "The install failed. Check that $NAME is unlocked, trusts this Mac and has Developer Mode on." >&2
  exit 1
fi
echo "Installed Daily English on $NAME"
echo "First time? On the iPhone: Settings → General → VPN & Device Management → your Apple ID → Trust."
# Opened only when asked for: OPEN=1 npm run iphone:install
if [ "${OPEN:-0}" = "1" ]; then xcrun devicectl device process launch --device "$DEVICE_ID" "$BUNDLE_ID"; fi
