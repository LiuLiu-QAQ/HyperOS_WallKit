# Changelog

## v1.0.1 (2)
- Expanded official support to both **HyperOS 4 phones and tablets**; removed tablet-only labels across `module.prop`, WebUI, installer output, and documentation.
- Added automatic **wallpaper resolution orientation detection** when selecting images or importing ZIP packages: identifies phone (portrait), tablet (landscape), or square wallpapers, labels them in the pending list, and prompts with **Import Matched Only**, **Import All**, or **Cancel** when mismatched wallpapers are detected.
- Added direct **in-place wallpaper editing** for existing custom/imported wallpaper sets: add new images (with resolution mismatch check & matched-only filtering) or delete individual wallpapers directly from the detail sheet.
- Embedded author avatars locally (`webroot/avatars/`) so the About page displays avatars completely offline without requiring GitHub network access.

## v1.0.0 (1)
- Initial release of **HyperOS WallKit** for HyperOS 4 tablets.
- Read-only system wallpaper group integration (`/product/media/wallpaper/wallpaper_group`) without duplicating or modifying system files.
- Automatic `10_`+ numbering and Pinyin ASCII folder naming for custom wallpaper sets stored in `/data/adb/hyperos_wallkit/wallpapers`.
- Adaptive HyperOS UI with collapsing large title, floating frosted-glass navigation, 16:10 tablet landscape layout, and About page with device/OS/metamodule detection.
- Dual-mode metamodule support: **NoMount** (live `nm module load` + silent cache clear) and **Hybrid Mount / Magic Mount-rs** (standard mount + reboot prompt).
- Clean uninstall via `uninstall.sh` with zero residue; in-place upgrades preserve custom wallpaper sets.
