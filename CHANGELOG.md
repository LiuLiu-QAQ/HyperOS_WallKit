# Changelog

## v1.1.0 (2)
- **Phones & Tablets Support**: Verified working on both HyperOS 4 phones and tablets; removed tablet-only restrictions across `module.prop`, WebUI, installer output, and documentation.
- **3-Tier Wallpaper Resolution Detection & Matched-Only Filtering**:
  - Automatically classifies images by aspect ratio (`width / height`): Phone Portrait (`<= 0.68`), Universal (`0.68 - 1.25`, such as `3:4` and `1:1`), and Tablet Landscape (`>= 1.25`).
  - Displays type badges in the pending list and prompts with **Import Matched Only**, **Import All**, or **Cancel** when mismatched orientations are detected during image selection or ZIP import.
- **In-Place Wallpaper Editing**: Added **Add Images** (with resolution check & matched-only filtering) and per-image delete (`×`) directly inside existing custom/imported wallpaper sets, automatically updating `wallpaper_config.json` and metamodule mappings.
- **Export Overwrite Confirmation & Floating Toast**:
  - Checks `/sdcard/Download` before exporting ZIP or JSON files and prompts with **Overwrite**, **Save as New** (with timestamp), or **Cancel** when a file with the same name already exists.
  - Added a top-layer floating toast and detail-sheet progress bar so export/edit feedback is always visible above modals.
- **Offline Embedded Author Avatars**: Bundled author avatars locally (`webroot/avatars/`) so the About page displays avatars cleanly without requiring GitHub network access.

## v1.0.0 (1)
- Initial release of **HyperOS WallKit** for HyperOS 4 tablets.
- Read-only system wallpaper group integration (`/product/media/wallpaper/wallpaper_group`) without duplicating or modifying system files.
- Automatic `10_`+ numbering and Pinyin ASCII folder naming for custom wallpaper sets stored in `/data/adb/hyperos_wallkit/wallpapers`.
- Adaptive HyperOS UI with collapsing large title, floating frosted-glass navigation, 16:10 tablet landscape layout, and About page with device/OS/metamodule detection.
- Dual-mode metamodule support: **NoMount** (live `nm module load` + silent cache clear) and **Hybrid Mount / Magic Mount-rs** (standard mount + reboot prompt).
- Clean uninstall via `uninstall.sh` with zero residue; in-place upgrades preserve custom wallpaper sets.
