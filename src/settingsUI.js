/**
 * In-Spotify Settings Panel — Spicy Lyrics-inspired two-pane Liquid Glass modal,
 * guaranteed CEF-safe close button (-webkit-app-region: no-drag), topbar glass pill,
 * Spicetify menu fallback, and hotkeys.
 */

import { BG_MODES, DEFAULT_SETTINGS, FPS_CAPS } from "./settings.js";

const MODE_LABELS = {
    dynamic: "Dynamic",
    static: "Static Blur",
    color: "Color Wash",
    off: "Off"
};

const ICON_SLIDERS = `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" style="pointer-events:none"><path d="M10.5 2a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5h-2.585a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h7.585A1.5 1.5 0 0 1 10.5 2zm-5 4.5a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5H6.915a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h2.585A1.5 1.5 0 0 1 5.5 6.5zm5 4.5a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5h-2.585a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h7.585A1.5 1.5 0 0 1 10.5 11z"/></svg>`;

const ICON_ZEN = `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" style="pointer-events:none"><path d="M2 3.25A1.25 1.25 0 0 1 3.25 2h2.5a.75.75 0 0 1 0 1.5H3.5v2.25a.75.75 0 0 1-1.5 0v-2.5zm8.25-.5a.75.75 0 0 1 0-1.5h2.5A1.25 1.25 0 0 1 14 2.5v2.5a.75.75 0 0 1-1.5 0V2.75h-2.25zM2.75 10.25a.75.75 0 0 1 .75.75v1.5H5.75a.75.75 0 0 1 0 1.5h-2.5A1.25 1.25 0 0 1 2 12.75v-1.75a.75.75 0 0 1 .75-.75zm10.5 0a.75.75 0 0 1 .75.75v1.75A1.25 1.25 0 0 1 12.75 14h-2.5a.75.75 0 0 1 0-1.5h2.25V11a.75.75 0 0 1 .75-.75z"/></svg>`;

const ICON_CLOSE = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" style="pointer-events:none"><path d="m3.5 3.5 9 9M12.5 3.5l-9 9"/></svg>`;

const ICON_TAB_BG = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none"><rect x="2" y="2.5" width="12" height="11" rx="2.5"/><path d="m2.5 11 3.2-3.2a1 1 0 0 1 1.4 0L10 10.7l1.8-1.8a1 1 0 0 1 1.4 0l.5.5"/><circle cx="10.75" cy="5.75" r="1"/></svg>`;

const ICON_TAB_MOTION = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" style="pointer-events:none"><path d="M1.5 8c1.5-3.5 3-3.5 4.5 0s3 3.5 4.5 0 2.5-3 4-1.2"/></svg>`;

const ICON_TAB_UI = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none"><rect x="2" y="2.5" width="12" height="11" rx="2.5"/><path d="M2 6h12M6 6v7.5"/></svg>`;

const VERSION_LABEL = typeof __SD_VERSION__ !== "undefined" ? `v${__SD_VERSION__}` : "v1.2.0";

export function formatStatusText(status) {
    if (!status) return "Initializing…";
    // A failed WebGL init reports effective bgMode "static"; check the error
    // reason first so the fallback is not mislabelled as a normal Static mode.
    if (status.suspended && status.suspendReasons?.includes("error")) return "Fallback • Static";
    if (status.bgMode === "off") return "Background Off";
    if (status.bgMode === "color") return "Color Wash Active";
    if (status.bgMode === "static") return "Static Blur Active";
    if (status.suspended) {
        if (status.suspendReasons?.includes("spicy-lyrics")) return "Paused • Spicy Lyrics";
        if (status.suspendReasons?.includes("hidden")) return "Paused • Hidden";
        return "Paused";
    }
    const motion = status.musicReactive
        ? status.trackAnalyzed
            ? "Music-Reactive"
            : "Ambient Drift"
        : "Smooth Warp";
    return `WebGL • ${status.fpsCap} FPS • ${motion}`;
}

