(() => {
  "use strict";

  const MODULE_ID = "hyperos_wallkit";
  const MODULE_DIR = `/data/adb/modules/${MODULE_ID}`;
  const DATA_ROOT = `/data/adb/${MODULE_ID}`;
  const CUSTOM_DIR = `${DATA_ROOT}/wallpapers`;
  const SYSTEM_GROUP_DIR = "/product/media/wallpaper/wallpaper_group";
  const CACHE_DIR = `${MODULE_DIR}/webroot/cache`;
  const DOWNLOAD_DIR = "/sdcard/Download";
  const LOG_PATH = "/data/local/tmp/hyperos_wallkit.log";
  const LOG_MAX_BYTES = 512 * 1024;
  const MAX_DIM = 4096;
  const THUMB_DIM = 360;
  const JPEG_QUALITY = 0.92;
  const THUMB_QUALITY = 0.82;
  const WRITE_CHUNK = 65532;
  const READ_CHUNK = 98304;
  const BUSY_TIMEOUT = 120000;

  const state = {
    groups: [],
    selected: null,
    pending: [],
    busy: false,
    lastStatus: "",
    debugLines: [],
    logQueue: Promise.resolve(),
    metaMode: "unknown",
    metaLabel: "",
    deviceType: "phone",
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const bridge = window.ksu || null;
  const Zip = window.WallpaperZip;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function q(value) {
    const text = String(value);
    if (!text || text.includes("\0") || text.includes("\n") || text.includes("\r")) {
      throw new Error("Invalid shell path");
    }
    return `'${text.replace(/'/g, `'\\''`)}'`;
  }

  function exec(command) {
    return new Promise((resolve) => {
      if (!bridge || typeof bridge.exec !== "function") {
        resolve({
          errno: -1,
          stdout: "",
          stderr: "KSU WebUI bridge unavailable",
        });
        return;
      }

      const callback = `__studio_cb_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2)}`;
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        delete window[callback];
        resolve({
          errno: -1,
          stdout: "",
          stderr: "Shell command timed out",
        });
      }, BUSY_TIMEOUT);

      window[callback] = (errno, stdout, stderr) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        delete window[callback];
        resolve({
          errno: Number(errno),
          stdout: stdout || "",
          stderr: stderr || "",
        });
      };

      try {
        bridge.exec(command, JSON.stringify({}), callback);
      } catch (error) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        delete window[callback];
        resolve({
          errno: -1,
          stdout: "",
          stderr: String(error),
        });
      }
    });
  }

  let toastTimer = null;

  function showToast(text, tone) {
    const toast = $("#toast");
    if (!toast || !text) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toast.textContent = text;
    toast.dataset.tone = tone || "";
    toast.classList.remove("hidden");
    toastTimer = setTimeout(() => {
      toast.classList.add("hidden");
      toastTimer = null;
    }, 3800);
  }

  function setNotice(text, tone) {
    const node = $("#notice");
    if (!text) {
      node.classList.add("hidden");
      node.textContent = "";
      node.dataset.tone = "";
      return;
    }
    node.textContent = text;
    node.dataset.tone = tone || "";
    node.classList.remove("hidden");
    showToast(text, tone);
  }

  function setHealth(text, tone) {
    for (const id of ["#health", "#sticky-health"]) {
      const node = $(id);
      if (!node) continue;
      const label = node.querySelector(".status-text");
      if (label) {
        label.textContent = text;
      } else {
        node.textContent = text;
      }
      const compact = id === "#sticky-health" ? " compact" : "";
      node.className = `status-chip${compact} ${tone || ""}`;
    }
  }

  function setBusy(value) {
    state.busy = value;
    for (const button of $$("button.btn, button.quick-btn, button.upload-dropzone, button.card-export-btn, button.tile-del")) {
      if (
        button.closest("#resolution-modal") ||
        button.closest("#reboot-modal") ||
        button.closest("#overwrite-modal")
      ) {
        continue;
      }
      button.disabled = value;
    }
    for (const tab of $$(".tab")) {
      tab.disabled = value;
    }
  }

  function setProgress(id, value) {
    const wrapper = $(id);
    const bar = wrapper.querySelector("div");
    if (value === null) {
      wrapper.classList.add("hidden");
      bar.style.width = "0%";
      return;
    }
    wrapper.classList.remove("hidden");
    bar.style.width = `${Math.max(0, Math.min(100, value))}%`;
  }

  function setLog(id, text, visible) {
    const node = $(id);
    if (!node) return;
    node.textContent = text || "";
    node.classList.toggle("hidden", visible === false);
  }

  function formatResult(result) {
    const parts = [];
    if (result.stdout) parts.push(result.stdout.trimEnd());
    if (result.stderr) parts.push(`[stderr]\n${result.stderr.trimEnd()}`);
    if (!parts.length) parts.push(`(exit ${result.errno})`);
    return parts.join("\n");
  }

  async function appendLog(line) {
    if (!bridge) return;
    try {
      const encoded = textToBase64(line);
      await exec(
        `printf '%s' ${q(encoded)} | base64 -d >> ${q(LOG_PATH)}`
      );
    } catch (error) {
      console.warn("Cannot append log", error);
    }
  }

  function studioLog(level, message) {
    const line = `${new Date().toISOString()} [${level}] ${String(message)}\n`;
    state.debugLines.push(line);
    if (state.debugLines.length > 500) state.debugLines.shift();
    const panel = $("#panel-debug");
    const node = $("#debug-log");
    if (panel && node && panel.classList.contains("active")) {
      node.textContent = state.debugLines.join("");
      node.scrollTop = node.scrollHeight;
    }
    if (!bridge) return;
    state.logQueue = state.logQueue
      .then(() => appendLog(line))
      .catch(() => {});
  }

  function logExec(label, result) {
    if (!result) return;
    studioLog(
      result.errno === 0 ? "INFO" : "ERROR",
      `${label} (exit ${result.errno})\n${formatResult(result)}`
    );
  }

  async function rotateLog() {
    if (!bridge) return;
    try {
      await exec(
        `size=$(wc -c < ${q(LOG_PATH)} 2>/dev/null || echo 0); ` +
          `if [ "$size" -gt ${LOG_MAX_BYTES} ]; then ` +
          `mv -f ${q(LOG_PATH)} ${q(`${LOG_PATH}.1`)} 2>/dev/null || true; fi`
      );
    } catch (error) {
      console.warn("Cannot rotate log", error);
    }
  }

  async function refreshDebugLog() {
    if (!bridge) {
      $("#debug-log").textContent =
        state.debugLines.join("") ||
        "没有 KSU WebUI 接口，且当前没有内存日志。\n";
      return;
    }
    const result = await exec(
      `tail -n 300 ${q(LOG_PATH)} 2>/dev/null`
    );
    const text = result.stdout || "(日志为空)\n";
    $("#debug-log").textContent = text;
    $("#debug-log").scrollTop = $("#debug-log").scrollHeight;
  }

  async function exportDebugLog() {
    if (!bridge || state.busy) return;
    setBusy(true);
    try {
      $("#debug-downloads").replaceChildren();
      const text = await readText(LOG_PATH).catch(() => "");
      const name = `HyperOS_WallKit_${timestamp()}.log`;
      const path = `${DOWNLOAD_DIR}/${name}`;
      await writeText(path, text || "(empty log)\n");
      showDownload(
        new Blob([text || ""], { type: "text/plain" }),
        name,
        "#debug-downloads"
      );
      setNotice(`调试日志已导出：${path}`, "ok");
      studioLog("INFO", `export log -> ${path}`);
    } catch (error) {
      setNotice(`导出日志失败：${error.message}`);
      studioLog("ERROR", `export log failed: ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function clearDebugLog() {
    if (!bridge || state.busy) return;
    if (!window.confirm("确定清空调试日志吗？")) return;
    setBusy(true);
    try {
      await exec(`: > ${q(LOG_PATH)}`);
      state.debugLines = [];
      $("#debug-log").textContent = "(日志已清空)\n";
      setNotice("调试日志已清空。", "ok");
    } catch (error) {
      setNotice(`清空日志失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  const TAB_TITLES = {
    library: "壁纸集",
    create: "新建壁纸集",
    tools: "导入与工具",
    debug: "运行日志",
    about: "关于",
  };

  function updateScrollHeader() {
    const collapsed = window.scrollY > 44;
    const sticky = $("#sticky-bar");
    const topbar = $("#topbar");
    if (sticky) {
      sticky.classList.toggle("visible", collapsed);
      sticky.setAttribute("aria-hidden", collapsed ? "false" : "true");
    }
    if (topbar) {
      topbar.classList.toggle("collapsed", collapsed);
    }
  }

  function updateNavIndicator() {
    const indicator = $("#nav-indicator");
    const activeTab = $(".bottom-nav .tab.active");
    if (!indicator || !activeTab) return;
    indicator.style.width = `${activeTab.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeTab.offsetLeft - 6}px)`;
  }

  function switchTab(name) {
    for (const tab of $$(".tab")) {
      tab.classList.toggle("active", tab.dataset.tab === name);
    }
    for (const panel of $$(".panel")) {
      panel.classList.toggle("active", panel.id === `panel-${name}`);
    }
    const title = TAB_TITLES[name] || "HyperOS WallKit";
    const pageTitle = $("#page-title");
    const stickyTitle = $("#sticky-title");
    if (pageTitle && pageTitle.textContent !== title) {
      pageTitle.textContent = title;
      pageTitle.classList.remove("title-swap");
      void pageTitle.offsetWidth;
      pageTitle.classList.add("title-swap");
    }
    if (stickyTitle) {
      stickyTitle.textContent = title;
    }
    const quickBar = $("#quick-bar");
    if (quickBar) {
      quickBar.classList.toggle("hidden", name === "about");
    }
    updateNavIndicator();
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (name === "debug") {
      refreshDebugLog();
    }
    if (name === "about") {
      loadAboutInfo();
    }
  }

  function timestamp() {
    return new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .replace("T", "_")
      .slice(0, 19);
  }

  function shortHash(value) {
    const bytes = new TextEncoder().encode(String(value || ""));
    let hash = 0x811c9dc5;
    for (const byte of bytes) {
      hash ^= byte;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(36).padStart(6, "0").slice(-6);
  }

  function pinyinSlug(value) {
    const raw = String(value || "");
    const lib = window.pinyinPro;
    if (!lib || typeof lib.pinyin !== "function") return raw;
    try {
      const result = lib.pinyin(raw, {
        toneType: "none",
        type: "array",
        nonZh: "consecutive",
      });
      const parts = Array.isArray(result) ? result : [result];
      return parts
        .map((part) => String(part).trim())
        .filter(Boolean)
        .join("_");
    } catch (error) {
      return raw;
    }
  }

  function sanitizeName(value) {
    let text = pinyinSlug(value)
      .replace(/[üǖǘǚǜÜǕǗǙǛ]/g, "v")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\x00-\x1f\x7f]/g, " ")
      .replace(/[^A-Za-z0-9_-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^[_-]+|[_-]+$/g, "");
    text = text.slice(0, 40).replace(/^[_-]+|[_-]+$/g, "");
    if (!text) {
      return `set_${shortHash(value)}`;
    }
    return text;
  }

  function normalizeRel(value) {
    let text = String(value || "")
      .replace(/\\/g, "/")
      .trim();
    text = text.replace(/^\.\//, "");
    if (!text || text.startsWith("/") || text.includes("\0")) {
      return null;
    }
    if (text.split("/").some((part) => !part || part === "." || part === "..")) {
      return null;
    }
    return text;
  }

  function basename(value) {
    const parts = String(value || "").split("/");
    return parts[parts.length - 1] || "";
  }

  function dirname(value) {
    const text = String(value || "");
    const index = text.lastIndexOf("/");
    return index > 0 ? text.slice(0, index) : ".";
  }

  function encodePath(value) {
    return String(value)
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");
  }

  function cacheUrl(groupName, rel) {
    return `./cache/${encodePath(groupName)}/${encodePath(rel)}`;
  }

  function groupDir(groupName) {
    return `${CUSTOM_DIR}/${groupName}`;
  }

  function groupCacheDir(groupName) {
    return `${CACHE_DIR}/${groupName}`;
  }

  function groupVPath(groupName) {
    return `/product/media/wallpaper/wallpaper_group/${groupName}`;
  }

  async function ensureBaseDirs() {
    const result = await exec(
      `mkdir -p ${q(CUSTOM_DIR)} ${q(CACHE_DIR)} ${q(DOWNLOAD_DIR)} 2>/dev/null || true; ` +
        `chmod 0755 ${q(DATA_ROOT)} ${q(CUSTOM_DIR)} 2>/dev/null || true`
    );
    if (result.errno !== 0 && result.stderr) {
      throw new Error(result.stderr.trim());
    }
  }

  async function listDirNames(rootDir) {
    const command = [
      `[ -d ${q(rootDir)} ] || exit 0`,
      `for d in ${q(rootDir)}/*; do`,
      `  [ -d "$d" ] && basename "$d"`,
      "done",
    ].join("\n");
    const result = await exec(command);
    if (result.errno !== 0) return [];
    return result.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith(".") && line !== "__MACOSX");
  }

  async function listGroupNames() {
    await exec(`mkdir -p ${q(CUSTOM_DIR)} 2>/dev/null || true`);
    return listDirNames(CUSTOM_DIR);
  }

  async function listSystemGroupNames() {
    return listDirNames(SYSTEM_GROUP_DIR);
  }

  async function pathExists(path) {
    const result = await exec(
      `[ -e ${q(path)} ] && echo 1 || echo 0`
    );
    return result.stdout.trim() === "1";
  }

  async function readText(path) {
    const result = await exec(`cat ${q(path)} 2>/dev/null`);
    if (result.errno !== 0) {
      throw new Error(result.stderr.trim() || `Cannot read ${path}`);
    }
    return result.stdout.replace(/^\uFEFF/, "");
  }

  function base64ToBytes(base64) {
    const binary = atob(String(base64 || "").replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function textToBase64(text) {
    const bytes = new TextEncoder().encode(String(text));
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode.apply(
        null,
        bytes.subarray(offset, offset + 0x8000)
      );
    }
    return btoa(binary);
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        const comma = text.indexOf(",");
        resolve(comma >= 0 ? text.slice(comma + 1) : "");
      };
      reader.onerror = () => reject(reader.error || new Error("FileReader error"));
      reader.readAsDataURL(blob);
    });
  }

  async function bytesToBase64(bytes) {
    return blobToBase64(new Blob([bytes]));
  }

  async function writeBase64(path, base64, onProgress) {
    const parent = dirname(path);
    const init = await exec(
      `umask 022; mkdir -p ${q(parent)}; chmod 0755 ${q(parent)} 2>/dev/null || true; : > ${q(path)}; chmod 0644 ${q(path)} 2>/dev/null || true`
    );
    if (init.errno !== 0) {
      throw new Error(init.stderr.trim() || `Cannot create ${path}`);
    }
    const text = String(base64 || "");
    const total = Math.max(1, Math.ceil(text.length / WRITE_CHUNK));
    for (let offset = 0; offset < text.length; offset += WRITE_CHUNK) {
      const chunk = text.slice(offset, offset + WRITE_CHUNK);
      const result = await exec(
        `printf '%s' ${q(chunk)} | base64 -d >> ${q(path)}`
      );
      if (result.errno !== 0) {
        throw new Error(result.stderr.trim() || `Cannot write ${path}`);
      }
      if (onProgress) {
        onProgress((offset + chunk.length) / Math.max(1, text.length));
      }
    }
    if (onProgress && text.length === 0) onProgress(1);
    return total;
  }

  async function writeText(path, text, onProgress) {
    return writeBase64(path, textToBase64(text), onProgress);
  }

  async function writeBlob(path, blob, onProgress) {
    return writeBase64(path, await blobToBase64(blob), onProgress);
  }

  async function readFileBytes(path, onProgress) {
    const sizeResult = await exec(`wc -c < ${q(path)} 2>/dev/null`);
    const size = Number.parseInt(sizeResult.stdout.trim(), 10);
    if (!Number.isFinite(size) || size < 0) {
      throw new Error(`Cannot stat ${path}`);
    }
    if (size === 0) return new Uint8Array(0);

    const chunks = [];
    const total = Math.max(1, Math.ceil(size / READ_CHUNK));
    for (let offset = 0, index = 0; offset < size; offset += READ_CHUNK, index += 1) {
      let result = await exec(
        `dd if=${q(path)} bs=${READ_CHUNK} skip=${index} count=1 2>/dev/null | base64 -w0`
      );
      if (result.errno !== 0) {
        result = await exec(
          `dd if=${q(path)} bs=${READ_CHUNK} skip=${index} count=1 2>/dev/null | base64 | tr -d '\\n'`
        );
      }
      if (result.errno !== 0) {
        throw new Error(result.stderr.trim() || `Cannot read ${path}`);
      }
      const chunk = base64ToBytes(result.stdout.trim());
      const expected = Math.min(READ_CHUNK, size - offset);
      if (chunk.length !== expected) {
        throw new Error(`Incomplete read: ${path}`);
      }
      chunks.push(chunk);
      if (onProgress) onProgress((index + 1) / total);
    }

    const out = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    if (offset !== size) {
      throw new Error(`Incomplete read: ${path}`);
    }
    return out;
  }

  async function fileExists(path) {
    return pathExists(path);
  }

  async function ensureCacheForGroup(group, onlyFirst) {
    const srcDir = group.dir || groupDir(group.name);
    const dstDir = groupCacheDir(group.name);
    const images = onlyFirst ? group.images.slice(0, 1) : group.images;
    if (!images.length) return;

    const commands = [`mkdir -p ${q(dstDir)} 2>/dev/null`];
    for (const image of images) {
      const src = `${srcDir}/${image.rel}`;
      const dst = `${dstDir}/${image.rel}`;
      commands.push(
        `[ -f ${q(dst)} ] || { mkdir -p ${q(dirname(dst))}; cp -f ${q(src)} ${q(dst)} 2>/dev/null || true; }`
      );
    }

    for (let i = 0; i < commands.length; i += 40) {
      await exec(commands.slice(i, i + 40).join("; "));
    }
  }

  function configToGroup(name, config, source, dir) {
    const wallpapers = Array.isArray(config.wallpapers) ? config.wallpapers : [];
    const images = [];
    for (const entry of wallpapers) {
      const raw =
        (entry && (entry.originPath || entry.thumbPath)) || "";
      const rel = normalizeRel(raw);
      if (!rel) continue;
      images.push({
        rel,
        file: basename(rel),
        entry,
      });
    }
    const groupSource = source || "custom";
    return {
      name,
      source: groupSource,
      readonly: groupSource === "system",
      dir: dir || groupDir(name),
      title: String(config.title || name),
      subtitle: String(config.subtitle || ""),
      titleResId: String(config.titleResId || ""),
      config,
      images,
      count: images.length,
    };
  }

  async function loadGroups() {
    if (!bridge) {
      studioLog("WARN", "scan skipped: no bridge");
      setNotice(
        "当前页面没有检测到 KernelSU WebUI 接口。请在 KernelSU 管理器中打开此模块的 WebUI。"
      );
      setHealth("仅预览", "warn");
      $("#library-sub").textContent = `${CUSTOM_DIR} · 预览模式`;
      $("#library-empty").classList.remove("hidden");
      return;
    }
    try {
      await ensureBaseDirs();
      const customNames = await listGroupNames();
      const customSet = new Set(customNames);
      const systemNames = await listSystemGroupNames();
      studioLog(
        "INFO",
        `scan: ${customNames.length} custom, ${systemNames.length} system candidate(s)`
      );
      const groups = [];

      for (const name of customNames) {
        const dir = groupDir(name);
        try {
          const text = await readText(`${dir}/wallpaper_config.json`);
          const config = JSON.parse(text);
          const group = configToGroup(name, config, "custom", dir);
          if (group.count > 0) groups.push(group);
        } catch (error) {
          console.warn("Skip custom group", name, error);
          studioLog("WARN", `skip custom group ${name}: ${error.message}`);
        }
      }

      for (const name of systemNames) {
        if (customSet.has(name)) continue;
        const dir = `${SYSTEM_GROUP_DIR}/${name}`;
        try {
          const text = await readText(`${dir}/wallpaper_config.json`);
          const config = JSON.parse(text);
          const group = configToGroup(name, config, "system", dir);
          if (group.count > 0) groups.push(group);
        } catch (error) {
          console.warn("Skip system group", name, error);
          studioLog("WARN", `skip system group ${name}: ${error.message}`);
        }
      }

      groups.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      );
      state.groups = groups;
      const customCount = groups.filter((g) => g.source === "custom").length;
      const systemCount = groups.length - customCount;
      studioLog(
        "INFO",
        `scan done: ${groups.length} group(s) (system=${systemCount}, custom=${customCount})`
      );
      $("#library-sub").textContent = `系统直读 ${systemCount} 个 · 自定义 ${customCount} 个（存储于 ${CUSTOM_DIR}）`;
      await renderLibrary();
    } catch (error) {
      studioLog("ERROR", `scan failed: ${error.stack || error.message}`);
      setNotice(`扫描壁纸集失败：${error.message}`);
      setHealth("扫描失败", "bad");
    }
  }

  function updateFolderPreview() {
    const preview = $("#folder-preview-text");
    const input = $("#title");
    if (!preview || !input) return;
    const customNames = state.groups
      .filter((g) => g.source === "custom")
      .map((g) => g.name);
    const num = nextNumber(customNames);
    const title = input.value.trim();
    const slug = title ? sanitizeName(title) : "...";
    preview.textContent = `${num}_${slug}`;
  }

  async function renderLibrary() {
    const root = $("#library");
    root.replaceChildren();
    const empty = $("#library-empty");
    const stats = $("#library-stats");
    empty.classList.toggle("hidden", state.groups.length > 0);

    if (stats) {
      const systemCount = state.groups.filter((g) => g.source === "system").length;
      const customCount = state.groups.length - systemCount;
      $("#stat-total").textContent = String(state.groups.length);
      $("#stat-custom").textContent = String(customCount);
      $("#stat-system").textContent = String(systemCount);
      stats.classList.toggle("hidden", state.groups.length === 0);
    }

    updateFolderPreview();

    let cardIndex = 0;
    for (const group of state.groups) {
      const isSys = group.source === "system";
      const card = element("article", "group-card");
      card.style.animationDelay = `${Math.min(cardIndex, 10) * 35}ms`;
      cardIndex += 1;
      const cover = element("div", "cover");
      cover.title = `打开 ${group.title}`;
      if (group.images.length) {
        await ensureCacheForGroup(group, true);
        const img = element("img");
        img.loading = "lazy";
        img.alt = group.title;
        img.src = cacheUrl(group.name, group.images[0].rel);
        img.addEventListener("error", () => {
          img.remove();
          cover.prepend(element("div", "cover-placeholder", "预览不可用"));
        });
        cover.append(img);
      } else {
        cover.append(element("div", "cover-placeholder", "没有图片"));
      }

      const scrim = element("div", "cover-scrim");
      const topOverlay = element("div", "cover-top");
      topOverlay.append(
        element(
          "span",
          `origin-badge ${isSys ? "system" : "custom"}`,
          isSys ? "系统自带" : "自定义"
        ),
        element("span", "count-pill", `${group.count} 张`)
      );

      const bottomOverlay = element("div", "cover-bottom");
      bottomOverlay.append(
        element("div", "cover-title", group.title),
        element("div", "cover-folder", group.name)
      );

      cover.append(scrim, topOverlay, bottomOverlay);
      cover.addEventListener("click", () => openDetail(group));

      const foot = element("div", "card-foot");
      foot.append(
        element(
          "div",
          "card-sub",
          group.subtitle || (isSys ? "系统直读 · 不重复写入" : "自定义壁纸集")
        )
      );
      const exportButton = element("button", "card-export-btn", "导出");
      exportButton.type = "button";
      exportButton.addEventListener("click", (event) => {
        event.stopPropagation();
        exportGroups([group]);
      });
      foot.append(exportButton);

      card.append(cover, foot);
      root.append(card);
    }
  }

  async function openDetail(group) {
    state.selected = group;
    const isSys = group.source === "system";
    const badge = $("#detail-badge");
    if (badge) {
      badge.textContent = isSys ? "系统自带（只读）" : "自定义";
      badge.className = `origin-badge ${isSys ? "system" : "custom"}`;
    }
    const addBtn = $("#detail-add");
    if (addBtn) {
      addBtn.classList.toggle("hidden", isSys);
    }
    const deleteBtn = $("#detail-delete");
    if (deleteBtn) {
      deleteBtn.classList.toggle("hidden", isSys);
    }
    $("#detail-folder").textContent = group.name;
    $("#detail-title").textContent = group.title;
    $("#detail-sub").textContent =
      group.subtitle || (isSys ? "直接读取自系统目录，不可更改或删除" : `自定义壁纸集 · 共 ${group.count} 张`);
    const grid = $("#detail-grid");
    grid.replaceChildren();
    $("#detail").classList.remove("hidden");

    await ensureCacheForGroup(group, false);
    group.images.forEach((image, idx) => {
      const tile = element("div", "tile");
      tile.setAttribute("role", "button");
      tile.tabIndex = 0;
      const img = element("img");
      img.loading = "lazy";
      img.alt = image.file;
      img.src = cacheUrl(group.name, image.rel);
      img.addEventListener("error", () => {
        img.remove();
        tile.append(element("div", "cover-placeholder", "无法预览"));
      });
      const label = element("span", "tile-label", image.file);
      tile.append(img, label);
      if (!isSys) {
        const delBtn = element("button", "tile-del");
        delBtn.type = "button";
        delBtn.title = `删除 ${image.file}`;
        delBtn.setAttribute("aria-label", `删除 ${image.file}`);
        delBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
        delBtn.addEventListener("click", (event) => {
          event.stopPropagation();
          deleteImageFromGroup(group, idx);
        });
        tile.append(delBtn);
      }
      tile.addEventListener("click", () => openLightbox(img.src, `${group.name} / ${image.file}`));
      grid.append(tile);
    });
  }

  function applyDeviceFormFactor(deviceName, characteristics, wmSize) {
    const nameStr = String(deviceName || "");
    const charStr = String(characteristics || "");
    let isTablet = false;

    if (/tablet/i.test(charStr) || /pad|tablet|平板/i.test(nameStr)) {
      isTablet = true;
    } else if (wmSize) {
      const m = /(\d+)\s*x\s*(\d+)/i.exec(wmSize);
      if (m) {
        const w = Number.parseInt(m[1], 10);
        const h = Number.parseInt(m[2], 10);
        const shortSide = Math.min(w, h);
        const longSide = Math.max(w, h);
        if (shortSide >= 1400 && longSide / Math.max(1, shortSide) <= 1.75) {
          isTablet = true;
        }
      }
    } else {
      const shortCss = Math.min(window.screen.width || 0, window.screen.height || 0);
      if (shortCss >= 600 || (window.innerWidth > window.innerHeight && window.innerWidth >= 720)) {
        isTablet = true;
      }
    }

    state.deviceType = isTablet ? "tablet" : "phone";
    document.documentElement.dataset.device = state.deviceType;
    studioLog("INFO", `device form factor: ${state.deviceType} (${nameStr || "viewport"})`);
  }

  function openRebootModal(actionText) {
    const modal = $("#reboot-modal");
    const desc = $("#reboot-desc");
    if (!modal) return;
    const metaName = state.metaLabel || "当前元模块";
    if (desc) {
      desc.textContent = `${actionText || "壁纸集变更"}已同步至 ${metaName} 挂载目录，需重启设备后在壁纸选择器中生效。是否立即重启？`;
    }
    modal.classList.remove("hidden");
  }

  function closeRebootModal() {
    const modal = $("#reboot-modal");
    if (modal) modal.classList.add("hidden");
  }

  async function rebootDevice() {
    if (!bridge) {
      closeRebootModal();
      return;
    }
    studioLog("INFO", "user confirmed reboot to apply metamodule mount");
    const btn = $("#reboot-now");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "正在重启…";
    }
    await exec("svc power reboot >/dev/null 2>&1 || reboot");
  }

  function closeDetail() {
    $("#detail").classList.add("hidden");
    state.selected = null;
  }

  function openLightbox(src, caption) {
    $("#lightbox-img").src = src;
    $("#lightbox-caption").textContent = caption;
    $("#lightbox").classList.remove("hidden");
  }

  function closeLightbox() {
    $("#lightbox").classList.add("hidden");
    $("#lightbox-img").removeAttribute("src");
  }

  function nextNumber(names) {
    let max = 9;
    for (const name of names) {
      const match = /^(\d+)_/.exec(name);
      if (match) max = Math.max(max, Number.parseInt(match[1], 10));
    }
    return max + 1;
  }

  async function chooseGroupName(title, desired) {
    const names = new Set(await listGroupNames());
    const systemNames = new Set(await listSystemGroupNames());
    const hasDesired = Boolean(desired);
    const numeric = hasDesired ? /^(\d+)_(.*)$/.exec(desired) : null;
    let base;
    if (numeric && Number.parseInt(numeric[1], 10) >= 10) {
      base = `${numeric[1]}_${sanitizeName(numeric[2] || title)}`;
    } else {
      const number = nextNumber(Array.from(names));
      const suffix = numeric ? numeric[2] || title : title;
      base = `${number}_${sanitizeName(suffix)}`;
    }
    let candidate = base;
    let guard = 0;
    while (names.has(candidate) || systemNames.has(candidate)) {
      const match = /^(\d+)_(.*)$/.exec(candidate);
      const number = match
        ? Number.parseInt(match[1], 10) + 1
        : nextNumber(Array.from(names));
      const suffix = match ? match[2] : sanitizeName(title);
      candidate = `${number}_${suffix}`;
      guard += 1;
      if (guard > 500) throw new Error("无法分配壁纸集编号");
    }
    return candidate;
  }

  function buildConfig(title, subtitle, titleResId, randomOrder, imageRels) {
    const config = {
      title: title || "自定义壁纸集",
      cardType: 1,
      count: imageRels.length,
      slideCount: imageRels.length,
      randomOrder: Boolean(randomOrder),
      wallpapers: imageRels.map((rel) => ({
        thumbPath: `./${rel}`,
        originPath: `./${rel}`,
        type: "wallpaper",
      })),
    };
    if (subtitle) config.subtitle = subtitle;
    if (titleResId) config.titleResId = titleResId;
    return config;
  }

  async function imageBlob(file) {
    if (
      !file ||
      (!String(file.type || "").startsWith("image/") && !isImageName(file.name))
    ) {
      throw new Error(`不是图片：${file ? file.name : "unknown"}`);
    }
    return file;
  }

  async function bitmapFromBlob(blob) {
    if (typeof createImageBitmap === "function") {
      try {
        return await createImageBitmap(blob);
      } catch (error) {
        console.warn("createImageBitmap failed, falling back to Image", error);
      }
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("无法解码图片"));
      };
      image.src = url;
    });
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("图片编码失败"))),
        type,
        quality
      );
    });
  }

  async function resizeBlob(blob, maxDim, quality) {
    const bitmap = await bitmapFromBlob(blob);
    const width = bitmap.width || bitmap.naturalWidth;
    const height = bitmap.height || bitmap.naturalHeight;
    if (!width || !height) throw new Error("图片尺寸无效");
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    if (bitmap.close) bitmap.close();
    return canvasToBlob(canvas, "image/jpeg", quality);
  }

  let resolutionResolver = null;

  function classifyWallpaper(width, height) {
    if (!width || !height) return "unknown";
    const ratio = width / height;
    if (ratio <= 0.68) return "phone";
    if (ratio >= 1.25) return "tablet";
    return "universal";
  }

  function isWallpaperMismatched(kind) {
    if (state.deviceType === "tablet") return kind === "phone";
    if (state.deviceType === "phone") return kind === "tablet";
    return false;
  }

  function wallpaperKindTag(kind) {
    if (kind === "tablet") return "平板壁纸";
    if (kind === "phone") return "手机壁纸";
    if (kind === "universal") return "通用壁纸";
    return "";
  }

  function analyzeWallpapers(items) {
    let tablet = 0;
    let phone = 0;
    let universal = 0;
    let unknown = 0;
    const matched = [];
    const mismatched = [];
    for (const item of items) {
      const kind = item.kind || classifyWallpaper(item.width, item.height);
      if (kind === "tablet") tablet += 1;
      else if (kind === "phone") phone += 1;
      else if (kind === "universal") universal += 1;
      else unknown += 1;
      if (isWallpaperMismatched(kind)) {
        mismatched.push(item);
      } else {
        matched.push(item);
      }
    }
    return { total: items.length, tablet, phone, universal, unknown, matched, mismatched };
  }

  function describeWallpaperTypes(analysis) {
    const parts = [];
    if (analysis.tablet > 0) parts.push(`${analysis.tablet} 张平板壁纸（横屏）`);
    if (analysis.phone > 0) parts.push(`${analysis.phone} 张手机壁纸（竖屏）`);
    if (analysis.universal > 0) parts.push(`${analysis.universal} 张通用壁纸`);
    if (!parts.length && analysis.total > 0) parts.push(`${analysis.total} 张壁纸`);
    return parts.join("、");
  }

  function resolveResolutionModal(choice) {
    const modal = $("#resolution-modal");
    if (modal) modal.classList.add("hidden");
    const resolver = resolutionResolver;
    resolutionResolver = null;
    if (resolver) resolver(choice || "cancel");
  }

  function promptResolutionMismatch(analysis, sourceLabel) {
    const isTablet = state.deviceType === "tablet";
    const sample = analysis.mismatched[0];
    const sampleRes =
      sample && sample.width && sample.height
        ? `${sample.width}×${sample.height}`
        : "";
    const mismatchCount = analysis.mismatched.length;
    const matchedCount = analysis.matched.length;
    const targetDevice = isTablet ? "平板" : "手机";
    const detectedType = isTablet ? "手机壁纸（竖屏" : "平板壁纸（横屏";
    const detail = sampleRes ? `${detectedType}，如 ${sampleRes}）` : `${detectedType}）`;

    const titleText = `当前分辨率并不适配${targetDevice}`;
    const descText =
      matchedCount > 0
        ? `检测到${sourceLabel}包含 ${mismatchCount} 张${detail}和 ${matchedCount} 张适配${targetDevice}的壁纸，不适配的图片在${targetDevice}上显示比例可能不佳，请选择导入方式：`
        : `检测到${sourceLabel}包含 ${mismatchCount} 张${detail}，当前分辨率并不适配${targetDevice}，是否继续导入？`;

    const modal = $("#resolution-modal");
    const titleNode = $("#resolution-title");
    const descNode = $("#resolution-desc");
    const matchedBtn = $("#resolution-matched");
    const confirmBtn = $("#resolution-confirm");
    if (!modal || !titleNode || !descNode) {
      return Promise.resolve(
        window.confirm(`${titleText}\n\n${descText}`) ? "all" : "cancel"
      );
    }

    titleNode.textContent = titleText;
    descNode.textContent = descText;
    if (matchedBtn) {
      if (matchedCount > 0) {
        matchedBtn.textContent = `仅导入匹配壁纸（${matchedCount} 张）`;
        matchedBtn.classList.remove("hidden");
      } else {
        matchedBtn.classList.add("hidden");
      }
    }
    if (confirmBtn) {
      confirmBtn.textContent = matchedCount > 0 ? "全部导入" : "继续导入";
      confirmBtn.className = matchedCount > 0 ? "btn soft" : "btn primary";
    }
    modal.classList.remove("hidden");

    return new Promise((resolve) => {
      resolutionResolver = resolve;
    });
  }

  async function addPendingFiles(files) {
    const incoming = [];
    for (const file of Array.from(files || [])) {
      if (
        !String(file.type || "").startsWith("image/") &&
        !isImageName(file.name)
      ) {
        continue;
      }
      let width = 0;
      let height = 0;
      try {
        const bitmap = await bitmapFromBlob(file);
        width = bitmap.width || bitmap.naturalWidth || 0;
        height = bitmap.height || bitmap.naturalHeight || 0;
        if (bitmap.close) bitmap.close();
      } catch (error) {
        console.warn("Cannot read image size", file.name, error);
      }
      incoming.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2)}`,
        file,
        name: file.name,
        size: file.size,
        width,
        height,
        kind: classifyWallpaper(width, height),
        previewUrl: URL.createObjectURL(file),
      });
    }
    if (!incoming.length) return;

    const analysis = analyzeWallpapers(incoming);
    let toAdd = incoming;
    let choice = "all";
    if (analysis.mismatched.length > 0) {
      choice = await promptResolutionMismatch(analysis, "所选图片");
      if (choice === "cancel") {
        for (const item of incoming) {
          URL.revokeObjectURL(item.previewUrl);
        }
        setNotice("已取消导入不适配的壁纸。");
        return;
      }
      if (choice === "matched") {
        for (const item of analysis.mismatched) {
          URL.revokeObjectURL(item.previewUrl);
        }
        toAdd = analysis.matched;
      }
    }

    if (!toAdd.length) {
      setNotice("没有匹配当前设备分辨率的壁纸可导入。");
      return;
    }

    state.pending.push(...toAdd);
    renderPending();
    if (choice === "matched") {
      setNotice(
        `已仅导入 ${toAdd.length} 张适配壁纸（已跳过 ${analysis.mismatched.length} 张不适配）。`,
        "ok"
      );
    } else if (analysis.mismatched.length > 0) {
      setNotice(`已全部导入：${describeWallpaperTypes(analysis)}。`, "warn");
    } else {
      setNotice(`已识别并添加：${describeWallpaperTypes(analysis)}。`, "ok");
    }
  }

  function renderPending() {
    const root = $("#pending-list");
    const countBadge = $("#pending-count");
    if (countBadge) countBadge.textContent = `${state.pending.length} 张`;
    root.replaceChildren();
    if (!state.pending.length) {
      root.append(element("div", "pending-empty", "还没有选择图片，点击上方区域添加。"));
      return;
    }
    state.pending.forEach((item, index) => {
      const card = element("div", "pending-item");
      const thumb = element("div", "pending-thumb");
      const img = element("img");
      img.src = item.previewUrl;
      img.alt = item.name;
      thumb.append(img, element("span", "order-badge", String(index + 1)));
      const meta = element("div", "pending-meta");
      const subRow = element("div", "pending-sub");
      subRow.append(
        element(
          "span",
          "",
          item.width && item.height
            ? `${item.width}×${item.height} · ${index + 1}.jpg`
            : `${Math.round(item.size / 1024)} KB · ${index + 1}.jpg`
        )
      );
      const kind = item.kind || classifyWallpaper(item.width, item.height);
      const tagText = wallpaperKindTag(kind);
      if (tagText) {
        const mismatch = isWallpaperMismatched(kind);
        subRow.append(
          element(
            "span",
            `orient-tag${mismatch ? " mismatch" : ""}`,
            mismatch ? `${tagText} · 不适配` : tagText
          )
        );
      }
      meta.append(element("div", "pending-name", item.name), subRow);
      const actions = element("div", "pending-actions");
      const up = element("button", "", "上移");
      up.type = "button";
      up.disabled = index === 0;
      up.addEventListener("click", () => {
        [state.pending[index - 1], state.pending[index]] = [
          state.pending[index],
          state.pending[index - 1],
        ];
        renderPending();
      });
      const down = element("button", "", "下移");
      down.type = "button";
      down.disabled = index === state.pending.length - 1;
      down.addEventListener("click", () => {
        [state.pending[index + 1], state.pending[index]] = [
          state.pending[index],
          state.pending[index + 1],
        ];
        renderPending();
      });
      const remove = element("button", "remove-btn", "移除");
      remove.type = "button";
      remove.addEventListener("click", () => {
        URL.revokeObjectURL(item.previewUrl);
        state.pending.splice(index, 1);
        renderPending();
      });
      actions.append(up, down, remove);
      card.append(thumb, meta, actions);
      root.append(card);
    });
  }

  function clearPending() {
    for (const item of state.pending) {
      URL.revokeObjectURL(item.previewUrl);
    }
    state.pending = [];
    renderPending();
    $("#image-input").value = "";
  }

  async function createGroup(event) {
    event.preventDefault();
    if (state.busy) return;
    const title = $("#title").value.trim();
    if (!title) {
      setNotice("请先填写标题。");
      return;
    }
    const pending = state.pending.slice();
    if (!pending.length) {
      setNotice("请先选择至少一张图片。");
      return;
    }

    studioLog(
      "INFO",
      `create start: title=${title}; images=${pending.length}`
    );
    setBusy(true);
    setNotice("");
    setProgress("#create-progress", 0);
    setLog("#create-log", "", false);
    const logLines = [];
    let folder = "";
    try {
      await ensureBaseDirs();
      folder = await chooseGroupName(title);
      const dir = groupDir(folder);
      const cache = groupCacheDir(folder);
      await exec(`mkdir -p ${q(dir)} ${q(cache)}`);
      logLines.push(`创建 ${folder}`);
      studioLog("INFO", `create folder: ${folder}`);

      const rels = [];
      for (let i = 0; i < pending.length; i += 1) {
        const item = pending[i];
        const rel = `${i + 1}.jpg`;
        logLines.push(`处理 ${i + 1}/${pending.length}: ${item.name}`);
        setLog("#create-log", logLines.join("\n"));
        studioLog(
          "DEBUG",
          `image ${i + 1}/${pending.length}: ${item.name} (${item.size} bytes)`
        );
        const sourceBlob = await imageBlob(item.file);
        const fullBlob = await resizeBlob(sourceBlob, MAX_DIM, JPEG_QUALITY);
        await writeBlob(`${dir}/${rel}`, fullBlob);
        const thumbBlob = await resizeBlob(fullBlob, THUMB_DIM, THUMB_QUALITY);
        await writeBlob(`${cache}/${rel}`, thumbBlob);
        rels.push(rel);
        setProgress(
          "#create-progress",
          ((i + 1) / pending.length) * 90
        );
      }

      const config = buildConfig(
        title,
        $("#subtitle").value.trim(),
        "",
        $("#random-order").checked,
        rels
      );
      await writeText(
        `${dir}/wallpaper_config.json`,
        JSON.stringify(config, null, 2)
      );
      studioLog(
        "INFO",
        `config written: ${dir}/wallpaper_config.json`
      );
      setProgress("#create-progress", 95);
      const mapped = await exec(`sh ${q(`${MODULE_DIR}/apply_mapping.sh`)}`);
      logExec("create apply_mapping", mapped);
      logLines.push(formatResult(mapped));
      setLog("#create-log", logLines.join("\n"));
      setProgress("#create-progress", 100);
      clearPending();
      $("#create-form").reset();
      await loadGroups();
      await refreshStatus();
      switchTab("library");
      const needsReboot =
        mapped.stdout.includes("Reboot to apply") || state.metaMode === "metamodule";
      if (needsReboot) {
        setNotice(`壁纸集 ${folder} 已创建并同步，需重启设备后生效。`, "ok");
        openRebootModal(`新建壁纸集 ${folder}`);
      } else {
        setNotice(
          `壁纸集 ${folder} 已创建。点“刷新选择器”让壁纸选择器重新扫描；仍不显示再重启。`,
          "ok"
        );
      }
      studioLog("INFO", `create done: ${folder}`);
    } catch (error) {
      studioLog("ERROR", `create failed: ${error.stack || error.message}`);
      logLines.push(`ERROR: ${error.message}`);
      setLog("#create-log", logLines.join("\n"));
      setNotice(`创建失败：${error.message}`);
      if (folder) {
        await exec(
          `rm -rf ${q(groupDir(folder))} ${q(groupCacheDir(folder))} 2>/dev/null || true`
        );
      }
    } finally {
      setBusy(false);
      setTimeout(() => setProgress("#create-progress", null), 1200);
    }
  }

  function nmLookupShell() {
    return (
      `NM="/data/adb/modules/nomount/bin/nm"; ` +
      `if [ ! -x "$NM" ]; then ` +
      `for c in /data/adb/modules/*/bin/nm; do [ -x "$c" ] && NM="$c" && break; done; ` +
      `fi`
    );
  }

  function metaLookupShell() {
    return (
      `META_NAME=""; META_VER=""; ` +
      `for p in /data/adb/modules/*/module.prop; do ` +
      `[ -f "$p" ] || continue; d="\${p%/*}"; ` +
      `[ -f "$d/disable" ] && continue; [ -f "$d/remove" ] && continue; ` +
      `if grep -qE '^metamodule=(1|true)$' "$p" 2>/dev/null; then ` +
      `META_NAME=$(grep -E '^name=' "$p" 2>/dev/null | head -n 1 | cut -d'=' -f2-); ` +
      `META_VER=$(grep -E '^version=' "$p" 2>/dev/null | head -n 1 | cut -d'=' -f2-); ` +
      `[ -z "$META_NAME" ] && META_NAME="\${d##*/}"; break; fi; done`
    );
  }

  function nextImageIndex(group) {
    let max = 0;
    for (const image of group.images || []) {
      const m = /^(\d+)\.[^.]+$/.exec(image.file || "");
      if (m) max = Math.max(max, Number.parseInt(m[1], 10));
    }
    return max + 1;
  }

  async function addImagesToGroup(group, files) {
    if (!group || group.readonly || state.busy) return;
    const incoming = [];
    for (const file of Array.from(files || [])) {
      if (
        !String(file.type || "").startsWith("image/") &&
        !isImageName(file.name)
      ) {
        continue;
      }
      let width = 0;
      let height = 0;
      try {
        const bitmap = await bitmapFromBlob(file);
        width = bitmap.width || bitmap.naturalWidth || 0;
        height = bitmap.height || bitmap.naturalHeight || 0;
        if (bitmap.close) bitmap.close();
      } catch (error) {
        console.warn("Cannot read image size", file.name, error);
      }
      incoming.push({
        file,
        name: file.name,
        size: file.size,
        width,
        height,
        kind: classifyWallpaper(width, height),
      });
    }
    if (!incoming.length) return;

    const analysis = analyzeWallpapers(incoming);
    let toAdd = incoming;
    let choice = "all";
    if (analysis.mismatched.length > 0) {
      choice = await promptResolutionMismatch(analysis, "所选图片");
      if (choice === "cancel") {
        setNotice("已取消添加不适配的壁纸。");
        return;
      }
      if (choice === "matched") {
        toAdd = analysis.matched;
      }
    }
    if (!toAdd.length) {
      setNotice("没有匹配当前设备分辨率的壁纸可添加。");
      return;
    }

    studioLog("INFO", `add images to ${group.name}: count=${toAdd.length}`);
    setBusy(true);
    setNotice("");
    setProgress("#detail-progress", 0);
    try {
      const dir = group.dir || groupDir(group.name);
      const cache = groupCacheDir(group.name);
      await exec(`mkdir -p ${q(dir)} ${q(cache)}`);

      const config = cloneConfig(group.config);
      if (!Array.isArray(config.wallpapers)) config.wallpapers = [];
      const existingRels = new Set(group.images.map((item) => item.rel));
      let nextNum = nextImageIndex(group);

      for (let i = 0; i < toAdd.length; i += 1) {
        while (existingRels.has(`${nextNum}.jpg`)) nextNum += 1;
        const rel = `${nextNum}.jpg`;
        nextNum += 1;
        existingRels.add(rel);

        const sourceBlob = await imageBlob(toAdd[i].file);
        const fullBlob = await resizeBlob(sourceBlob, MAX_DIM, JPEG_QUALITY);
        await writeBlob(`${dir}/${rel}`, fullBlob);
        const thumbBlob = await resizeBlob(fullBlob, THUMB_DIM, THUMB_QUALITY);
        await writeBlob(`${cache}/${rel}`, thumbBlob);

        config.wallpapers.push({
          thumbPath: `./${rel}`,
          originPath: `./${rel}`,
          type: "wallpaper",
        });
        setProgress("#detail-progress", ((i + 1) / toAdd.length) * 88);
      }

      config.count = config.wallpapers.length;
      config.slideCount = config.wallpapers.length;
      await writeText(
        `${dir}/wallpaper_config.json`,
        JSON.stringify(config, null, 2)
      );
      setProgress("#detail-progress", 94);
      const mapped = await exec(`sh ${q(`${MODULE_DIR}/apply_mapping.sh`)}`);
      logExec("add images apply_mapping", mapped);
      setProgress("#detail-progress", 100);

      await loadGroups();
      await refreshStatus();
      const updated = state.groups.find((g) => g.name === group.name);
      if (updated) await openDetail(updated);

      const skipNote =
        choice === "matched"
          ? `（已跳过 ${analysis.mismatched.length} 张不适配）`
          : "";
      const needsReboot =
        mapped.stdout.includes("Reboot to apply") || state.metaMode === "metamodule";
      if (needsReboot) {
        setNotice(`已向 ${group.title} 添加 ${toAdd.length} 张壁纸${skipNote}，需重启设备后生效。`, "ok");
        openRebootModal(`向壁纸集 ${group.name} 添加 ${toAdd.length} 张壁纸`);
      } else {
        setNotice(`已向 ${group.title} 添加 ${toAdd.length} 张壁纸${skipNote}，点“刷新选择器”即可生效。`, "ok");
      }
      studioLog("INFO", `add images done: ${group.name} (+${toAdd.length})`);
    } catch (error) {
      studioLog("ERROR", `add images failed: ${error.stack || error.message}`);
      setNotice(`添加图片失败：${error.message}`);
    } finally {
      setBusy(false);
      setTimeout(() => setProgress("#detail-progress", null), 1000);
    }
  }

  async function deleteImageFromGroup(group, imageIndex) {
    if (!group || group.readonly || state.busy) return;
    const image = group.images && group.images[imageIndex];
    if (!image) return;
    if (group.images.length <= 1) {
      setNotice("壁纸集至少需要保留 1 张图片；如需移除整个壁纸集，请点击底部「删除此集」。");
      return;
    }
    if (!window.confirm(`确定从「${group.title}」中删除 ${image.file} 吗？`)) return;

    studioLog("INFO", `delete image from ${group.name}: ${image.rel}`);
    setBusy(true);
    try {
      const dir = group.dir || groupDir(group.name);
      const cache = groupCacheDir(group.name);
      const config = cloneConfig(group.config);
      const list = Array.isArray(config.wallpapers) ? config.wallpapers : [];

      let removePos = -1;
      let validSeen = 0;
      for (let i = 0; i < list.length; i += 1) {
        const raw = (list[i] && (list[i].originPath || list[i].thumbPath)) || "";
        const rel = normalizeRel(raw);
        if (!rel) continue;
        if (validSeen === imageIndex) {
          removePos = i;
          break;
        }
        validSeen += 1;
      }
      if (removePos < 0) {
        throw new Error("未在配置中找到对应图片记录");
      }

      list.splice(removePos, 1);
      config.wallpapers = list;
      config.count = list.length;
      config.slideCount = list.length;

      await writeText(
        `${dir}/wallpaper_config.json`,
        JSON.stringify(config, null, 2)
      );

      const stillReferenced = list.some((entry) => {
        const raw = (entry && (entry.originPath || entry.thumbPath)) || "";
        return normalizeRel(raw) === image.rel;
      });
      if (!stillReferenced) {
        await exec(
          `rm -f ${q(`${dir}/${image.rel}`)} ${q(`${cache}/${image.rel}`)} 2>/dev/null || true`
        );
      }

      const mapped = await exec(`sh ${q(`${MODULE_DIR}/apply_mapping.sh`)}`);
      logExec("delete image apply_mapping", mapped);

      await loadGroups();
      await refreshStatus();
      const updated = state.groups.find((g) => g.name === group.name);
      if (updated) {
        await openDetail(updated);
      } else {
        closeDetail();
      }

      const needsReboot =
        mapped.stdout.includes("Reboot to apply") || state.metaMode === "metamodule";
      if (needsReboot) {
        setNotice(`已删除 ${image.file}，重启设备后生效。`, "ok");
        openRebootModal(`从壁纸集 ${group.name} 删除 ${image.file}`);
      } else {
        setNotice(`已从 ${group.title} 删除 ${image.file}。`, "ok");
      }
      studioLog("INFO", `delete image done: ${group.name}/${image.rel}`);
    } catch (error) {
      studioLog("ERROR", `delete image failed: ${error.stack || error.message}`);
      setNotice(`删除图片失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function deleteGroup(group) {
    if (!group || group.readonly) return;
    if (!window.confirm(`确定删除 ${group.title}（${group.name}）吗？`)) return;
    studioLog("INFO", `delete group: ${group.name}`);
    setBusy(true);
    try {
      const result = await exec(
        [
          `rm -rf ${q(groupDir(group.name))} ${q(groupCacheDir(group.name))}`,
          `sh ${q(`${MODULE_DIR}/apply_mapping.sh`)}`,
        ].join("; ")
      );
      if (result.errno !== 0) throw new Error(result.stderr.trim());
      logExec("delete group", result);
      closeDetail();
      await loadGroups();
      if (state.metaMode === "metamodule") {
        setNotice(`已删除 ${group.name}，重启设备后同步移除挂载。`, "ok");
        openRebootModal(`删除壁纸集 ${group.name}`);
      } else {
        setNotice(`已删除 ${group.name}。`, "ok");
      }
    } catch (error) {
      studioLog("ERROR", `delete failed: ${error.stack || error.message}`);
      setNotice(`删除失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  function cloneConfig(config) {
    return JSON.parse(JSON.stringify(config));
  }

  async function collectGroupFiles(group, progress) {
    const files = [];
    const config = cloneConfig(group.config);
    const entries = [];
    const baseDir = group.dir || groupDir(group.name);
    for (let i = 0; i < group.images.length; i += 1) {
      const image = group.images[i];
      const path = `${baseDir}/${image.rel}`;
      try {
        const bytes = await readFileBytes(path);
        files.push({ name: `${group.name}/${image.rel}`, data: bytes });
        const entry = Object.assign({}, image.entry || {}, {
          thumbPath: `./${image.rel}`,
          originPath: `./${image.rel}`,
        });
        if (entry.maskPath) {
          const mask = normalizeRel(entry.maskPath);
          if (mask) {
            try {
              const maskBytes = await readFileBytes(
                `${baseDir}/${mask}`
              );
              files.push({ name: `${group.name}/${mask}`, data: maskBytes });
              entry.maskPath = `./${mask}`;
            } catch (error) {
              delete entry.maskPath;
            }
          } else {
            delete entry.maskPath;
          }
        }
        entries.push(entry);
      } catch (error) {
        console.warn("Skip missing image", path, error);
      }
      if (progress) progress(i + 1, group.images.length);
    }
    config.wallpapers = entries;
    config.count = entries.length;
    config.slideCount = entries.length;
    files.unshift({
      name: `${group.name}/wallpaper_config.json`,
      data: new TextEncoder().encode(JSON.stringify(config, null, 2)),
    });
    return files;
  }

  function showDownload(blob, name, selector) {
    const root = $(selector || "#downloads");
    if (!root) return;
    const link = element("a", "btn small", `下载 ${name}`);
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.addEventListener("click", () => {
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    });
    root.append(link);
  }

  let overwriteResolver = null;

  function resolveOverwriteModal(choice) {
    const modal = $("#overwrite-modal");
    if (modal) modal.classList.add("hidden");
    const resolver = overwriteResolver;
    overwriteResolver = null;
    if (resolver) resolver(choice || "cancel");
  }

  function promptOverwrite(path, filename) {
    const modal = $("#overwrite-modal");
    const desc = $("#overwrite-desc");
    const msg = `${path} 已存在同名文件，是否覆盖原文件？`;
    if (!modal || !desc) {
      return Promise.resolve(window.confirm(msg) ? "replace" : "cancel");
    }
    desc.textContent = `${DOWNLOAD_DIR}/${filename} 已存在，请选择覆盖原文件或另存为带时间戳的新文件：`;
    modal.classList.remove("hidden");
    return new Promise((resolve) => {
      overwriteResolver = resolve;
    });
  }

  async function resolveExportTarget(dir, baseName) {
    const fullPath = `${dir}/${baseName}`;
    const exists = await pathExists(fullPath);
    if (!exists) {
      return { name: baseName, path: fullPath, cancelled: false };
    }
    const choice = await promptOverwrite(fullPath, baseName);
    if (choice === "cancel") {
      return { name: baseName, path: fullPath, cancelled: true };
    }
    if (choice === "rename") {
      const dot = baseName.lastIndexOf(".");
      const stem = dot > 0 ? baseName.slice(0, dot) : baseName;
      const ext = dot > 0 ? baseName.slice(dot) : "";
      const newName = `${stem}_${timestamp()}${ext}`;
      return { name: newName, path: `${dir}/${newName}`, cancelled: false };
    }
    return { name: baseName, path: fullPath, cancelled: false };
  }

  function setExportProgress(value) {
    setProgress("#tool-progress", value);
    const detailOpen = !$("#detail").classList.contains("hidden");
    if (detailOpen || value === null) {
      setProgress("#detail-progress", value);
    }
  }

  async function exportGroups(groups) {
    if (state.busy) return;
    if (!groups.length) {
      setNotice("没有可导出的壁纸集。");
      return;
    }
    studioLog(
      "INFO",
      `export start: ${groups.map((group) => group.name).join(", ")}`
    );
    setBusy(true);
    setNotice("");
    $("#downloads").replaceChildren();
    setExportProgress(0);
    const lines = [];
    try {
      const defaultName =
        groups.length === 1
          ? `${groups[0].name}.zip`
          : `HyperOS_WallKit_${timestamp()}.zip`;
      const target = await resolveExportTarget(DOWNLOAD_DIR, defaultName);
      if (target.cancelled) {
        setNotice("已取消导出。");
        return;
      }

      const files = [];
      const totalImages = groups.reduce((sum, group) => sum + group.images.length, 0);
      let done = 0;
      for (const group of groups) {
        lines.push(`导出 ${group.name}`);
        const groupFiles = await collectGroupFiles(group, (current) => {
          done += 1;
          setExportProgress(totalImages ? (done / totalImages) * 85 : 50);
        });
        files.push(...groupFiles);
      }
      setExportProgress(90);
      const zipBytes = Zip.createZip(files);
      await writeBase64(target.path, await bytesToBase64(zipBytes), (ratio) => {
        setExportProgress(90 + ratio * 9);
      });
      setExportProgress(100);
      lines.push(`已写入 ${target.path}`);
      showDownload(new Blob([zipBytes], { type: "application/zip" }), target.name);
      setNotice(`导出成功：${target.path}`, "ok");
      studioLog("INFO", `export zip -> ${target.path}`);
    } catch (error) {
      studioLog("ERROR", `export failed: ${error.stack || error.message}`);
      lines.push(`ERROR: ${error.message}`);
      setNotice(`导出失败：${error.message}`, "bad");
    } finally {
      setBusy(false);
      setTimeout(() => setExportProgress(null), 1200);
    }
  }

  async function exportJson(group) {
    if (!group || state.busy) return;
    studioLog("INFO", `export json: ${group.name}`);
    setBusy(true);
    try {
      const target = await resolveExportTarget(DOWNLOAD_DIR, `${group.name}.json`);
      if (target.cancelled) {
        setNotice("已取消导出 JSON。");
        return;
      }
      const baseDir = group.dir || groupDir(group.name);
      const text = await readText(`${baseDir}/wallpaper_config.json`);
      $("#downloads").replaceChildren();
      await writeText(target.path, text);
      showDownload(new Blob([text], { type: "application/json" }), target.name);
      setNotice(`JSON 导出成功：${target.path}`, "ok");
      studioLog("INFO", `export json -> ${target.path}`);
    } catch (error) {
      studioLog("ERROR", `export json failed: ${error.stack || error.message}`);
      setNotice(`导出 JSON 失败：${error.message}`, "bad");
    } finally {
      setBusy(false);
    }
  }

  function naturalCompare(a, b) {
    return String(a).localeCompare(String(b), undefined, { numeric: true });
  }

  function mimeFromName(name) {
    const ext = String(name).split(".").pop().toLowerCase();
    if (ext === "png") return "image/png";
    if (ext === "webp") return "image/webp";
    if (ext === "avif") return "image/avif";
    if (ext === "gif") return "image/gif";
    return "image/jpeg";
  }

  function isImageName(name) {
    return /\.(jpe?g|png|webp|avif|gif|bmp)$/i.test(name);
  }

  function normalizeConfigForImport(config, available) {
    const base =
      config && typeof config === "object" && !Array.isArray(config)
        ? config
        : { title: String(config || "") };
    const next = cloneConfig(base);
    const entries = Array.isArray(next.wallpapers) ? next.wallpapers : [];
    const kept = [];
    for (const entry of entries) {
      const origin = normalizeRel(entry.originPath || entry.thumbPath);
      const thumb = normalizeRel(entry.thumbPath || entry.originPath);
      if (!origin && !thumb) continue;
      let rel = available.has(origin) ? origin : available.has(thumb) ? thumb : null;
      if (!rel) {
        const fallback = basename(origin || thumb || "");
        if (fallback && available.has(fallback)) rel = fallback;
      }
      if (!rel) continue;
      const copy = Object.assign({}, entry, {
        thumbPath: `./${rel}`,
        originPath: `./${rel}`,
      });
      if (entry.maskPath) {
        const mask = normalizeRel(entry.maskPath);
        if (mask && available.has(mask)) copy.maskPath = `./${mask}`;
        else delete copy.maskPath;
      }
      kept.push(copy);
    }
    next.wallpapers = kept;
    next.count = kept.length;
    next.slideCount = kept.length;
    return next;
  }

  function buildConfigFromFiles(title, imageRels) {
    return buildConfig(title, "", "", false, imageRels);
  }

  async function importZipFile(file) {
    if (!file) {
      setNotice("请先选择 ZIP 文件。");
      return;
    }
    studioLog(
      "INFO",
      `zip import start: ${file.name}; ${file.size} bytes`
    );
    if (file.size > 300 * 1024 * 1024) {
      setNotice(`ZIP 超过 300MB，建议解压后手动复制到 ${CUSTOM_DIR}。`);
      return;
    }
    if (state.busy) return;
    setBusy(true);
    setNotice("");
    setProgress("#tool-progress", 0);
    const lines = [];
    try {
      lines.push(`读取 ${file.name}`);
      const entries = await Zip.readZip(await file.arrayBuffer());
      studioLog("INFO", `zip entries: ${entries.length}`);
      const files = entries
        .map((entry) => ({
          name: String(entry.name || "").replace(/\\/g, "/"),
          data: entry.data,
        }))
        .filter(
          (entry) =>
            entry.name &&
            !entry.name.startsWith("__MACOSX/") &&
            !entry.name.split("/").some((part) => part === "..") &&
            !entry.name.startsWith("/")
        );
      if (!files.length) throw new Error("ZIP 中没有可用文件");

      // Inspect image resolutions inside ZIP before writing to disk
      const zipImages = [];
      let inspectFailed = 0;
      for (const entry of files) {
        if (!isImageName(entry.name)) continue;
        try {
          const bitmap = await bitmapFromBlob(
            new Blob([entry.data], { type: mimeFromName(entry.name) })
          );
          const width = bitmap.width || bitmap.naturalWidth || 0;
          const height = bitmap.height || bitmap.naturalHeight || 0;
          if (bitmap.close) bitmap.close();
          if (width && height) {
            zipImages.push({
              name: entry.name,
              width,
              height,
              kind: classifyWallpaper(width, height),
            });
          } else {
            inspectFailed += 1;
            studioLog("WARN", `zip inspect empty size: ${entry.name}`);
          }
        } catch (error) {
          inspectFailed += 1;
          console.warn("Cannot inspect ZIP image size", entry.name, error);
          studioLog("WARN", `zip inspect failed (${entry.name}): ${error.message}`);
        }
      }
      const zipAnalysis = analyzeWallpapers(zipImages);
      studioLog(
        "INFO",
        `zip inspect (${state.deviceType}): total=${zipImages.length}, tablet=${zipAnalysis.tablet}, phone=${zipAnalysis.phone}, universal=${zipAnalysis.universal}, matched=${zipAnalysis.matched.length}, mismatched=${zipAnalysis.mismatched.length}, failed=${inspectFailed}`
      );
      let zipImportChoice = "all";
      const excludedZipNames = new Set();
      if (zipAnalysis.mismatched.length > 0) {
        zipImportChoice = await promptResolutionMismatch(zipAnalysis, "ZIP 壁纸包");
        if (zipImportChoice === "cancel") {
          setNotice("已取消导入 ZIP 壁纸包。");
          studioLog("INFO", `zip import cancelled by user due to resolution mismatch: ${file.name}`);
          return;
        }
        if (zipImportChoice === "matched") {
          for (const item of zipAnalysis.mismatched) {
            excludedZipNames.add(item.name);
          }
          studioLog("INFO", `zip import matched-only: skipping ${excludedZipNames.size} mismatched image(s)`);
        }
      }

      const rootConfig = files.find((entry) => entry.name === "wallpaper_config.json");
      const groups = new Map();
      for (const entry of files) {
        const parts = entry.name.split("/");
        if (parts.length === 1) {
          if (rootConfig || isImageName(entry.name)) {
            if (!groups.has("__root__")) groups.set("__root__", []);
            groups.get("__root__").push({ ...entry, rel: entry.name });
          }
          continue;
        }
        const top = parts[0];
        if (!groups.has(top)) groups.set(top, []);
        groups.get(top).push({ ...entry, rel: parts.slice(1).join("/") });
      }

      let imported = 0;
      let index = 0;
      for (const [top, groupEntries] of groups.entries()) {
        index += 1;
        setProgress("#tool-progress", (index / groups.size) * 20);
        const configEntry = groupEntries.find(
          (entry) => entry.rel === "wallpaper_config.json"
        );
        let config = null;
        if (configEntry) {
          try {
            config = JSON.parse(
              new TextDecoder("utf-8")
                .decode(configEntry.data)
                .replace(/^\uFEFF/, "")
            );
          } catch (error) {
            lines.push(`跳过 ${top}: JSON 无法解析`);
            studioLog("WARN", `zip import skip ${top}: invalid JSON`);
            continue;
          }
        }

        const available = new Set(
          groupEntries
            .map((entry) => entry.rel)
            .filter((rel) => rel && rel !== "wallpaper_config.json")
        );
        const title =
          (config && String(config.title || "")) ||
          (top === "__root__"
            ? file.name.replace(/\.zip$/i, "")
            : top);

        let target = await chooseGroupName(title, top === "__root__" ? "" : top);
        const targetDir = groupDir(target);
        const targetCache = groupCacheDir(target);
        await exec(`mkdir -p ${q(targetDir)} ${q(targetCache)}`);
        lines.push(`导入 ${top} -> ${target}`);
        studioLog("INFO", `zip import: ${top} -> ${target}`);

        const written = new Set();
        for (const entry of groupEntries) {
          if (entry.rel === "wallpaper_config.json") continue;
          if (excludedZipNames.has(entry.name)) continue;
          const rel = normalizeRel(entry.rel);
          if (!rel) continue;
          await writeBase64(`${targetDir}/${rel}`, await bytesToBase64(entry.data));
          written.add(rel);
        }

        if (config) {
          config = normalizeConfigForImport(config, written);
        } else {
          const imageRels = Array.from(written)
            .filter((rel) => isImageName(rel))
            .sort(naturalCompare);
          if (!imageRels.length) {
            lines.push(`跳过 ${top}: 没有图片`);
            studioLog("WARN", `zip import skip ${top}: no images`);
            await exec(`rm -rf ${q(targetDir)} ${q(targetCache)} 2>/dev/null || true`);
            continue;
          }
          config = buildConfigFromFiles(title, imageRels);
        }

        if (!config.wallpapers.length) {
          lines.push(`跳过 ${top}: wallpaper_config.json 没有有效图片`);
          studioLog("WARN", `zip import skip ${top}: no valid wallpapers`);
          await exec(`rm -rf ${q(targetDir)} ${q(targetCache)} 2>/dev/null || true`);
          continue;
        }

        for (let i = 0; i < config.wallpapers.length; i += 1) {
          const entry = config.wallpapers[i];
          const rel = normalizeRel(entry.originPath || entry.thumbPath);
          if (!rel) continue;
          const source = groupEntries.find((item) => item.rel === rel);
          if (!source) continue;
          try {
            const thumb = await resizeBlob(
              new Blob([source.data], { type: mimeFromName(rel) }),
              THUMB_DIM,
              THUMB_QUALITY
            );
            await writeBlob(`${targetCache}/${rel}`, thumb);
          } catch (error) {
            console.warn("Cannot create thumbnail", rel, error);
          }
          setProgress(
            "#tool-progress",
            20 + ((index - 1 + (i + 1) / config.wallpapers.length) / groups.size) * 65
          );
        }

        await writeText(
          `${targetDir}/wallpaper_config.json`,
          JSON.stringify(config, null, 2)
        );
        imported += 1;
      }

      if (!imported) throw new Error("没有导入任何壁纸集");
      setProgress("#tool-progress", 92);
      const mapped = await exec(`sh ${q(`${MODULE_DIR}/apply_mapping.sh`)}`);
      logExec("zip import apply_mapping", mapped);
      lines.push(formatResult(mapped));
      await loadGroups();
      await refreshStatus();
      switchTab("library");
      const zipTypeNote =
        zipImportChoice === "matched"
          ? `（仅导入适配壁纸，已跳过 ${excludedZipNames.size} 张不适配）`
          : zipImages.length
          ? `（识别为 ${describeWallpaperTypes(zipAnalysis)}）`
          : "";
      const needsReboot =
        mapped.stdout.includes("Reboot to apply") || state.metaMode === "metamodule";
      if (needsReboot) {
        setNotice(`已导入 ${imported} 个壁纸集${zipTypeNote}并同步，需重启设备后生效。`, "ok");
        openRebootModal(`导入 ${imported} 个壁纸集`);
      } else {
        setNotice(
          `已导入 ${imported} 个壁纸集${zipTypeNote}。点“刷新选择器”让选择器重新扫描。`,
          "ok"
        );
      }
      setProgress("#tool-progress", 100);
      studioLog("INFO", `zip import done: ${imported} group(s)`);
    } catch (error) {
      studioLog("ERROR", `zip import failed: ${error.stack || error.message}`);
      lines.push(`ERROR: ${error.message}`);
      setNotice(`导入失败：${error.message}`);
    } finally {
      setBusy(false);
      $("#import-input").value = "";
      const label = $("#import-filename");
      if (label) label.textContent = "未选择文件";
      setTimeout(() => setProgress("#tool-progress", null), 1200);
    }
  }

  async function cleanCache() {
    if (state.busy) return;
    studioLog("INFO", "clean preview cache");
    setBusy(true);
    try {
      await exec(
        `rm -rf ${q(CACHE_DIR)}/* 2>/dev/null; mkdir -p ${q(CACHE_DIR)}`
      );
      await loadGroups();
      setNotice("预览缓存已清理。", "ok");
      studioLog("INFO", "preview cache cleaned");
    } catch (error) {
      studioLog("ERROR", `clean cache failed: ${error.stack || error.message}`);
      setNotice(`清理缓存失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function applyMapping() {
    if (!bridge) return;
    studioLog("INFO", "apply mapping");
    setBusy(true);
    try {
      const result = await exec(`sh ${q(`${MODULE_DIR}/apply_mapping.sh`)}`);
      logExec("apply_mapping", result);
      await refreshStatus();
      if (result.errno === 0) {
        const needsReboot =
          result.stdout.includes("Reboot to apply") || state.metaMode === "metamodule";
        if (needsReboot) {
          setNotice("已同步到元模块挂载目录，重启设备后生效。", "ok");
          openRebootModal("应用元模块映射");
        } else {
          setNotice("NoMount 映射已实时应用。", "ok");
        }
      } else {
        setNotice("映射失败，请检查是否已安装元模块。", "bad");
      }
    } catch (error) {
      studioLog("ERROR", `apply mapping failed: ${error.stack || error.message}`);
      setNotice(`映射失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function refreshWallpaperPicker() {
    if (!bridge || state.busy) return;
    if (
      !window.confirm(
        "刷新会重启 MiWallpaper，动态壁纸可能短暂中断。继续吗？"
      )
    ) {
      return;
    }
    studioLog("INFO", "refresh wallpaper picker start");
    setBusy(true);
    setNotice("");
    try {
      const result = await exec(
        `sh ${q(`${MODULE_DIR}/refresh_picker.sh`)}`
      );
      logExec("refresh_picker", result);
      await refreshStatus();
      if (result.errno === 0) {
        if (state.metaMode === "metamodule") {
          setNotice("已清理缓存并同步挂载目录，重启设备后生效。", "ok");
          openRebootModal("刷新壁纸缓存与映射");
        } else {
          setNotice(
            "已静默清理壁纸缓存并应用映射，前往系统「壁纸与个性化」即可查看。",
            "ok"
          );
        }
      } else {
        setNotice(
          `刷新失败（exit ${result.errno}），请查看日志页或重启。`,
          "bad"
        );
      }
      studioLog("INFO", `refresh wallpaper picker exit ${result.errno}`);
    } catch (error) {
      studioLog(
        "ERROR",
        `refresh wallpaper picker failed: ${error.stack || error.message}`
      );
      setNotice(`刷新壁纸选择器失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function refreshStatus() {
    if (!bridge) {
      setHealth("仅预览", "warn");
      return;
    }
    try {
      const command = [
        "echo '== wallpaper_group =='",
        "ls -ld /product/media/wallpaper/wallpaper_group 2>&1 || true",
        "echo",
        "echo '== Metamodule =='",
        nmLookupShell(),
        metaLookupShell(),
        `if [ -x "$NM" ]; then echo "MODE=nomount"; "$NM" version 2>&1; elif [ -n "$META_NAME" ]; then echo "MODE=metamodule"; echo "META=$META_NAME $META_VER"; else echo "MODE=none"; fi`,
      ].join("; ");
      const result = await exec(command);
      state.lastStatus = formatResult(result);
      const hasPath = result.stdout.includes("wallpaper_group");
      const isNoMount = result.stdout.includes("MODE=nomount");
      const isMeta = result.stdout.includes("MODE=metamodule");
      const metaMatch = /^META=(.*)$/m.exec(result.stdout);
      state.metaLabel = metaMatch ? metaMatch[1].trim() : isNoMount ? "NoMount" : "";
      state.metaMode = isNoMount ? "nomount" : isMeta ? "metamodule" : "none";
      if (hasPath && isNoMount) {
        setHealth("NoMount 可用", "ok");
      } else if (hasPath && isMeta) {
        setHealth("元模块可用", "ok");
      } else if (hasPath) {
        setHealth("缺少元模块", "warn");
      } else {
        setHealth("等待映射", "warn");
      }
    } catch (error) {
      studioLog("ERROR", `status failed: ${error.stack || error.message}`);
      setHealth("状态未知", "warn");
    }
  }

  let aboutLoaded = false;
  async function loadAboutInfo() {
    const deviceNode = $("#about-device");
    const androidNode = $("#about-android");
    const osNode = $("#about-os");
    const nmNode = $("#about-nm-ver");
    if (!deviceNode || !androidNode || !osNode || !nmNode) return;
    if (!bridge) {
      deviceNode.textContent = "预览设备";
      androidNode.textContent = "预览模式";
      osNode.textContent = "HyperOS 4";
      nmNode.textContent = "未连接 KSU 接口";
      return;
    }
    if (aboutLoaded) return;
    try {
      const cmd = [
        `dev=$(getprop ro.product.marketname 2>/dev/null)`,
        `[ -z "$dev" ] && dev=$(getprop ro.product.odm.marketname 2>/dev/null)`,
        `[ -z "$dev" ] && dev=$(getprop ro.product.vendor.marketname 2>/dev/null)`,
        `model=$(getprop ro.product.model 2>/dev/null)`,
        `if [ -n "$dev" ] && [ -n "$model" ] && [ "$dev" != "$model" ]; then echo "DEVICE=$dev ($model)"; elif [ -n "$dev" ]; then echo "DEVICE=$dev"; else echo "DEVICE=$model"; fi`,
        `echo "CHAR=$(getprop ro.build.characteristics 2>/dev/null)"`,
        `echo "WMSIZE=$(wm size 2>/dev/null | head -n 1)"`,
        `echo "ANDROID=$(getprop ro.build.version.release 2>/dev/null)"`,
        `os=$(getprop ro.build.version.incremental 2>/dev/null)`,
        `[ -z "$os" ] && os=$(getprop ro.mi.os.version.incremental 2>/dev/null)`,
        `[ -z "$os" ] && os=$(getprop ro.build.display.id 2>/dev/null)`,
        `echo "OS=$os"`,
        nmLookupShell(),
        metaLookupShell(),
        `if [ -x "$NM" ]; then echo "META=NoMount ($("$NM" version 2>/dev/null | head -n 1))"; elif [ -n "$META_NAME" ]; then echo "META=$META_NAME $META_VER"; else echo "META=未安装"; fi`,
      ].join("; ");
      const res = await exec(cmd);
      const map = {};
      for (const line of res.stdout.split(/\r?\n/)) {
        const idx = line.indexOf("=");
        if (idx > 0) map[line.slice(0, idx)] = line.slice(idx + 1).trim();
      }
      deviceNode.textContent = map.DEVICE || "未知设备";
      androidNode.textContent = map.ANDROID || "未知";
      osNode.textContent = map.OS || "未知";
      nmNode.textContent = map.META || "未安装";
      applyDeviceFormFactor(map.DEVICE, map.CHAR, map.WMSIZE);
      aboutLoaded = true;
    } catch (error) {
      studioLog("WARN", `loadAboutInfo failed: ${error.message}`);
    }
  }

  function setupTabs() {
    for (const tab of $$(".tab")) {
      tab.addEventListener("click", () => switchTab(tab.dataset.tab));
    }
    for (const button of $$("[data-goto]")) {
      button.addEventListener("click", () => switchTab(button.dataset.goto));
    }
  }

  function setupEvents() {
    $("#create-form").addEventListener("submit", createGroup);
    $("#title").addEventListener("input", updateFolderPreview);
    $("#add-images").addEventListener("click", () => $("#image-input").click());
    $("#image-input").addEventListener("change", (event) => {
      addPendingFiles(event.target.files);
      event.target.value = "";
    });
    $("#clear-pending").addEventListener("click", clearPending);
    const pickZip = $("#pick-zip");
    if (pickZip) {
      pickZip.addEventListener("click", () => $("#import-input").click());
    }
    $("#import-input").addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      const label = $("#import-filename");
      if (label) label.textContent = file ? file.name : "未选择文件";
    });
    $("#refresh").addEventListener("click", async () => {
      await loadGroups();
      await refreshStatus();
    });
    $("#library-refresh").addEventListener("click", loadGroups);
    $("#apply-mapping").addEventListener("click", applyMapping);
    for (const button of $$(".refresh-picker")) {
      button.addEventListener("click", refreshWallpaperPicker);
    }
    $("#debug-refresh").addEventListener("click", refreshDebugLog);
    $("#debug-export").addEventListener("click", exportDebugLog);
    $("#debug-clear").addEventListener("click", clearDebugLog);
    $("#clean-cache").addEventListener("click", cleanCache);
    $("#import-zip").addEventListener("click", () =>
      importZipFile($("#import-input").files[0])
    );
    $("#export-all").addEventListener("click", () =>
      exportGroups(state.groups.filter((g) => g.source === "custom"))
    );
    $("#detail-close").addEventListener("click", closeDetail);
    $("#detail").addEventListener("click", (event) => {
      if (event.target === $("#detail")) closeDetail();
    });
    $("#detail-add").addEventListener("click", () => {
      if (state.selected && !state.selected.readonly && !state.busy) {
        $("#detail-add-input").click();
      }
    });
    $("#detail-add-input").addEventListener("change", (event) => {
      if (state.selected && event.target.files && event.target.files.length) {
        addImagesToGroup(state.selected, event.target.files);
      }
      event.target.value = "";
    });
    $("#detail-export").addEventListener("click", () => {
      if (state.selected) exportGroups([state.selected]);
    });
    $("#detail-json").addEventListener("click", () => {
      if (state.selected) exportJson(state.selected);
    });
    $("#detail-delete").addEventListener("click", () => {
      if (state.selected) deleteGroup(state.selected);
    });
    $("#lightbox-close").addEventListener("click", closeLightbox);
    $("#lightbox").addEventListener("click", (event) => {
      if (event.target === $("#lightbox")) closeLightbox();
    });
    $("#reboot-later").addEventListener("click", closeRebootModal);
    $("#reboot-now").addEventListener("click", rebootDevice);
    $("#reboot-modal").addEventListener("click", (event) => {
      if (event.target === $("#reboot-modal")) closeRebootModal();
    });
    $("#resolution-matched").addEventListener("click", () => resolveResolutionModal("matched"));
    $("#resolution-cancel").addEventListener("click", () => resolveResolutionModal("cancel"));
    $("#resolution-confirm").addEventListener("click", () => resolveResolutionModal("all"));
    $("#resolution-modal").addEventListener("click", (event) => {
      if (event.target === $("#resolution-modal")) resolveResolutionModal("cancel");
    });
    $("#overwrite-replace").addEventListener("click", () => resolveOverwriteModal("replace"));
    $("#overwrite-rename").addEventListener("click", () => resolveOverwriteModal("rename"));
    $("#overwrite-cancel").addEventListener("click", () => resolveOverwriteModal("cancel"));
    $("#overwrite-modal").addEventListener("click", (event) => {
      if (event.target === $("#overwrite-modal")) resolveOverwriteModal("cancel");
    });
    for (const link of $$(".external-link")) {
      link.addEventListener("click", (event) => {
        if (!bridge) return;
        event.preventDefault();
        const url = link.getAttribute("href");
        if (url) {
          exec(`am start -a android.intent.action.VIEW -d ${q(url)} >/dev/null 2>&1`);
        }
      });
    }
    window.addEventListener("resize", updateNavIndicator);
    window.addEventListener("scroll", updateScrollHeader, { passive: true });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeLightbox();
        closeDetail();
        closeRebootModal();
        resolveResolutionModal("cancel");
        resolveOverwriteModal("cancel");
      }
    });
  }

  async function init() {
    await rotateLog();
    studioLog(
      "INFO",
      `WebUI init; module=${MODULE_ID}; bridge=${Boolean(bridge)}`
    );
    applyDeviceFormFactor();
    setupTabs();
    setupEvents();
    renderPending();
    updateFolderPreview();
    requestAnimationFrame(updateNavIndicator);
    loadAboutInfo();
    if (!bridge) {
      studioLog("WARN", "KSU WebUI bridge unavailable");
      setNotice(
        "当前页面没有检测到 KernelSU WebUI 接口。请在 KernelSU 管理器中打开此模块的 WebUI。"
      );
      setHealth("仅预览", "warn");
      return;
    }
    studioLog("INFO", "KSU WebUI bridge available");
    setHealth("扫描中", "warn");
    await loadGroups();
    await refreshStatus();
  }

  window.addEventListener("error", (event) => {
    studioLog(
      "ERROR",
      `window.error: ${event.message} @ ${event.filename}:${event.lineno}:${event.colno}`
    );
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    studioLog(
      "ERROR",
      `unhandledrejection: ${
        reason && reason.stack ? reason.stack : String(reason)
      }`
    );
  });

  document.addEventListener("DOMContentLoaded", init);
})();
