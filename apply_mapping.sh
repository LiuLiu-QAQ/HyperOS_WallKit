#!/system/bin/sh

case "$0" in
    */*) MODDIR=${0%/*} ;;
    *) MODDIR=. ;;
esac

CUSTOM_DIR="/data/adb/hyperos4_wallpaper_studio/wallpapers"
STAGE_DIR="$MODDIR/system/product/media/wallpaper/wallpaper_group"
ALT_STAGE_DIR="$MODDIR/product/media/wallpaper/wallpaper_group"
NM="/data/adb/modules/nomount/bin/nm"
LOG="/data/local/tmp/hyperos4_wallpaper_studio.log"

log() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') [mapping] $*" >> "$LOG"
}

fix_tree_perms() {
    base="$1"
    [ -d "$base" ] || return 0
    chmod 0755 "$base" 2>/dev/null || true
    for d in "$base"/*; do
        [ -d "$d" ] || continue
        chmod 0755 "$d" 2>/dev/null || true
        for f in "$d"/*; do
            if [ -d "$f" ]; then
                chmod 0755 "$f" 2>/dev/null || true
                for sub in "$f"/*; do
                    [ -f "$sub" ] && chmod 0644 "$sub" 2>/dev/null || true
                done
            elif [ -f "$f" ]; then
                chmod 0644 "$f" 2>/dev/null || true
            fi
        done
    done
    chcon -R u:object_r:system_file:s0 "$base" 2>/dev/null || true
}

if [ ! -x "$NM" ]; then
    NM=""
    for candidate in /data/adb/modules/*/bin/nm; do
        if [ -x "$candidate" ]; then
            NM="$candidate"
            break
        fi
    done
fi

META_NAME=""
for prop in /data/adb/modules/*/module.prop; do
    [ -f "$prop" ] || continue
    mod_dir="${prop%/*}"
    [ -f "$mod_dir/disable" ] && continue
    [ -f "$mod_dir/remove" ] && continue
    if grep -qE '^metamodule=(1|true)$' "$prop" 2>/dev/null; then
        META_NAME=$(grep -E '^name=' "$prop" 2>/dev/null | head -n 1 | cut -d'=' -f2-)
        [ -z "$META_NAME" ] && META_NAME="${mod_dir##*/}"
        break
    fi
done

umask 022
mkdir -p "$CUSTOM_DIR" 2>/dev/null
chmod 0755 "/data/adb/hyperos4_wallpaper_studio" "$CUSTOM_DIR" 2>/dev/null || true
if [ ! -d "$CUSTOM_DIR" ]; then
    log "custom folder missing: $CUSTOM_DIR"
    echo "Custom folder not found: $CUSTOM_DIR"
    exit 1
fi

if [ -z "$NM" ] && [ -z "$META_NAME" ]; then
    log "no metamodule found"
    echo "No metamodule found. Install NoMount, Hybrid Mount, or Magic Mount-rs."
    exit 1
fi

# Step 1: Unload ALL existing NoMount rules for this module (including zombie "(deleted)" rules!)
# Must run BEFORE deleting/rebuilding $STAGE_DIR.
if [ -n "$NM" ] && [ -x "$NM" ]; then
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

# Step 2: Fix permissions on source custom sets so files are world-readable (0644),
# preventing EACCES for non-root ThemeManager / MiWallpaper!
fix_tree_perms "$CUSTOM_DIR"

# Step 3: Stage custom wallpaper sets into $MODDIR/system/product/media/wallpaper/wallpaper_group
# Clean any stale top-level $MODDIR/product copy as well to avoid duplicate or symlink mismatch.
rm -rf "$STAGE_DIR" 2>/dev/null || true
if [ ! -L "$MODDIR/product" ] && [ -d "$ALT_STAGE_DIR" ]; then
    rm -rf "$ALT_STAGE_DIR" 2>/dev/null || true
fi
mkdir -p "$STAGE_DIR" 2>/dev/null

# Ensure parent directories inside $MODDIR/system and $MODDIR/product are 0755
chmod 0755 \
    "$MODDIR" \
    "$MODDIR/system" \
    "$MODDIR/system/product" \
    "$MODDIR/system/product/media" \
    "$MODDIR/system/product/media/wallpaper" \
    "$MODDIR/product" \
    "$MODDIR/product/media" \
    "$MODDIR/product/media/wallpaper" \
    "$STAGE_DIR" 2>/dev/null || true

found=0
for group_dir in "$CUSTOM_DIR"/*; do
    [ -d "$group_dir" ] || continue
    group_name="${group_dir##*/}"

    case "$group_name" in
        .*|__MACOSX) continue ;;
    esac

    if [ ! -f "$group_dir/wallpaper_config.json" ]; then
        log "skip $group_name: config missing"
        continue
    fi

    if cp -rf "$group_dir" "$STAGE_DIR/$group_name"; then
        found=$((found + 1))
        log "staged $group_name"
    else
        log "failed stage $group_name"
    fi
done

# Explicitly chmod 0755 dirs & 0644 files directly on $STAGE_DIR (never relies on symlink traversal)
fix_tree_perms "$STAGE_DIR"

# Step 4: Mode 1 — NoMount hot-injection via native `nm module load`
if [ -n "$NM" ] && [ -x "$NM" ]; then
    log "injecting via NoMount module load: $MODDIR ($found group(s))"
    if [ "$found" -gt 0 ]; then
        if "$NM" module load "$MODDIR"; then
            log "done; mode=nomount; loaded=$found"
            echo "NoMount: loaded $found group(s)."
            exit 0
        else
            log "nm module load failed"
            echo "NoMount: module load failed."
            exit 1
        fi
    else
        log "done; mode=nomount; loaded=0"
        echo "NoMount: loaded 0 group(s)."
        exit 0
    fi
fi

# Step 5: Mode 2 — Standard KernelSU metamodule (Hybrid Mount / Magic Mount-rs)
log "done; mode=metamodule; meta=$META_NAME; staged=$found"
echo "Metamodule ($META_NAME): staged $found group(s). Reboot to apply."
exit 0
