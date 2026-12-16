# HyperOS WallKit

<p align="center">
  <img src="./icon.png" width="128" alt="HyperOS WallKit">
</p>

<p align="center">
  <strong>English</strong> | <a href="./README_zh-CN.md">简体中文</a>
</p>

> Put your own dynamic wallpaper sets in the HyperOS 4 wallpaper picker, alongside the built-in groups.

HyperOS WallKit is a **KernelSU / APatch WebUI module for HyperOS 4 phones and tablets**. It brings wallpaper-set creation, ZIP import and export, previews, and metamodule mapping into one offline interface. Pick your images and name the set; the module handles numbering, configuration, staging, and picker refresh.

[![Version](https://img.shields.io/badge/version-1.1.0-3482ff?style=flat-square)](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/tag/v1.1.0)
[![Device](https://img.shields.io/badge/device-HyperOS%204%20Phone%20%26%20Tablet-0d9488?style=flat-square)](#compatibility)
[![Root](https://img.shields.io/badge/Root-KernelSU%20%2F%20APatch-6366f1?style=flat-square)](#installation)
[![License](https://img.shields.io/badge/license-GPL--3.0--only-blue?style=flat-square)](./LICENSE)

## Why Use It

- **No hand-built system folders.** Enter a title and select images. WallKit creates a valid `10_`-or-later folder, a Pinyin-safe directory name, `wallpaper_config.json`, and preview thumbnails.
- **Keep system and custom sets separate.** Built-in groups are read-only. Custom sets live under `/data/adb/hyperos_wallkit/wallpapers`, outside the original system directory and outside Gallery scanning.
- **Works on phones and tablets.** The WebUI adapts to the device form factor. Image selection and ZIP import warn when an image's aspect ratio does not match the device category.
- **Edit and back up after creation.** Add images, remove individual images, export a set as ZIP or JSON, or export all custom sets.
- **Clear install, upgrade, and removal paths.** Installation checks for a metamodule, in-place upgrades keep custom sets, and uninstall removes this module's rules, data, and logs.

## What Is in the WebUI

The interface has five pages:

| Page | What it does |
| --- | --- |
| **Wallpaper sets** | Lists built-in and custom sets, opens details, reapplies mappings, and refreshes the picker |
| **Create** | Sets the title and subtitle, toggles random order, selects and orders images, and creates a set |
| **Tools** | Imports ZIPs, exports all custom sets, clears preview thumbnails, and shows download results |
| **Logs** | Shows the latest 300 log lines and can refresh, export, or clear the runtime log |
| **About** | Shows the device, Android / OS version, module version, active metamodule, and authors |

## What's New in v1.1.0

The current recommended release is `v1.1.0` (`versionCode=2`). It builds on the tablet-focused `v1.0.0` with:

- **Phone and tablet support** across the module description, installer messages, and WebUI.
- **Three-category aspect-ratio checks**: phone portrait (`≤ 0.68`), universal (`0.68` to `1.25`), and tablet landscape (`≥ 1.25`), with badges in the pending list.
- **Import matched only**: when mismatched images are present, choose matched only, import all, or cancel. This works for new sets, adding images, and ZIP import.
- **In-place image editing**: add images or delete one image at a time from a custom set, keeping at least one. The configuration and mapping are updated automatically.
- **Export overwrite protection**: choose overwrite, save as a new timestamped file, or cancel when a ZIP or JSON already exists.
- **Feedback and compatibility**: progress and Toast messages render above dialogs; image decoding has an `Image` fallback, `.avif` is recognized, and author avatars are bundled for offline display.

See [CHANGELOG.md](./CHANGELOG.md) and the [v1.1.0 release](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/tag/v1.1.0) for details.

## Compatibility

| Item | Requirement |
| --- | --- |
| System | HyperOS 4, phone or tablet |
| Root / manager | KernelSU or APatch with module WebUI and ZIP flashing support |
| Metamodule | NoMount, Hybrid Mount, or Magic Mount-rs installed and enabled |
| Storage | Enough space under `/data` for originals and thumbnails |

> This module targets the HyperOS 4 wallpaper-group layout, not a generic Android wallpaper store. Behavior can vary by device, OS build, and metamodule implementation. Back up important data and know how to recover before installing.

### Metamodules and Applying Changes

| Metamodule | How WallKit uses it | How to apply a change |
| --- | --- | --- |
| **NoMount** | Loads the module's directory mapping with `nm module load` | Tap **Refresh Picker**; reboot if the set still does not appear |
| **Hybrid Mount / Magic Mount-rs** | Stages custom sets under the module's `system/product/.../wallpaper_group` directory | Reboot |

The installer looks for an enabled metamodule. For NoMount, its `nm` binary should be available as `bin/nm` in the metamodule directory. **Refresh Picker** reapplies the mapping and force-stops `com.android.thememanager`, `com.miui.miwallpaper`, and `com.android.settings` so they rescan wallpapers. The current live wallpaper may be interrupted briefly.

## Installation

1. Make sure KernelSU or APatch is installed and its module WebUI works.
2. Install and enable a supported metamodule. Confirm that the metamodule itself works first.
3. Download `HyperOS_WallKit_v1.1.0.zip` from [Releases](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/latest) and flash it in the module manager.
4. Reboot when prompted, then open the HyperOS WallKit WebUI.

SHA-256 of the current package:

```text
4FA7A608F44D056DF6C94768F82528BDBCD7A359591E6CCCD5BB8E8DD94C1F31
```

### In-Place Upgrade

Flash the new ZIP directly over the old version; **do not uninstall first**. The installer leaves `/data/adb/hyperos_wallkit/wallpapers` in place and copies sets that do not already exist from the legacy `/data/adb/hyperos4_wallpaper_studio/wallpapers` directory when present.

### Uninstall

Uninstall from the module manager and reboot. `uninstall.sh` removes this module's NoMount rules, `/data/adb/hyperos_wallkit`, and `/data/local/tmp/hyperos_wallkit.log*`.

## Usage

### Create a Set

1. Open **Create**, enter a title (required, up to 60 characters), and optionally a subtitle (up to 80 characters).
2. Enable **Random Order** if desired.
3. Select one or more images. You can add more, remove pending items, or change their order.
4. Check the type badges. If any image is marked incompatible, import matched images only, import all, or cancel.
5. Tap **Create Wallpaper Set**. Images are stored as high-quality JPEG with a maximum dimension of 4096 px; thumbnails and the config are generated automatically.
6. NoMount users: tap **Refresh Picker**. Standard-mount users: reboot when prompted.

### Manage a Set

- Tap a card to open its details, then tap a thumbnail for the fullscreen preview.
- For custom sets, add images, remove one image with its `×` button, delete the whole set, or export ZIP / JSON.
- Built-in system sets are read-only: preview only, with no edit, append, or delete action.
- **Apply Mapping** syncs the custom sets again. **Refresh Picker** does that and also clears the system wallpaper cache.

### Import a ZIP

The Tools page accepts ZIPs exported by WallKit, ZIPs containing `wallpaper_config.json`, and image-only ZIPs. The file limit is 300 MB; larger packages should be extracted and arranged manually.

A single set can keep its config and images at the archive root:

```text
my_wallpaper.zip
├── wallpaper_config.json
├── 1.jpg
└── 2.jpg
```

A multi-set archive uses one top-level folder per set:

```text
wallpaper_pack.zip
├── 10_ji_guang_ye_jing/
│   ├── wallpaper_config.json
│   ├── 1.jpg
│   └── 2.jpg
└── 11_hai_bian_ri_luo/
    ├── wallpaper_config.json
    └── 1.jpg
```

Image-only archives get a generated config. Import reuses or allocates valid `10_`-or-later names and avoids existing sets; it never overwrites them. JPG / JPEG, PNG, WebP, AVIF, GIF, and BMP are recognized as input. Stored images are always JPEG.

### Aspect-Ratio Guidance

The classification uses `width ÷ height`, not the display's physical resolution:

| Category | Aspect ratio | Examples |
| --- | --- | --- |
| Phone portrait | `≤ 0.68` | 9:16, 9:19.5 |
| Universal | Between `0.68` and `1.25` | 3:4, 1:1 |
| Tablet landscape | `≥ 1.25` | 16:10, 16:9 |

Phones are warned about tablet landscape images, tablets about phone portrait images, and universal images are treated as compatible. This is an import-time warning; **Import All** remains available.

## Data and Paths

| Purpose | Path |
| --- | --- |
| Built-in wallpaper groups (read-only) | `/product/media/wallpaper/wallpaper_group/` |
| Custom wallpaper sets | `/data/adb/hyperos_wallkit/wallpapers/` |
| Module WebUI and thumbnail cache | `/data/adb/modules/hyperos_wallkit/webroot/`, `webroot/cache/` |
| Exported ZIP / JSON / logs | `/sdcard/Download/` |
| Runtime log | `/data/local/tmp/hyperos_wallkit.log` (rotated file `.log.1`) |
| Legacy migration source | `/data/adb/hyperos4_wallpaper_studio/wallpapers/` |

A custom set looks like this:

```text
/data/adb/hyperos_wallkit/wallpapers/
└── 10_ji_guang_ye_jing/
    ├── wallpaper_config.json
    ├── 1.jpg
    └── 2.jpg
```

`wallpaper_config.json` stores the title, subtitle, random-order flag, image counts, and relative image paths. The WebUI and ZIP import/export run locally; no external server is required.

## FAQ

**A new set still does not appear after refreshing.**  
Check that the status area detects the metamodule, then use **Apply Mapping** and **Refresh Picker**. If it still does not appear, reboot and inspect **Logs** or `/data/local/tmp/hyperos_wallkit.log`.

**Does it work on both phones and tablets?**  
`v1.1.0` supports HyperOS 4 phones and tablets. The resolution check is only aspect-ratio guidance; actual display depends on the device, OS build, picker implementation, and wallpaper.

**Why is an image marked incompatible?**  
The module classifies images by aspect ratio. A phone importing a tablet landscape image, or a tablet importing a phone portrait image, gets a warning. Choose **Import Matched Only** to skip incompatible images.

**Will custom wallpapers show up in Gallery?**  
No. Originals are under `/data/adb/hyperos_wallkit/wallpapers`, outside `/sdcard` media scanning. Only preview thumbnails are generated in the module cache.

**What does Refresh Picker do?**  
It reapplies the mapping and force-stops ThemeManager, MiWallpaper, and Settings so they reload wallpaper information. The active live wallpaper can be interrupted briefly, and a confirmation is shown first.

**Will an in-place upgrade delete my sets?**  
No. Flash the new ZIP over the old one. Exporting a backup from the Tools page before upgrading is still a good precaution.

**Why did ZIP import fail?**  
Check that the file is under 300 MB, is a regular ZIP with recognizable images, and either contains `wallpaper_config.json` or at least one image. Details are written to the log.

**What are the main files?**  
`customize.sh` checks the metamodule and migrates legacy data; `apply_mapping.sh` stages and applies mappings; `service.sh` reapplies at boot; `refresh_picker.sh` refreshes the picker; `uninstall.sh` removes this module's data and rules; `webroot/` is the offline WebUI.

## Version History

| Version | Date | Highlights |
| --- | --- | --- |
| **v1.1.0** | 2026-12-04 | Phone/tablet support, three-category aspect-ratio checks, matched-only import, in-place editing, overwrite protection, top-layer feedback, offline avatars |
| **v1.0.0** | 2026-12-04 | First public release: tablet wallpaper-set management, read-only system sets, isolated storage, ZIP import/export, metamodule mapping and cleanup |

See [CHANGELOG.md](./CHANGELOG.md) and [GitHub Releases](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases).

## Download and Feedback

- Latest: [Releases](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/latest)
- v1.1.0: [HyperOS_WallKit_v1.1.0.zip](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/download/v1.1.0/HyperOS_WallKit_v1.1.0.zip)
- Issues: [GitHub Issues](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/issues)

## Authors and License

- [LiuLiu-QAQ](https://github.com/LiuLiu-QAQ)
- [NoxiousKoala1](https://github.com/NoxiousKoala1)

Licensed under [GPL-3.0-only](./LICENSE). The offline WebUI bundles [pinyin-pro](https://github.com/zh-lx/pinyin-pro) 3.29.5 (MIT) for Pinyin directory names, a pure JavaScript ZIP engine, and author avatars. No network connection is required for the UI.

## Disclaimer

This project requires root and uses a metamodule to change the mounted view of system wallpaper groups. Verify compatibility and back up important data before flashing. Use at your own risk.
