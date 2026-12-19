/**
 * In-Spotify Settings Panel (dark frosted glass modal matching Spicy Lyrics style),
 * topbar quick controls (Settings + Zen), Spicetify menu fallback, and hotkeys.
 */

import { BG_MODES, DEFAULT_SETTINGS, FPS_CAPS } from "./settings.js";

const MODE_LABELS = {
    dynamic: "Dynamic",
    static: "Static Blur",
    color: "Color Wash",
    off: "Off"
};

const ICON_SLIDERS = `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M10.5 2a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5h-2.585a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h7.585A1.5 1.5 0 0 1 10.5 2zm-5 4.5a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5H6.915a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h2.585A1.5 1.5 0 0 1 5.5 6.5zm5 4.5a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5h-2.585a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h7.585A1.5 1.5 0 0 1 10.5 11z"/></svg>`;

const ICON_ZEN = `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M2 3.25A1.25 1.25 0 0 1 3.25 2h2.5a.75.75 0 0 1 0 1.5H3.5v2.25a.75.75 0 0 1-1.5 0v-2.5zm8.25-.5a.75.75 0 0 1 0-1.5h2.5A1.25 1.25 0 0 1 14 2.5v2.5a.75.75 0 0 1-1.5 0V2.75h-2.25zM2.75 10.25a.75.75 0 0 1 .75.75v1.5H5.75a.75.75 0 0 1 0 1.5h-2.5A1.25 1.25 0 0 1 2 12.75v-1.75a.75.75 0 0 1 .75-.75zm10.5 0a.75.75 0 0 1 .75.75v1.75A1.25 1.25 0 0 1 12.75 14h-2.5a.75.75 0 0 1 0-1.5h2.25V11a.75.75 0 0 1 .75-.75z"/></svg>`;

