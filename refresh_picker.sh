#!/system/bin/sh

case "$0" in
    */*) MODDIR=${0%/*} ;;
    *) MODDIR=. ;;
esac
LOG="/data/local/tmp/hyperos4_wallpaper_studio.log"

if [ -f "$LOG" ] && [ "$(wc -c < "$LOG" 2>/dev/null || echo 0)" -gt 524288 ]; then
    mv -f "$LOG" "$LOG.1" 2>/dev/null || true
fi

{
    echo "== refresh wallpaper cache $(date '+%Y-%m-%d %H:%M:%S') =="

    rc=0
    if [ -x "$MODDIR/apply_mapping.sh" ]; then
        "$MODDIR/apply_mapping.sh"
        rc=$?
        echo "[refresh] apply_mapping exit=$rc"
    fi

    # Silently clear ThemeManager, MiWallpaper, and Settings in-memory wallpaper caches
    # without launching any external picker Activity.
    echo "[refresh] force-stop com.android.thememanager"
    am force-stop com.android.thememanager >/dev/null 2>&1
    echo "[refresh] force-stop thememanager exit=$?"

    echo "[refresh] force-stop com.miui.miwallpaper"
    am force-stop com.miui.miwallpaper >/dev/null 2>&1
    echo "[refresh] force-stop miwallpaper exit=$?"

    echo "[refresh] force-stop com.android.settings"
    am force-stop com.android.settings >/dev/null 2>&1
    echo "[refresh] force-stop settings exit=$?"

    exit "$rc"
} >> "$LOG" 2>&1
