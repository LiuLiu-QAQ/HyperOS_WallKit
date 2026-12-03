# Changelog

## v1.0.0 (1)
- Initial release of **HyperOS WallKit** for HyperOS 4 tablets.
- Read-only system wallpaper group integration (`/product/media/wallpaper/wallpaper_group`) without duplicating or modifying system files.
- Automatic `10_`+ numbering and Pinyin ASCII folder naming for custom wallpaper sets stored in `/data/adb/hyperos4_wallpaper_studio/wallpapers`.
- Adaptive HyperOS UI with collapsing large title, floating frosted-glass navigation, 16:10 tablet landscape layout, and About page with device/OS/metamodule detection.
- Dual-mode metamodule support: **NoMount** (live `nm module load` + silent cache clear) and **Hybrid Mount / Magic Mount-rs** (standard mount + reboot prompt).
- Clean uninstall via `uninstall.sh` with zero residue; in-place upgrades preserve custom wallpaper sets.