function formatStatusText(status) {
    if (!status) return "Initializing…";
    if (status.bgMode === "off") return "Background Off";
    if (status.bgMode === "color") return "Color Wash Active";
    if (status.bgMode === "static") return "Static High-Blur Active";
    if (status.suspended) {
        if (status.suspendReasons.includes("spicy-lyrics")) return "Paused • Spicy Lyrics active";
        if (status.suspendReasons.includes("hidden")) return "Paused • Window hidden";
        if (status.suspendReasons.includes("error")) return "Fallback • Static blur";
        return "Paused";
    }
    const motion = status.musicReactive
        ? status.trackAnalyzed
            ? "Music-Reactive"
            : "Ambient drift"
        : "Smooth warp";
    return `WebGL Active • ${status.fpsCap} FPS • ${motion}`;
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
    let isOpen = false;
    let controls = new Map();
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

    function buildSection(heading, children) {
        const section = document.createElement("section");
        section.className = "sd-section";
        const h3 = document.createElement("h3");
        h3.className = "sd-section-title";
        h3.textContent = heading;
        section.append(h3, ...children);
        return section;
    }

    function createModal() {
        if (backdropEl) return backdropEl;

        backdropEl = document.createElement("div");
        backdropEl.id = "sd-settings-backdrop";
        backdropEl.className = "sd-hidden";

        const modal = document.createElement("div");
        modal.id = "sd-settings-modal";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-label", "SpicyDynamic Settings");

        const header = document.createElement("header");
        header.className = "sd-modal-header";

        const titleWrap = document.createElement("div");
        titleWrap.className = "sd-modal-titles";
        const h2 = document.createElement("h2");
        h2.textContent = "SpicyDynamic";
        statusEl = document.createElement("span");
        statusEl.className = "sd-status-pill";
        statusEl.textContent = formatStatusText(getStatus());
        titleWrap.append(h2, statusEl);

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sd-close-btn";
        closeBtn.setAttribute("aria-label", "Close settings");
        closeBtn.innerHTML = "&times;";
        closeBtn.addEventListener("click", close);

        header.append(titleWrap, closeBtn);

        const body = document.createElement("div");
        body.className = "sd-modal-body";

        body.append(
            buildSection("Background", [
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
                    max: 2.2,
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
            ]),
            buildSection("Motion", [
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
            ]),
            buildSection("Interface & Style", [
                buildToggleRow({
                    key: "npvCanvasStyle",
                    label: "NPV Canvas Glow & Mask",
                    description: "Soft gradient mask and accent glow on the right Now Playing panel."
                }),
                buildToggleRow({
                    key: "enhancedPlayerBar",
                    label: "Enhanced Player Bar",
                    description: "Translucent glass bar, cover glow, and accent progress fill."
                }),
                buildToggleRow({
                    key: "zenMode",
                    label: "Zen / Compact Mode (Alt+Z)",
                    description: "Hide promo clutter and soften idle controls."
                }),
                buildToggleRow({
                    key: "showYearLine",
                    label: "Show Album & Year Line",
                    description: "Display album title and release year under the track info."
                }),
                buildToggleRow({
                    key: "autoPauseSpicyLyrics",
                    label: "Auto-Pause on Spicy Lyrics",
                    description: "Suspend our WebGL shader while Spicy Lyrics is open to save GPU."
                })
            ])
        );

        const footer = document.createElement("footer");
        footer.className = "sd-modal-footer";

        const hint = document.createElement("span");
        hint.className = "sd-footer-hint";
        hint.textContent = "Ctrl+Shift+D to toggle • Alt+Z for Zen";

        const resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "sd-reset-btn";
        resetBtn.textContent = "Reset to Defaults";
        resetBtn.addEventListener("click", () => {
            store.update(DEFAULT_SETTINGS);
        });

        footer.append(hint, resetBtn);
        modal.append(header, body, footer);
        backdropEl.appendChild(modal);

        backdropEl.addEventListener("click", (e) => {
            if (e.target === backdropEl) close();
        });

        document.body.appendChild(backdropEl);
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
        backdropEl.classList.remove("sd-hidden");
    }

    function close() {
        if (!backdropEl) return;
        isOpen = false;
        backdropEl.classList.add("sd-hidden");
    }

    function toggle() {
        if (isOpen) close();
        else open();
    }

    function ensureTopbarButtons() {
        const host = findTopbarHost();
        if (!host) return false;

        if (!document.getElementById("sd-topbar-settings-btn")) {
            const btn = document.createElement("button");
            btn.id = "sd-topbar-settings-btn";
            btn.type = "button";
            btn.className = "sd-topbar-btn";
            btn.setAttribute("aria-label", "SpicyDynamic Settings");
            btn.title = "SpicyDynamic Settings (Ctrl+Shift+D)";
            btn.innerHTML = ICON_SLIDERS;
            btn.addEventListener("click", toggle);
            host.insertBefore(btn, host.firstChild);
        }

        if (!document.getElementById("sd-topbar-zen-btn")) {
            const zenBtn = document.createElement("button");
            zenBtn.id = "sd-topbar-zen-btn";
            zenBtn.type = "button";
            zenBtn.className = "sd-topbar-btn";
            zenBtn.setAttribute("aria-label", "Toggle Zen Mode");
            zenBtn.title = "Zen / Compact Mode (Alt+Z)";
            zenBtn.innerHTML = ICON_ZEN;
            zenBtn.classList.toggle("is-active", Boolean(store.get().zenMode));
            zenBtn.addEventListener("click", () => {
                store.update({ zenMode: !store.get().zenMode });
            });
            host.insertBefore(zenBtn, host.firstChild);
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

    function registerSpicetifyMenu() {
        try {
            const Menu = globalThis.Spicetify?.Menu;
            if (typeof Menu?.Item === "function") {
                const item = new Menu.Item("SpicyDynamic Settings", false, open);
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
        open,
        close,
        toggle,
        syncControls,
        updateStatus,
        dispose: () => {
            if (mountTimer) clearTimeout(mountTimer);
            window.removeEventListener("keydown", onKeyDown);
            document.getElementById("sd-topbar-settings-btn")?.remove();
            document.getElementById("sd-topbar-zen-btn")?.remove();
            backdropEl?.remove();
        }
    };
}