function findTopbarHost() {
    try {
        const avatar = document.querySelector('[data-testid="user-widget-link"]');
        if (avatar) {
            let p = avatar.parentElement;
            let depth = 0;
            while (p && depth < 6) {
                if (p.querySelectorAll("button").length >= 2) return p;
                p = p.parentElement;
                depth++;
            }
        }
    } catch {
        /* ignore */
    }
    for (const sel of [
        '[data-testid="topbar-content-wrapper"]',
        '[data-testid="topbar-content"]',
        '[data-testid="topbar"]'
    ]) {
        const el = document.querySelector(sel);
        if (el) return el;
    }
    return null;
}

export function createSettingsUI({ store, getStatus }) {
    let backdropEl = null;
    let statusEl = null;
    let paneTitleEl = null;
    let isOpen = false;
    let activeTab = "background";
    let controls = new Map();
    let tabButtons = new Map();
    let tabPanes = new Map();
    let mountRetries = 0;
    let mountTimer = null;

    function buildRangeRow({ key, label, min, max, step, format }) {
        const row = document.createElement("div");
        row.className = "sd-field sd-field-range";

        const head = document.createElement("div");
        head.className = "sd-field-head";

        const title = document.createElement("label");
        title.className = "sd-field-label";
        title.textContent = label;
        title.htmlFor = `sd-input-${key}`;

        const valueEl = document.createElement("span");
        valueEl.className = "sd-field-value";

        head.append(title, valueEl);

        const input = document.createElement("input");
        input.type = "range";
        input.id = `sd-input-${key}`;
        input.className = "sd-range";
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);

        input.addEventListener("input", () => {
            const val = Number(input.value);
            valueEl.textContent = format(val);
            store.update({ [key]: val });
        });

        row.append(head, input);
        controls.set(key, {
            sync: (s) => {
                input.value = String(s[key]);
                valueEl.textContent = format(s[key]);
            }
        });
        return row;
    }

    function buildToggleRow({ key, label, description }) {
        const row = document.createElement("label");
        row.className = "sd-field sd-field-toggle";

        const textWrap = document.createElement("div");
        textWrap.className = "sd-field-text";
        const title = document.createElement("span");
        title.className = "sd-field-label";
        title.textContent = label;
        textWrap.appendChild(title);

        if (description) {
            const desc = document.createElement("span");
            desc.className = "sd-field-desc";
            desc.textContent = description;
            textWrap.appendChild(desc);
        }

        const input = document.createElement("input");
        input.type = "checkbox";
        input.className = "sd-switch-input";
        input.addEventListener("change", () => {
            store.update({ [key]: input.checked });
        });

        const slider = document.createElement("span");
        slider.className = "sd-switch";

        row.append(textWrap, input, slider);
        controls.set(key, {
            sync: (s) => {
                input.checked = Boolean(s[key]);
            }
        });
        return row;
    }

    function buildSegmentedRow({ key, label, options, labelMap }) {
        const row = document.createElement("div");
        row.className = "sd-field sd-field-segmented";

        const title = document.createElement("span");
        title.className = "sd-field-label";
        title.textContent = label;

        const group = document.createElement("div");
        group.className = "sd-segmented";
        const buttons = new Map();

        for (const opt of options) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "sd-seg-btn";
            btn.textContent = labelMap ? labelMap[opt] : String(opt);
            btn.addEventListener("click", () => {
                store.update({ [key]: opt });
            });
            group.appendChild(btn);
            buttons.set(opt, btn);
        }

        row.append(title, group);
        controls.set(key, {
            sync: (s) => {
                for (const [opt, btn] of buttons) {
                    btn.classList.toggle("is-active", s[key] === opt);
                }
            }
        });
        return row;
    }

    function selectTab(id, titleText) {
        activeTab = id;
        for (const [key, btn] of tabButtons) {
            btn.toggleAttribute("data-active", key === id);
            btn.classList.toggle("is-active", key === id);
        }
        for (const [key, pane] of tabPanes) {
            const match = key === id;
            pane.hidden = !match;
            pane.classList.toggle("is-active", match);
        }
        if (paneTitleEl && titleText) {
            paneTitleEl.textContent = titleText;
        }
    }

    function createModal() {
        if (backdropEl) return backdropEl;

        backdropEl = document.createElement("div");
        backdropEl.id = "sd-settings-backdrop";
        backdropEl.className = "sd-hidden";
        backdropEl.hidden = true;
        backdropEl.setAttribute("aria-hidden", "true");
        backdropEl.style.setProperty("display", "none", "important");

        const modal = document.createElement("div");
        modal.id = "sd-settings-modal";
        modal.className = "sd-sp";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-label", "SpicyTheme Settings");

        // ── Left Sidebar ──
        const sidebar = document.createElement("aside");
        sidebar.className = "sd-sp-sidebar";

        const brand = document.createElement("div");
        brand.className = "sd-sp-brand";
        const brandRow = document.createElement("div");
        brandRow.className = "sd-sp-brand-row";
        const h2 = document.createElement("h2");
        h2.className = "sd-sp-title";
        h2.textContent = "SpicyTheme";
        const ver = document.createElement("span");
        ver.className = "sd-sp-version";
        ver.textContent = VERSION_LABEL;
        brandRow.append(h2, ver);

        statusEl = document.createElement("span");
        statusEl.className = "sd-status-pill";
        statusEl.textContent = formatStatusText(getStatus());
        brand.append(brandRow, statusEl);

        const nav = document.createElement("nav");
        nav.className = "sd-sp-tabs";
        nav.setAttribute("aria-label", "Settings sections");

        const tabsMeta = [
            { id: "background", label: "Background", icon: ICON_TAB_BG },
            { id: "motion", label: "Motion", icon: ICON_TAB_MOTION },
            { id: "interface", label: "Interface", icon: ICON_TAB_UI }
        ];

        for (const tab of tabsMeta) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "sd-sp-tab";
            btn.innerHTML = `<span class="sd-sp-tab-icon">${tab.icon}</span><span>${tab.label}</span>`;
            btn.addEventListener("click", (e) => {
                e.preventDefault();
                selectTab(tab.id, tab.label);
            });
            nav.appendChild(btn);
            tabButtons.set(tab.id, btn);
        }

        const sidebarFooter = document.createElement("div");
        sidebarFooter.className = "sd-sp-sidebar-footer";

        const resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "sd-reset-btn";
        resetBtn.textContent = "Reset to Defaults";
        resetBtn.addEventListener("click", () => {
            store.update(DEFAULT_SETTINGS);
        });

        const hint = document.createElement("span");
        hint.className = "sd-footer-hint";
        hint.textContent = "Ctrl+Shift+D • Alt+Z";

        sidebarFooter.append(resetBtn, hint);
        sidebar.append(brand, nav, sidebarFooter);

        // ── Right Pane ──
        const mainPane = document.createElement("div");
        mainPane.className = "sd-sp-main";

        const paneHeader = document.createElement("header");
        paneHeader.className = "sd-sp-pane-header";

        paneTitleEl = document.createElement("h3");
        paneTitleEl.className = "sd-sp-pane-title";
        paneTitleEl.textContent = "Background";

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.id = "sd-modal-close-btn";
        closeBtn.className = "sd-close-btn";
        closeBtn.setAttribute("aria-label", "Close settings");
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("pointerdown", (e) => {
            e.stopPropagation();
        });
        closeBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            close();
        });

        paneHeader.append(paneTitleEl, closeBtn);

        const body = document.createElement("div");
        body.className = "sd-modal-body";

        const bgPane = document.createElement("section");
        bgPane.className = "sd-sp-pane";
        bgPane.append(
            buildSegmentedRow({
                key: "bgMode",
                label: "Style",
                options: BG_MODES,
                labelMap: MODE_LABELS
            }),
            buildSegmentedRow({
                key: "fpsCap",
                label: "WebGL FPS Cap",
                options: FPS_CAPS,
                labelMap: { 15: "15 FPS", 30: "30 FPS", 60: "60 FPS" }
            }),
            buildRangeRow({
                key: "blurPasses",
                label: "Blur Intensity",
                min: 4,
                max: 12,
                step: 1,
                format: (v) => `${v} passes`
            }),
            buildRangeRow({
                key: "saturation",
                label: "Saturation",
                min: 0.8,
                max: 2.4,
                step: 0.05,
                format: (v) => `${v.toFixed(2)}×`
            }),
            buildRangeRow({
                key: "brightness",
                label: "Brightness",
                min: 0.25,
                max: 1.0,
                step: 0.02,
                format: (v) => `${Math.round(v * 100)}%`
            }),
            buildRangeRow({
                key: "vignette",
                label: "Edge Vignette",
                min: 0,
                max: 1,
                step: 0.05,
                format: (v) => `${Math.round(v * 100)}%`
            })
        );

        const motionPane = document.createElement("section");
        motionPane.className = "sd-sp-pane";
        motionPane.append(
            buildToggleRow({
                key: "musicReactive",
                label: "Music-Reactive Flow",
                description: "Speed and subtle zoom follow track energy and ease down on pause."
            }),
            buildRangeRow({
                key: "motionIntensity",
                label: "Motion Intensity",
                min: 0.5,
                max: 2.5,
                step: 0.05,
                format: (v) => `${v.toFixed(2)}×`
            })
        );

        const interfacePane = document.createElement("section");
        interfacePane.className = "sd-sp-pane";
        interfacePane.append(
            buildToggleRow({
                key: "npvCanvasStyle",
                label: "NPV Canvas Glow & Mask",
                description: "Soft gradient mask and ambient cover glow on the Now Playing panel."
            }),
            buildToggleRow({
                key: "enhancedPlayerBar",
                label: "Liquid Glass Player Bar",
                description: "Frosted floating bar, glowing album cover, and bright pill progress bar."
            }),
            buildToggleRow({
                key: "zenMode",
                label: "Zen / Compact Mode (Alt+Z)",
                description: "Hide promo clutter and soften idle navigation chrome."
            }),
            buildToggleRow({
                key: "showYearLine",
                label: "Show Album & Year Line",
                description: "Display album title and release year under the track info."
            }),
            buildToggleRow({
                key: "autoPauseSpicyLyrics",
                label: "Auto-Pause on Spicy Lyrics",
                description: "Suspend our WebGL shader while Spicy Lyrics is open fullscreen."
            })
        );

        tabPanes.set("background", bgPane);
        tabPanes.set("motion", motionPane);
        tabPanes.set("interface", interfacePane);
        body.append(bgPane, motionPane, interfacePane);

        mainPane.append(paneHeader, body);
        modal.append(sidebar, mainPane);
        backdropEl.appendChild(modal);

        // Only a press that began on the backdrop closes the modal; dragging a slider outside never does.
        let pressedBackdrop = false;
        backdropEl.addEventListener("pointerdown", (e) => {
            pressedBackdrop = e.target === backdropEl;
        });
        backdropEl.addEventListener("click", (e) => {
            if (pressedBackdrop && e.target === backdropEl) {
                e.preventDefault();
                close();
            }
            pressedBackdrop = false;
        });

        document.body.appendChild(backdropEl);
        selectTab(activeTab, tabsMeta.find((t) => t.id === activeTab)?.label || "Background");
        syncControls(store.get());
        return backdropEl;
    }

    function syncControls(settings) {
        for (const ctrl of controls.values()) {
            ctrl.sync(settings);
        }
        const zenBtn = document.getElementById("sd-topbar-zen-btn");
        if (zenBtn) zenBtn.classList.toggle("is-active", Boolean(settings.zenMode));
    }

    function updateStatus(status) {
        if (statusEl) statusEl.textContent = formatStatusText(status);
    }

    function open() {
        createModal();
        syncControls(store.get());
        updateStatus(getStatus());
        isOpen = true;
        backdropEl.hidden = false;
        backdropEl.setAttribute("aria-hidden", "false");
        backdropEl.style.removeProperty("display");
        backdropEl.classList.remove("sd-hidden");
    }

    function close() {
        if (!backdropEl) return;
        isOpen = false;
        backdropEl.classList.add("sd-hidden");
        backdropEl.hidden = true;
        backdropEl.setAttribute("aria-hidden", "true");
        backdropEl.style.setProperty("display", "none", "important");
    }

    function toggle() {
        if (isOpen) close();
        else open();
    }

    function ensureTopbarButtons() {
        const host = findTopbarHost();
        if (!host) return false;

        let pill = document.getElementById("sd-topbar-pill");
        if (!pill) {
            pill = document.createElement("div");
            pill.id = "sd-topbar-pill";
            pill.className = "sd-topbar-pill";
            host.insertBefore(pill, host.firstChild);
        } else if (pill.parentElement !== host) {
            host.insertBefore(pill, host.firstChild);
        }

        if (!pill.querySelector("#sd-topbar-zen-btn")) {
            const zenBtn = document.createElement("button");
            zenBtn.id = "sd-topbar-zen-btn";
            zenBtn.type = "button";
            zenBtn.className = "sd-topbar-btn";
            zenBtn.setAttribute("aria-label", "Toggle Zen Mode");
            zenBtn.title = "Zen / Compact Mode (Alt+Z)";
            zenBtn.innerHTML = ICON_ZEN;
            zenBtn.classList.toggle("is-active", Boolean(store.get().zenMode));
            zenBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                store.update({ zenMode: !store.get().zenMode });
            });
            pill.appendChild(zenBtn);
        }

        if (!pill.querySelector("#sd-topbar-settings-btn")) {
            const btn = document.createElement("button");
            btn.id = "sd-topbar-settings-btn";
            btn.type = "button";
            btn.className = "sd-topbar-btn";
            btn.setAttribute("aria-label", "SpicyTheme Settings");
            btn.title = "SpicyTheme Settings (Ctrl+Shift+D)";
            btn.innerHTML = ICON_SLIDERS;
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                toggle();
            });
            pill.appendChild(btn);
        }

        return true;
    }

    function scheduleTopbarMount() {
        if (mountTimer) clearTimeout(mountTimer);
        if (ensureTopbarButtons()) {
            mountRetries = 0;
            return;
        }
        if (mountRetries++ < 30) {
            mountTimer = setTimeout(scheduleTopbarMount, 350);
        }
    }

    function ensureMounted() {
        const pill = document.getElementById("sd-topbar-pill");
        if (
            pill?.isConnected &&
            pill.querySelector("#sd-topbar-settings-btn") &&
            pill.querySelector("#sd-topbar-zen-btn")
        ) {
            return true;
        }
        // Spotify's React shell can replace topbar children on navigation or
        // layout changes; remount immediately instead of waiting for History.
        mountRetries = 0;
        scheduleTopbarMount();
        return false;
    }

    function registerSpicetifyMenu() {
        try {
            const Menu = globalThis.Spicetify?.Menu;
            if (typeof Menu?.Item === "function") {
                const item = new Menu.Item("SpicyTheme Settings", false, open);
                item.register();
            }
        } catch {
            /* ignore */
        }
    }

    function onKeyDown(e) {
        const tag = e.target?.tagName?.toLowerCase();
        const isTyping = tag === "input" || tag === "textarea" || e.target?.isContentEditable;

        if (e.key === "Escape" && isOpen) {
            e.preventDefault();
            close();
            return;
        }
        if (e.ctrlKey && e.shiftKey && (e.key === "D" || e.key === "d")) {
            e.preventDefault();
            toggle();
            return;
        }
        if (!isTyping && e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "Z" || e.key === "z")) {
            e.preventDefault();
            store.update({ zenMode: !store.get().zenMode });
        }
    }

    function init() {
        registerSpicetifyMenu();
        scheduleTopbarMount();
        window.addEventListener("keydown", onKeyDown);

        try {
            globalThis.Spicetify?.Platform?.History?.listen?.(() => {
                mountRetries = 0;
                scheduleTopbarMount();
            });
        } catch {
            /* ignore */
        }
    }

    return {
        init,
        ensureMounted,
        open,
        close,
        toggle,
        syncControls,
        updateStatus,
        dispose: () => {
            if (mountTimer) clearTimeout(mountTimer);
            window.removeEventListener("keydown", onKeyDown);
            document.getElementById("sd-topbar-pill")?.remove();
            document.getElementById("sd-topbar-settings-btn")?.remove();
            document.getElementById("sd-topbar-zen-btn")?.remove();
            backdropEl?.remove();
        }
    };
}
