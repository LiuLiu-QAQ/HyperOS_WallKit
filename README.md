# HyperOS WallKit

<p align="center">
  <strong>English</strong> | <a href="./README_zh-CN.md">简体中文</a>
</p>

> A dynamic wallpaper set manager for **HyperOS 4 Phones & Tablets** (KernelSU / APatch WebUI module), compatible with **NoMount**, **Hybrid Mount**, and **Magic Mount-rs** metamodules.

[![Version](https://img.shields.io/badge/version-1.1.0-3482ff?style=flat-square)](#)
[![Device](https://img.shields.io/badge/device-HyperOS%204-0d9488?style=flat-square)](#)
[![Root](https://img.shields.io/badge/Root-KernelSU%20%2F%20APatch-6366f1?style=flat-square)](#)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg?style=flat-square)](./LICENSE)

---

## Features

- **Read-Only System Integration**: Directly reads built-in wallpaper sets from `/product/media/wallpaper/wallpaper_group` without copying, duplicating, or modifying system files.
- **Automatic `10_`+ Numbering**: Custom wallpaper sets are automatically numbered starting from `10_` (`10_`, `11_`, `12_`…), keeping them cleanly isolated from the system's first 10 built-in slots. Chinese titles are automatically converted to ASCII Pinyin folder names (e.g., `极光夜景` → `10_ji_guang_ye_jing`).
- **Safe Isolated Storage**: Custom wallpaper sets are stored in `/data/adb/hyperos_wallkit/wallpapers` instead of `/sdcard`, preventing Android Gallery/MediaStore clutter or accidental deletion, and preserving all uploaded wallpapers across in-place module upgrades.
- **Adaptive Phone & Tablet UI + Resolution Check**: Features a HyperOS-style collapsing large title header, floating frosted-glass bottom navigation bar, automatic device form-factor detection (16:10 landscape layout on tablets, portrait layout on phones), and automatic wallpaper resolution orientation checks with a confirmation prompt when importing mismatched phone/tablet wallpapers.
- **Dual-Mode Metamodule Support**:
  - Automatically checks for an installed metamodule during flashing;
  - Works seamlessly with **NoMount**, **Hybrid Mount**, and **Magic Mount-rs**;
  - Automatically prompts to reboot when using boot-time metamodules.
- **ZIP Import / Export & Clean Uninstall**: Export individual or all custom wallpaper sets to ZIP/JSON, import ZIP packages, and cleanly remove all rules, data, and logs via `uninstall.sh` when uninstalling.

---

## Supported Metamodules

| Metamodule | Status | Mode | How Changes Apply |
|---|---|---|---|
| **NoMount** | Recommended | Native `nm module load` VFS injection | Tap **Apply Mapping** → **Refresh Picker** (silent cache clear), **no reboot required** |
| **Hybrid Mount** | Supported | Standard `system/product` mount | Syncs automatically; **reboot required** |
| **Magic Mount-rs** | Supported | Standard `system/product` mount | Syncs automatically; **reboot required** |

---

## Installation & Upgrade

### First-Time Installation
1. Make sure **KernelSU / APatch** (with WebUI support) and one of the supported **metamodules** above are installed.
2. Download `HyperOS_WallKit_v1.1.0.zip` from the **Releases** section.
3. Flash the module in your root manager and reboot, then open the module WebUI.

### Upgrade & Uninstall
- **In-Place Upgrade**: Flash the new ZIP directly over the existing module (do **not** uninstall first). All custom wallpaper sets in `/data/adb/hyperos_wallkit/wallpapers` are preserved automatically.
- **Clean Uninstall**: Uninstall the module in your root manager and reboot. `uninstall.sh` automatically unloads NoMount rules and deletes `/data/adb/hyperos_wallkit` and `/data/local/tmp/hyperos_wallkit.log*`, leaving zero residue.

---

## Key Paths

| Purpose | Path |
|---|---|
| Built-in System Wallpaper Groups (Read-Only) | `/product/media/wallpaper/wallpaper_group/` |
| Custom Wallpaper Sets Storage | `/data/adb/hyperos_wallkit/wallpapers/` |
| Exported ZIP / JSON / Logs | `/sdcard/Download/` |
| Runtime Log | `/data/local/tmp/hyperos_wallkit.log` |

---

## Authors

- **[LiuLiu-QAQ](https://github.com/LiuLiu-QAQ)**
- **[NoxiousKoala1](https://github.com/NoxiousKoala1)**

---

## License & Credits

- This project is licensed under the **[GNU General Public License v3.0 (GPL-3.0)](./LICENSE)**.
- Uses offline-bundled [pinyin-pro](https://github.com/zh-lx/pinyin-pro) 3.29.5 (MIT License) for Pinyin transliteration and a built-in pure-JavaScript ZIP engine (`webroot/zip.js`).
