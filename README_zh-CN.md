# HyperOS WallKit

<p align="center">
  <a href="./README.md">English</a> | <strong>简体中文</strong>
</p>

> HyperOS 4 平板壁纸集管理器（KernelSU / APatch WebUI 模块），适用于平板，支持 **NoMount** / **Hybrid Mount** / **Magic Mount-rs** 元模块。

[![Version](https://img.shields.io/badge/version-1.0.0-3482ff?style=flat-square)](#)
[![Target](https://img.shields.io/badge/device-HyperOS%20Tablet-0d9488?style=flat-square)](#)
[![Root](https://img.shields.io/badge/Root-KernelSU%20%2F%20APatch-6366f1?style=flat-square)](#)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg?style=flat-square)](./LICENSE)

---

## 核心特性

- **系统直读，零修改、零重复写入**：直接只读扫描 `/product/media/wallpaper/wallpaper_group` 中的系统自带壁纸组并展示，保护系统原生壁纸不被误删或改写。
- **自定义壁纸集自动从 `10_` 递增**：自定义目录统一以 `10_`、`11_`、`12_`……递增编号，中文标题自动转拼音作为 ASCII 目录名（如 `极光夜景` → `10_ji_guang_ye_jing`），与系统前 10 个自带编号彻底隔离。
- **独立安全存储，不污染相册**：自定义壁纸集保存在 `/data/adb/hyperos4_wallpaper_studio/wallpapers`，不放到 `/sdcard` 下，避免被系统相册扫描或误删，且覆盖升级模块时自动保留所有已上传壁纸。
- **多形态自适应 UI**：HyperOS 风格折叠大标题 + 悬浮毛玻璃底栏，自动识别平板 / 手机分辨率与机型——平板端以 **16:10 横屏主体**展示壁纸封面与详情网格。
- **多端元模块双模式适配**：
  - 安装时自动检测是否已安装元模块；
  - 支持 **NoMount**、**Hybrid Mount**、**Magic Mount-rs** 等主流 KernelSU 元模块；
  - 对需要重启生效的元模块自动弹出「重启并应用 / 稍后手动重启」提示。
- **完整导入导出与无残留卸载**：支持单集 / 全部自定义壁纸集 ZIP 导出、JSON 导出、ZIP 导入，卸载模块时通过 `uninstall.sh` 自动清理全部规则、数据与日志，不留任何残留。

---

## 支持的元模块

| 元模块 | 适配状态 | 工作模式 | 生效方式 |
|---|---|---|---|
| **NoMount** | 推荐支持 | `nm module load` 动态 VFS 注入 | 增删壁纸集后点击「应用映射」→「刷新选择器」**免重启生效** |
| **Hybrid Mount** | 已适配 | 标准 `system/product` 目录挂载 | 同步后**重启设备生效** |
| **Magic Mount-rs** | 已适配 | 标准 `system/product` 目录挂载 | 同步后**重启设备生效** |

---

## 安装与升级

### 首次安装
1. 确保设备已安装 **KernelSU / APatch**（支持模块 WebUI）及上述任意一款**元模块**。
2. 前往本仓库右侧 **Releases** 下载 `HyperOS_WallKit_v1.0.zip`。
3. 在管理器中刷入模块并重启，重启后打开模块 WebUI 即可使用。

### 覆盖升级与彻底卸载
- **升级**：直接覆盖刷入新版本 ZIP 即可（无需先卸载），已上传的自定义壁纸集会自动保留。
- **卸载**：在管理器中点击卸载并重启，`uninstall.sh` 会自动卸载 NoMount 规则并删除 `/data/adb/hyperos4_wallpaper_studio` 与 `/data/local/tmp/hyperos4_wallpaper_studio.log*`，不留残留。

---

## 关键路径说明

| 项目 | 路径 |
|---|---|
| 系统自带壁纸组（只读直读） | `/product/media/wallpaper/wallpaper_group/` |
| 自定义壁纸集存储目录 | `/data/adb/hyperos4_wallpaper_studio/wallpapers/` |
| 导出 ZIP / JSON / 日志 | `/sdcard/Download/` |
| 运行日志 | `/data/local/tmp/hyperos4_wallpaper_studio.log` |

---

## 作者

- **[LiuLiu-QAQ](https://github.com/LiuLiu-QAQ)**
- **[NoxiousKoala1](https://github.com/NoxiousKoala1)**

---

## 开源协议与致谢

- 本项目基于 **[GNU General Public License v3.0 (GPL-3.0)](./LICENSE)** 开源发布。
- 离线集成 [pinyin-pro](https://github.com/zh-lx/pinyin-pro) 3.29.5（MIT License），用于将中文标题转为 ASCII 拼音目录名；内置轻量级纯 JS ZIP 引擎（`webroot/zip.js`）。
