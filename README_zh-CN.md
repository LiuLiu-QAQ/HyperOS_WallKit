# HyperOS WallKit

<p align="center">
  <img src="./icon.png" width="128" alt="HyperOS WallKit">
</p>

<p align="center">
  <a href="./README.md">English</a> | <strong>简体中文</strong>
</p>

> 让自定义动态壁纸集，以系统原生壁纸组的样式出现在 HyperOS 4 壁纸选择器中。

HyperOS WallKit 是一个面向 **HyperOS 4 手机与平板**的 KernelSU / APatch WebUI 模块。它把壁纸集管理、ZIP 导入导出和元模块映射放进同一个界面：选择图片、填写名称，剩下的目录命名、配置生成、挂载同步和选择器刷新都交给模块处理。

[![Version](https://img.shields.io/badge/version-1.1.0-3482ff?style=flat-square)](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/tag/v1.1.0)
[![Device](https://img.shields.io/badge/device-HyperOS%204%20Phone%20%26%20Tablet-0d9488?style=flat-square)](#兼容性)
[![Root](https://img.shields.io/badge/Root-KernelSU%20%2F%20APatch-6366f1?style=flat-square)](#安装)
[![License](https://img.shields.io/badge/license-GPL--3.0--only-blue?style=flat-square)](./LICENSE)

## 为什么用它

- **不用手工拼系统目录。** 新建时填写标题、选择图片，模块会生成合法的 `10_` 起编号、拼音目录名、`wallpaper_config.json` 和预览缩略图。
- **系统壁纸与自定义壁纸分开。** 系统壁纸组只读展示，自定义壁纸集单独保存在 `/data/adb/hyperos_wallkit/wallpapers`，不会混进系统原目录，也不会被相册扫描。
- **手机和平板都能用。** WebUI 会自动切换布局；选图或导入 ZIP 时，会按图片宽高比提示可能不适配当前设备形态的壁纸。
- **导入后还能继续改。** 自定义壁纸集支持追加图片、删除单张图片、调整顺序（新建时）、导出 ZIP 或 JSON，以及备份整库。
- **安装、升级、卸载都有明确路径。** 安装时检查元模块；覆盖升级保留自定义壁纸集；卸载时清理映射规则、数据和日志。

## 界面与流程

WebUI 有五个页面，日常使用主要在前三个：

| 页面 | 可以做什么 |
| --- | --- |
| **壁纸集** | 查看系统与自定义壁纸集、打开详情、应用映射、刷新选择器 |
| **新建** | 填写标题和副标题，选择随机顺序，选图、排序并创建壁纸集 |
| **工具** | 导入 ZIP、导出全部自定义壁纸集、清理预览缓存、查看下载结果 |
| **日志** | 查看最近 300 行运行日志，刷新、导出或清空日志 |
| **关于** | 查看设备、Android / OS 版本、模块版本、当前元模块和作者 |

## v1.1.0 更新

这是当前推荐版本，`versionCode=2`。在 `v1.0.0` 的平板壁纸集管理基础上，增加了：

- **手机与平板支持**：模块描述、安装提示和 WebUI 不再限定平板。
- **三档分辨率识别**：按 `宽 ÷ 高` 区分手机竖屏（`≤ 0.68`）、通用（`0.68` 到 `1.25` 之间）和平板横屏（`≥ 1.25`），在待导入列表中显示类型标签。
- **仅导入匹配壁纸**：发现不适配图片时，可以选择仅导入匹配项、全部导入或取消；适用于新建、追加图片和 ZIP 导入。
- **原位增删图片**：在自定义壁纸集详情页添加或删除单张图片，至少保留一张；`wallpaper_config.json` 和映射会同步更新。
- **导出覆盖保护**：同名 ZIP 或 JSON 已存在时，可覆盖、自动加时间戳另存或取消。
- **反馈与兼容性**：进度条和 Toast 显示在弹窗之上；增加 `Image` 解码回退、`.avif` 识别和离线作者头像。

完整变更见 [CHANGELOG.md](./CHANGELOG.md) 和 [v1.1.0 Release](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/tag/v1.1.0)。

## 兼容性

| 项目 | 要求 |
| --- | --- |
| 系统 | HyperOS 4，手机或平板 |
| Root / 模块管理器 | KernelSU 或 APatch，需支持模块 WebUI 和刷入 ZIP |
| 元模块 | NoMount、Hybrid Mount 或 Magic Mount-rs，至少安装并启用一个 |
| 存储 | `/data` 有足够空间存放壁纸原图和缩略图 |

> 这是针对 HyperOS 4 壁纸目录结构的模块，不是通用 Android 壁纸管理器。不同机型、系统版本和元模块实现可能存在差异，安装前请先备份并确认恢复方式。

### 元模块与生效方式

| 元模块 | 模块中的适配 | 变更后如何生效 |
| --- | --- | --- |
| **NoMount** | 通过 `nm module load` 加载模块提供的目录映射 | 点「刷新选择器」；如仍未出现，再重启 |
| **Hybrid Mount / Magic Mount-rs** | 将自定义壁纸集暂存到模块的 `system/product/.../wallpaper_group` 目录 | 重启设备 |

安装器会查找已启用的元模块。若使用 NoMount，请确认 `nm` 可执行文件位于其模块目录的 `bin/nm`。WebUI 的「刷新选择器」会重新应用映射，并强制停止 `com.android.thememanager`、`com.miui.miwallpaper` 和 `com.android.settings` 以促使重新扫描；当前动态壁纸可能短暂中断。

## 安装

1. 确认设备已安装 KernelSU 或 APatch，并能打开模块 WebUI。
2. 安装并启用一个受支持的元模块。首次使用建议先确认元模块本身工作正常。
3. 从 [Releases](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/latest) 下载 `HyperOS_WallKit_v1.1.0.zip`，在模块管理器中刷入。
4. 按管理器提示重启设备，再打开 HyperOS WallKit 的 WebUI。

当前版本包 SHA-256：

```text
4FA7A608F44D056DF6C94768F82528BDBCD7A359591E6CCCD5BB8E8DD94C1F31
```

### 覆盖升级

直接在旧版本上刷入新 ZIP，**不要先卸载**。安装脚本不会清空 `/data/adb/hyperos_wallkit/wallpapers`，并会尝试把旧目录 `/data/adb/hyperos4_wallpaper_studio/wallpapers` 中尚不存在的壁纸集迁移过来。

### 卸载

在模块管理器中卸载并重启。`uninstall.sh` 会清理本模块的 NoMount 规则、`/data/adb/hyperos_wallkit` 数据目录以及 `/data/local/tmp/hyperos_wallkit.log*`。

## 使用指南

### 新建壁纸集

1. 打开「新建」，填写标题（必填，最长 60 字符）和副标题（可选，最长 80 字符）。
2. 根据需要开启「随机切换顺序」。
3. 选择一张或多张图片。可以多次添加、移除或调整顺序。
4. 检查每张图片的类型标签。若出现「不适配」，选择仅保留匹配图片、全部导入或取消。
5. 点「创建壁纸集」。模块会把图片转存为最长边不超过 4096 px 的高质量 JPEG，并生成缩略图和配置。
6. NoMount 用户点「刷新选择器」；标准挂载用户按弹窗提示重启。

### 管理已有壁纸集

- 点卡片打开详情，再点缩略图进入全屏预览。
- 自定义集可以「添加图片」、点缩略图上的 `×` 删除单张、删除整个壁纸集、导出 ZIP 或导出 JSON。
- 系统自带壁纸集只读，可以查看，不能编辑、追加或删除。
- 「应用映射」会重新同步当前自定义集；「刷新选择器」在此基础上刷新系统壁纸缓存。

### 导入 ZIP

工具页接受本模块导出的 ZIP、带 `wallpaper_config.json` 的 ZIP，以及只有图片的压缩包。最大支持 300 MB；超过时请先解压，再手动整理。

单壁纸集可以把 `wallpaper_config.json` 和图片放在压缩包根目录：

```text
my_wallpaper.zip
├── wallpaper_config.json
├── 1.jpg
└── 2.jpg
```

多壁纸集用顶层文件夹区分，每个文件夹内放自己的配置和图片：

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

只有图片时，模块会自动生成配置。导入会复用或分配合法的 `10_` 起编号，并避开已有壁纸集，不会覆盖现有集。支持的输入格式包括 JPG / JPEG、PNG、WebP、AVIF、GIF 和 BMP，最终统一保存为 JPEG。

### 分辨率提示

模块根据图片的 `宽 ÷ 高` 给出提示，而不是读取设备的物理分辨率：

| 类型 | 宽高比 | 常见例子 |
| --- | --- | --- |
| 手机竖屏 | `≤ 0.68` | 9:16、9:19.5 |
| 通用 | `0.68` 到 `1.25` 之间 | 3:4、1:1 |
| 平板横屏 | `≥ 1.25` | 16:10、16:9 |

手机只提示平板横屏图片，平板只提示手机竖屏图片，通用图片视为匹配。这是导入前的提醒，不会阻止你选择「全部导入」。

## 数据与路径

| 用途 | 路径 |
| --- | --- |
| 系统壁纸组（只读） | `/product/media/wallpaper/wallpaper_group/` |
| 自定义壁纸集 | `/data/adb/hyperos_wallkit/wallpapers/` |
| 模块 WebUI 与缩略图缓存 | `/data/adb/modules/hyperos_wallkit/webroot/`、`webroot/cache/` |
| 导出的 ZIP / JSON / 日志 | `/sdcard/Download/` |
| 运行日志 | `/data/local/tmp/hyperos_wallkit.log`（轮转文件 `.log.1`） |
| 旧版数据迁移来源 | `/data/adb/hyperos4_wallpaper_studio/wallpapers/` |

一个自定义壁纸集的结构如下：

```text
/data/adb/hyperos_wallkit/wallpapers/
└── 10_ji_guang_ye_jing/
    ├── wallpaper_config.json
    ├── 1.jpg
    └── 2.jpg
```

`wallpaper_config.json` 保存标题、副标题、随机顺序开关、图片数量和相对图片路径。WebUI 和 ZIP 导入/导出都在模块内完成，不需要外部服务器。

## 常见问题

**刷新后壁纸选择器里还是没有新壁纸集？**  
先确认顶部状态能识别到元模块，再点「应用映射」和「刷新选择器」。仍不显示时重启设备，并查看「日志」页或 `/data/local/tmp/hyperos_wallkit.log`。

**手机或平板用户都能安装吗？**  
`v1.1.0` 面向 HyperOS 4 手机和平板。分辨率提示只是按宽高比分类；实际显示效果仍取决于机型、系统版本、选择器实现和壁纸本身。

**为什么提示分辨率不适配？**  
模块按宽高比判断横竖屏类别。手机导入平板横屏图，或平板导入手机竖屏图时会出现提示；选择「仅导入匹配壁纸」即可跳过。

**自定义壁纸会出现在相册里吗？**  
不会。原图存放在 `/data/adb/hyperos_wallkit/wallpapers`，不位于 `/sdcard` 媒体扫描范围；缩略图只生成在模块 WebUI 缓存目录。

**刷新选择器会做什么？**  
它会重新应用映射，并强制停止 ThemeManager、MiWallpaper 和 Settings，使它们重新读取壁纸信息。当前动态壁纸可能短暂中断，操作前会先确认。

**覆盖升级会删除我的壁纸集吗？**  
不会。直接覆盖刷入新 ZIP 即可保留自定义壁纸集；升级前仍建议先通过工具页导出备份。

**ZIP 导入为什么没有成功？**  
检查文件是否超过 300 MB、是否为包含有效图片的普通 ZIP，以及压缩包内是否有 `wallpaper_config.json` 或至少一张可识别图片。详细原因会写入日志。

**模块有哪些主要组成？**  
`customize.sh` 检查元模块并迁移旧数据；`apply_mapping.sh` 同步映射；`service.sh` 开机重新应用；`refresh_picker.sh` 刷新选择器；`uninstall.sh` 清理本模块的数据和规则；`webroot/` 是离线 WebUI。

## 版本记录

| 版本 | 日期 | 主要内容 |
| --- | --- | --- |
| **v1.1.0** | 2026-12-04 | 手机/平板支持、三档分辨率识别、仅导入匹配、原位增删、覆盖保护、顶层反馈、离线头像 |
| **v1.0.0** | 2026-12-04 | 首个公开版本：平板壁纸集管理、系统集只读、独立存储、ZIP 导入导出、元模块映射与清理 |

完整记录见 [CHANGELOG.md](./CHANGELOG.md) 和 [GitHub Releases](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases)。

## 下载与反馈

- 最新版本：[Releases](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/latest)
- v1.1.0：[HyperOS_WallKit_v1.1.0.zip](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/releases/download/v1.1.0/HyperOS_WallKit_v1.1.0.zip)
- 问题反馈：[GitHub Issues](https://github.com/LiuLiu-QAQ/HyperOS_WallKit/issues)

## 作者与许可

- [LiuLiu-QAQ](https://github.com/LiuLiu-QAQ)
- [NoxiousKoala1](https://github.com/NoxiousKoala1)

项目基于 [GPL-3.0-only](./LICENSE) 开源。WebUI 离线集成 [pinyin-pro](https://github.com/zh-lx/pinyin-pro) 3.29.5（MIT），用于中文标题转拼音目录名；内置纯 JavaScript ZIP 引擎和作者头像，均随模块提供，无需联网。

## 免责声明

本项目需要 Root，并通过元模块改变系统壁纸组的挂载视图。刷入前请确认设备和系统版本兼容并备份重要数据；因使用本模块造成的风险由使用者自行承担。
