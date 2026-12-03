#!/system/bin/sh

case "$0" in
    */*) MODDIR=${0%/*} ;;
    *) MODDIR=. ;;
esac
CUSTOM_DIR="/data/adb/hyperos4_wallpaper_studio/wallpapers"
LOG="/data/local/tmp/hyperos4_wallpaper_studio.log"

mkdir -p "$CUSTOM_DIR" 2>/dev/null
chmod 0755 "/data/adb/hyperos4_wallpaper_studio" "$CUSTOM_DIR" 2>/dev/null || true
if [ -f "$LOG" ] && [ "$(wc -c < "$LOG" 2>/dev/null || echo 0)" -gt 524288 ]; then
    mv -f "$LOG" "$LOG.1" 2>/dev/null || true
fi
echo "$(date '+%Y-%m-%d %H:%M:%S') [service] boot; running apply_mapping" >> "$LOG"

if [ -x "$MODDIR/apply_mapping.sh" ]; then
    "$MODDIR/apply_mapping.sh" >> "$LOG" 2>&1
fi
