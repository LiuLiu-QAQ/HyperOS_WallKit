#!/system/bin/sh

MODDIR="/data/adb/modules/hyperos4_wallpaper_studio"
DATA_ROOT="/data/adb/hyperos4_wallpaper_studio"
LOG="/data/local/tmp/hyperos4_wallpaper_studio.log"
NM="/data/adb/modules/nomount/bin/nm"

if [ ! -x "$NM" ]; then
    for candidate in /data/adb/modules/*/bin/nm; do
        if [ -x "$candidate" ]; then
            NM="$candidate"
            break
        fi
    done
fi

# 1. Unload NoMount module & clean up ALL rules belonging to this module (including deleted)
if [ -x "$NM" ]; then
    "$NM" module unload "$MODDIR" >/dev/null 2>&1 || true
    "$NM" rule list 2>/dev/null | grep "hyperos4_wallpaper_studio" | while IFS= read -r line; do
        vpath="${line%% -> *}"
        [ -n "$vpath" ] && "$NM" rule del "$vpath" >/dev/null 2>&1 || true
    done
    "$NM" rule list 2>/dev/null | grep "/product/media/wallpaper/wallpaper_group/" | grep "(virtual dir)" | while IFS= read -r line; do
        vpath="${line%% (virtual dir)*}"
        [ -n "$vpath" ] && "$NM" rule del "$vpath" >/dev/null 2>&1 || true
    done
fi

# 2. Remove all custom wallpaper data & studio directory
rm -rf "$DATA_ROOT" 2>/dev/null || true

# 3. Remove log files (active and rotated)
rm -f "$LOG" "$LOG.1" 2>/dev/null || true
