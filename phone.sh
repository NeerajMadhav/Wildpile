#!/usr/bin/env bash
# Puts Wildpile on an Android phone, inside the free Termux app, so the phone can host without a computer.
# Paste this one line in Termux. Run it again to get the newest version:
#   curl -fsSL https://raw.githubusercontent.com/NeerajMadhav/Wildpile/main/phone.sh | bash
# It installs Node.js, downloads the finished game (nothing is built on the phone) and adds the command "wildpile".
set -euo pipefail

PACKAGE="${WILDPILE_PACKAGE:-https://github.com/NeerajMadhav/Wildpile/releases/latest/download/wildpile-phone.tgz}"
HOME_DIR="$HOME/wildpile"
fail() { printf '\n  %s\n\n' "$1" >&2; exit 1; }
trap 'fail "That did not work. Check the internet connection, then paste the line again."' ERR

[ -n "${PREFIX:-}" ] && command -v pkg >/dev/null || fail 'This is for the Termux app on Android. On a computer, see the README.'

echo '  Getting Wildpile ready. This takes a few minutes, only the first time...'
# Reads from nowhere, because the rest of this script is still arriving on the normal input.
if ! node -e 'process.exit(parseInt(process.versions.node) >= 24 ? 0 : 1)' 2>/dev/null; then
  # A fresh Termux is often too old for new programs, so it is updated first.
  pkg upgrade -y -o Dpkg::Options::=--force-confold </dev/null
  pkg install -y nodejs-lts </dev/null
fi

echo '  Downloading the game...'
rm -rf "$HOME_DIR.new"
mkdir -p "$HOME_DIR.new"
# Right after an update, GitHub can answer "not found" for a few minutes, so keep trying before giving up.
tries=0
until curl -fsSL "$PACKAGE" -o "$HOME_DIR.new/package.tgz" 2>/dev/null; do
  tries=$((tries + 1))
  [ "$tries" -lt "${WILDPILE_TRIES:-20}" ] || fail 'The download is not ready. Check the internet connection, or paste the line again in five minutes.'
  [ "$tries" -gt 1 ] || echo '  Not ready yet. Trying again for up to five minutes, please wait...'
  sleep "${WILDPILE_WAIT:-15}"
done
tar -xzf "$HOME_DIR.new/package.tgz" -C "$HOME_DIR.new"
[ -f "$HOME_DIR.new/server.js" ] || fail 'The download was not complete. Paste the line again.'
# Saved rooms move along, and the old version stays until the new one is complete.
[ -d "$HOME_DIR/.data" ] && mv "$HOME_DIR/.data" "$HOME_DIR.new/.data"
rm -rf "$HOME_DIR"
mv "$HOME_DIR.new" "$HOME_DIR"

cat > "$PREFIX/bin/wildpile" <<'LAUNCHER'
#!/usr/bin/env bash
# Starts Wildpile on this phone. Installed by phone.sh.
cd "$HOME/wildpile" || exit 1
printf '\n  Where are your friends?\n\n  [1] Here with me, on my hotspot or the same Wi-Fi\n  [2] Anywhere, over the internet\n\n  Type 1 or 2, then Enter: '
read -r choice
share=''
if [ "$choice" = 2 ]; then
  command -v cloudflared >/dev/null || pkg install -y cloudflared || exit 1
  share='--share'
fi
# Keeps the phone from pausing the game when the screen is off.
command -v termux-wake-lock >/dev/null && termux-wake-lock
trap 'command -v termux-wake-unlock >/dev/null && termux-wake-unlock' EXIT
printf '\n  Keep Termux open while you play. To stop: Ctrl, then C.\n'
node server.js --static --open $share
LAUNCHER
chmod +x "$PREFIX/bin/wildpile"

printf '\n  Ready! Type this to play, now and next time:\n\n    wildpile\n\n'
