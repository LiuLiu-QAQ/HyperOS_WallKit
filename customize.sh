#!/system/bin/sh

if ! type ui_print >/dev/null 2>&1; then
    ui_print() { echo "$1"; }
fi

ui_print "- 正在检查运行环境与元模块..."

NM_BIN=""
if [ -x "/data/adb/modules/nomount/bin/nm" ]; then
    NM_BIN="/data/adb/modules/nomount/bin/nm"
else
    for candidate in /data/adb/modules/*/bin/nm; do
        if [ -x "$candidate" ]; then
            NM_BIN="$candidate"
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

if [ -z "$NM_BIN" ] && [ -z "$META_NAME" ]; then
    ui_print " "
    ui_print "========================================"
    ui_print "! 未检测到已安装的元模块（Metamodule）！"
    ui_print "! 本模块需配合元模块使用："
    ui_print "!   - NoMount（推荐，支持免重启热更新）"
    ui_print "!   - Hybrid Mount / Magic Mount-rs（需重启生效）"
    ui_print "! 请先安装元模块后再刷入本模块。"
    ui_print "========================================"
    ui_print " "
    abort "! 安装中止：未安装元模块"
fi

if [ -n "$NM_BIN" ]; then
    ui_print "- 已检测到 NoMount 元模块（支持免重启实时映射）"
else
    ui_print "- 已检测到元模块：$META_NAME（标准挂载模式，增删壁纸集后需重启生效）"
fi

if [ ! -f "$MODPATH/webroot/index.html" ]; then
    ui_print "! 安装失败：未找到 webroot/index.html"
    abort "! 安装失败：未找到 webroot/index.html"
fi

for script in apply_mapping.sh service.sh refresh_picker.sh uninstall.sh; do
    if [ -f "$MODPATH/$script" ]; then
        if type set_perm >/dev/null 2>&1; then
            set_perm "$MODPATH/$script" 0 0 0755
        else
            chmod 0755 "$MODPATH/$script"
        fi
    fi
done

mkdir -p "$MODPATH/webroot/cache" 2>/dev/null
if type set_perm >/dev/null 2>&1; then
    set_perm "$MODPATH/webroot/cache" 0 0 0755
fi

CUSTOM_DIR="/data/adb/hyperos_wallkit/wallpapers"
LEGACY_DIR="/data/adb/hyperos4_wallpaper_studio/wallpapers"
mkdir -p "$CUSTOM_DIR" 2>/dev/null
chmod 0755 "/data/adb/hyperos_wallkit" "$CUSTOM_DIR" 2>/dev/null || true

# Auto-migrate existing custom wallpaper sets from legacy ID directory if present
if [ -d "$LEGACY_DIR" ]; then
    for old_group in "$LEGACY_DIR"/*; do
        [ -d "$old_group" ] || continue
        [ -f "$old_group/wallpaper_config.json" ] || continue
        gname="${old_group##*/}"
        if [ ! -d "$CUSTOM_DIR/$gname" ]; then
            cp -rf "$old_group" "$CUSTOM_DIR/$gname" 2>/dev/null || true
            ui_print "- 已自动迁移旧版自定义壁纸集：$gname"
        fi
    done
fi

# Pre-sync existing custom wallpaper sets into $MODPATH/system/product so both
# NoMount and standard metamodules (Hybrid Mount / Magic Mount-rs) keep them mounted on upgrade.
if [ -d "$CUSTOM_DIR" ]; then
    STAGE_DIR="$MODPATH/system/product/media/wallpaper/wallpaper_group"
    mkdir -p "$STAGE_DIR" 2>/dev/null
    chmod 0755 \
        "$MODPATH/system" \
        "$MODPATH/system/product" \
        "$MODPATH/system/product/media" \
        "$MODPATH/system/product/media/wallpaper" \
        "$STAGE_DIR" 2>/dev/null || true
    for group_dir in "$CUSTOM_DIR"/*; do
        [ -d "$group_dir" ] || continue
        [ -f "$group_dir/wallpaper_config.json" ] || continue
        group_name="${group_dir##*/}"
        cp -rf "$group_dir" "$STAGE_DIR/$group_name" 2>/dev/null || true
        chmod 0755 "$group_dir" "$STAGE_DIR/$group_name" 2>/dev/null || true
        chmod 0644 "$group_dir"/* "$STAGE_DIR/$group_name"/* 2>/dev/null || true
    done
    chcon -R u:object_r:system_file:s0 "$CUSTOM_DIR" "$STAGE_DIR" 2>/dev/null || true
fi

ui_print "- HyperOS WallKit（支持手机与平板）"
ui_print "- 自定义壁纸集存储于：$CUSTOM_DIR"
ui_print "- 覆盖升级将自动保留已有自定义壁纸集"
ui_print "- 安装完毕！"
