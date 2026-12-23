/*!
 * SpicyTheme v1.2.0
 * Spicy Lyrics-inspired dynamic Kawarp blur theme & extension for Spicetify
 * Rework of JulienMaille/spicetify-dynamic-theme styled after Spikerko/spicy-lyrics
 * Bundled offline with @kawarp/core — MIT License
 */
(() => {
  // src/color.js
  var HEX_RE = /^#[0-9a-f]{6}$/i, EXTRACTOR_KEYS = Object.freeze([
    "VIBRANT",
    "VIBRANT_NON_ALARMING",
    "PROMINENT",
    "LIGHT_VIBRANT",
    "DESATURATED",
    "DARK_VIBRANT"
  ]), DEFAULT_ACCENT = "#1db954";
  function isValidHex(hex) {
    return typeof hex == "string" && HEX_RE.test(hex.trim());
  }
  function hexToRgb(hex) {
    if (!isValidHex(hex)) return [29, 185, 84];
    let clean = hex.trim();
    return [
      parseInt(clean.slice(1, 3), 16),
      parseInt(clean.slice(3, 5), 16),
      parseInt(clean.slice(5, 7), 16)
    ];
  }
  function clampByte(v) {
    return Math.min(255, Math.max(0, Math.round(Number(v) || 0)));
  }
  function rgbToHex([r, g, b]) {
    return "#" + (16777216 + (clampByte(r) << 16 | clampByte(g) << 8 | clampByte(b))).toString(16).slice(1);
  }
  function rgbToHsl([r, g, b]) {
    let rn = r / 255, gn = g / 255, bn = b / 255, max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), l = (max + min) / 2, h = 0, s = 0;
    if (max !== min) {
      let d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min), max === rn ? h = (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? h = (bn - rn) / d + 2 : h = (rn - gn) / d + 4, h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb([h, s, l]) {
    if (s === 0) {
      let v = l * 255;
      return [v, v, v];
    }
    let hue2rgb = (p2, q2, t) => {
      let tn = t;
      return tn < 0 && (tn += 1), tn > 1 && (tn -= 1), tn < 1 / 6 ? p2 + (q2 - p2) * 6 * tn : tn < 1 / 2 ? q2 : tn < 2 / 3 ? p2 + (q2 - p2) * (2 / 3 - tn) * 6 : p2;
    }, q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [
      hue2rgb(p, q, h + 1 / 3) * 255,
      hue2rgb(p, q, h) * 255,
      hue2rgb(p, q, h - 1 / 3) * 255
    ];
  }
  function getLuminance(hex) {
    let [r, g, b] = hexToRgb(hex);
    return Math.min(1, Math.max(0, (r * 0.299 + g * 0.587 + b * 0.114) / 255));
  }
  function isRedDominantHex(hex) {
    if (!isValidHex(hex)) return !1;
    let [r, g, b] = hexToRgb(hex);
    return r >= 150 && r - g >= 65 && r - b >= 65 && r > g * 1.65 && r > b * 1.65;
  }
  function adjustAccentForDarkBg(inputHex) {
    let raw = isValidHex(inputHex) ? inputHex.trim().toLowerCase() : DEFAULT_ACCENT, [h, s, l] = rgbToHsl(hexToRgb(raw)), accentS = s < 0.08 ? s : Math.min(0.88, Math.max(0.32, s)), accentL = Math.min(0.72, Math.max(0.52, l)), accentHex = rgbToHex(hslToRgb([h, accentS, accentL])), accentRgb = hexToRgb(accentHex), activeHex = rgbToHex(hslToRgb([h, Math.min(0.92, accentS * 1.05), Math.min(0.8, accentL + 0.07)])), deepRgb = hslToRgb([h, Math.min(0.65, s * 0.85), 0.11]).map(clampByte), washRgb = hslToRgb([h, Math.min(0.78, s * 0.95), 0.28]).map(clampByte), glowRgb = hslToRgb([h, Math.min(0.85, accentS), Math.min(0.62, accentL)]).map(clampByte);
    return {
      hex: accentHex,
      rgb: accentRgb,
      activeHex,
      activeRgb: hexToRgb(activeHex),
      deepRgb,
      washRgb,
      glowRgb,
      luma: getLuminance(accentHex)
    };
  }
  function pickFromPalette(palette) {
    if (!palette || typeof palette != "object") return null;
    let upper = {};
    for (let key of Object.keys(palette))
      upper[key.toUpperCase()] = palette[key];
    for (let key of EXTRACTOR_KEYS) {
      let val = upper[key];
      if (typeof val == "string" && isValidHex(val.trim()))
        return val.trim().toLowerCase();
    }
    return null;
  }
  function buildColorMatrixSvg(hex) {
    let [r, g, b] = hexToRgb(hex), rn = (r / 255).toFixed(3), gn = (g / 255).toFixed(3), bn = (b / 255).toFixed(3), svg = `<svg xmlns="http://www.w3.org/2000/svg"><filter id="sd"><feColorMatrix type="matrix" values="0 0 0 0 ${rn} 0 0 0 0 ${gn} 0 0 0 0 ${bn} 0 0 0 1 0"/></filter></svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}#sd")`;
  }
  function extractDominantColorFromCanvas(imageData) {
    let data = imageData?.data;
    if (!data || data.length < 4) return null;
    let bucketCount = 36, weights = new Float64Array(bucketCount), sumR = new Float64Array(bucketCount), sumG = new Float64Array(bucketCount), sumB = new Float64Array(bucketCount), fallbackR = 0, fallbackG = 0, fallbackB = 0, fallbackCount = 0, totalPixels = Math.floor(data.length / 4), stride = totalPixels > 1600 ? Math.max(1, Math.floor(totalPixels / 1024)) : 1;
    for (let p = 0; p < totalPixels; p += stride) {
      let i = p * 4;
      if (data[i + 3] < 180) continue;
      let r = data[i], g = data[i + 1], b = data[i + 2];
      fallbackR += r, fallbackG += g, fallbackB += b, fallbackCount++;
      let [h, s, l] = rgbToHsl([r, g, b]);
      if (l < 0.1 || l > 0.9 || s < 0.12) continue;
      let midBias = 1 - Math.abs(l - 0.52) * 1.4, weight = Math.max(0.05, s * s * Math.max(0.2, midBias)), bucket = Math.min(bucketCount - 1, Math.floor(h * bucketCount));
      weights[bucket] += weight, sumR[bucket] += r * weight, sumG[bucket] += g * weight, sumB[bucket] += b * weight;
    }
    let bestBucket = -1, bestWeight = 0;
    for (let i = 0; i < bucketCount; i++)
      weights[i] > bestWeight && (bestWeight = weights[i], bestBucket = i);
    return bestBucket >= 0 && bestWeight > 0 ? rgbToHex([
      sumR[bestBucket] / bestWeight,
      sumG[bestBucket] / bestWeight,
      sumB[bestBucket] / bestWeight
    ]) : fallbackCount > 0 ? rgbToHex([fallbackR / fallbackCount, fallbackG / fallbackCount, fallbackB / fallbackCount]) : null;
  }
  function createThemeVarWriter(root = globalThis.document?.documentElement) {
    let pending = null, queued = !1, flush = () => {
      queued = !1;
      let batch = pending;
      if (pending = null, !batch || batch.size === 0 || !root?.style) return;
      let style = root.style;
      for (let [name, value] of batch)
        style.getPropertyValue(name) !== value && style.setProperty(name, value);
    };
    return {
      set(name, value) {
        if (pending || (pending = /* @__PURE__ */ new Map()), pending.set(name, String(value)), queued) return;
        queued = !0, (typeof globalThis.requestAnimationFrame == "function" ? globalThis.requestAnimationFrame.bind(globalThis) : (cb) => setTimeout(cb, 16))(flush);
      },
      setMany(entries) {
        if (entries)
          for (let [name, value] of Object.entries(entries))
            this.set(name, value);
      },
      flushNow: flush
    };
  }

  // src/settings.js
  var SETTINGS_STORAGE_KEY = "spicy-theme:settings:v2", LEGACY_STORAGE_KEY = "spicy-dynamic:settings:v2", BG_MODES = Object.freeze(["dynamic", "static", "color", "off"]), FPS_CAPS = Object.freeze([15, 30, 60]), DEFAULT_SETTINGS = Object.freeze({
    bgMode: "dynamic",
    fpsCap: 30,
    blurPasses: 8,
    saturation: 1.55,
    brightness: 0.64,
    vignette: 0.3,
    musicReactive: !0,
    motionIntensity: 1.4,
    npvCanvasStyle: !0,
    enhancedPlayerBar: !0,
    zenMode: !1,
    autoPauseSpicyLyrics: !0,
    showYearLine: !0
  });
  function clampNumber(value, min, max, fallback) {
    if (value == null || typeof value == "string" && value.trim() === "") return fallback;
    let n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  }
  function roundTo(value, decimals) {
    let f = 10 ** decimals;
    return Math.round(value * f) / f;
  }
  function sanitizeSettings(raw) {
    let src = raw && typeof raw == "object" ? raw : {}, bgMode = BG_MODES.includes(src.bgMode) ? src.bgMode : DEFAULT_SETTINGS.bgMode, rawFps = Number(src.fpsCap), fpsCap = FPS_CAPS.includes(rawFps) ? rawFps : DEFAULT_SETTINGS.fpsCap;
    return {
      bgMode,
      fpsCap,
      blurPasses: Math.round(clampNumber(src.blurPasses, 4, 12, DEFAULT_SETTINGS.blurPasses)),
      saturation: roundTo(clampNumber(src.saturation, 0.8, 2.4, DEFAULT_SETTINGS.saturation), 2),
      brightness: roundTo(clampNumber(src.brightness, 0.25, 1, DEFAULT_SETTINGS.brightness), 2),
      vignette: roundTo(clampNumber(src.vignette, 0, 1, DEFAULT_SETTINGS.vignette), 2),
      musicReactive: typeof src.musicReactive == "boolean" ? src.musicReactive : DEFAULT_SETTINGS.musicReactive,
      motionIntensity: roundTo(clampNumber(src.motionIntensity, 0.5, 2.5, DEFAULT_SETTINGS.motionIntensity), 2),
      npvCanvasStyle: typeof src.npvCanvasStyle == "boolean" ? src.npvCanvasStyle : DEFAULT_SETTINGS.npvCanvasStyle,
      enhancedPlayerBar: typeof src.enhancedPlayerBar == "boolean" ? src.enhancedPlayerBar : DEFAULT_SETTINGS.enhancedPlayerBar,
      zenMode: typeof src.zenMode == "boolean" ? src.zenMode : DEFAULT_SETTINGS.zenMode,
      autoPauseSpicyLyrics: typeof src.autoPauseSpicyLyrics == "boolean" ? src.autoPauseSpicyLyrics : DEFAULT_SETTINGS.autoPauseSpicyLyrics,
      showYearLine: typeof src.showYearLine == "boolean" ? src.showYearLine : DEFAULT_SETTINGS.showYearLine
    };
  }
  function loadSettings(storage = globalThis.localStorage) {
    try {
      if (!storage || typeof storage.getItem != "function") return { ...DEFAULT_SETTINGS };
      let raw = storage.getItem(SETTINGS_STORAGE_KEY) || storage.getItem(LEGACY_STORAGE_KEY);
      return raw ? sanitizeSettings(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
  function saveSettings(settings, storage = globalThis.localStorage) {
    let clean = sanitizeSettings(settings);
    try {
      storage && typeof storage.setItem == "function" && storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
    }
    return clean;
  }
  function applySettingsToDom(settings, root = globalThis.document?.documentElement) {
    if (!root) return;
    let s = sanitizeSettings(settings), dataset = root.dataset || {};
    dataset.sdBgMode !== s.bgMode && (dataset.sdBgMode = s.bgMode);
    let npvVal = s.npvCanvasStyle ? "1" : "0";
    dataset.sdNpvCanvas !== npvVal && (dataset.sdNpvCanvas = npvVal);
    let playerVal = s.enhancedPlayerBar ? "1" : "0";
    dataset.sdPlayerEnhanced !== playerVal && (dataset.sdPlayerEnhanced = playerVal);
    let zenVal = s.zenMode ? "1" : "0";
    dataset.sdZen !== zenVal && (dataset.sdZen = zenVal);
    let style = root.style;
    if (!style || typeof style.setProperty != "function") return;
    let setVar = (name, val) => {
      style.getPropertyValue(name) !== val && style.setProperty(name, val);
    };
    setVar("--sd-blur-px", `${s.blurPasses * 7}px`), setVar("--sd-bg-saturation", String(s.saturation)), setVar("--sd-bg-brightness", String(s.brightness)), setVar("--sd-vignette-opacity", String(s.vignette));
  }
  function createSettingsStore(storage = globalThis.localStorage) {
    let current = loadSettings(storage), listeners = /* @__PURE__ */ new Set();
    return {
      get() {
        return { ...current };
      },
      update(patch) {
        let next = sanitizeSettings({ ...current, ...patch || {} });
        if (!Object.keys(DEFAULT_SETTINGS).some((k) => next[k] !== current[k])) return { ...current };
        current = saveSettings(next, storage);
        for (let fn of listeners)
          try {
            fn({ ...current });
          } catch {
          }
        return { ...current };
      },
      reset() {
        return this.update(DEFAULT_SETTINGS);
      },
      subscribe(fn) {
        return listeners.add(fn), () => listeners.delete(fn);
      }
    };
  }

  // src/motion.js
  function weightedPercentile(values, p) {
    let finite = values.filter(([v, w]) => Number.isFinite(v) && w > 0);
    if (finite.length === 0) return -20;
    finite.sort((a, b) => a[0] - b[0]);
    let total = finite.reduce((sum, [, w]) => sum + w, 0), acc = 0;
    for (let [v, w] of finite)
      if (acc += w, acc >= total * p) return v;
    return finite[finite.length - 1][0];
  }
  function upperBound(arr, t) {
    let lo = 0, hi = arr.length;
    for (; lo < hi; ) {
      let mid = lo + hi >>> 1;
      arr[mid] <= t ? lo = mid + 1 : hi = mid;
    }
    return lo;
  }
  var TrackMotion = class {
    constructor(data) {
      let segments = Array.isArray(data?.segments) ? data.segments : [], sections = Array.isArray(data?.sections) ? data.sections : [];
      this.envTime = new Float64Array(segments.length * 3), this.envLoudness = new Float32Array(segments.length * 3);
      for (let i = 0; i < segments.length; i++) {
        let s = segments[i], next = segments[i + 1], start = Number(s.start) || 0, duration = Math.max(0, Number(s.duration) || 0), maxTime = Math.min(Math.max(Number(s.loudness_max_time) || 0, 0), duration), startDb = Number.isFinite(s.loudness_start) ? s.loudness_start : -20, maxDb = Number.isFinite(s.loudness_max) ? s.loudness_max : startDb, endDb = next && Number.isFinite(next.loudness_start) ? next.loudness_start : Number.isFinite(s.loudness_end) ? s.loudness_end : startDb, base = i * 3;
        this.envTime[base] = start, this.envLoudness[base] = startDb, this.envTime[base + 1] = start + maxTime, this.envLoudness[base + 1] = maxDb, this.envTime[base + 2] = start + duration, this.envLoudness[base + 2] = endDb;
      }
      this.sectionStart = Float64Array.from(sections, (s) => Number(s.start) || 0), this.sectionLoudness = Float32Array.from(sections, (s) => Number.isFinite(s.loudness) ? s.loudness : -20);
      let levels = segments.length > 0 ? segments.map((s) => [s.loudness_max, s.duration]) : sections.map((s) => [s.loudness, s.duration]), quiet = weightedPercentile(levels, 0.1), loud = weightedPercentile(levels, 0.95), mid = (quiet + loud) / 2, half = Math.max(loud - quiet, 6) / 2;
      this.quietDb = mid - half, this.loudDb = mid + half, this.envCursor = 0, this.sectionCursor = 0;
    }
    energyAt(t) {
      let db = this.envTime.length > 0 ? this._envelopeAt(t) : this._sectionLoudnessAt(t);
      if (db === null) return 0;
      let norm = (db - this.quietDb) / (this.loudDb - this.quietDb);
      return Math.min(1, Math.max(0, norm));
    }
    _envelopeAt(t) {
      let times = this.envTime;
      if (t < times[0] || t >= times[times.length - 1]) return null;
      let i = this.envCursor;
      if (i >= times.length - 1 || times[i] > t || t - times[i] > 2)
        i = Math.max(0, upperBound(times, t) - 1);
      else
        for (; i < times.length - 2 && times[i + 1] <= t; ) i++;
      this.envCursor = i;
      let span = times[i + 1] - times[i], f = span > 0 ? (t - times[i]) / span : 0;
      return this.envLoudness[i] + (this.envLoudness[i + 1] - this.envLoudness[i]) * f;
    }
    _sectionLoudnessAt(t) {
      let starts = this.sectionStart;
      if (starts.length === 0 || t < starts[0]) return null;
      let i = this.sectionCursor;
      for ((i >= starts.length || starts[i] > t) && (i = 0); i < starts.length - 1 && starts[i + 1] <= t; ) i++;
      return this.sectionCursor = i, this.sectionLoudness[i];
    }
  }, ease = (dt, tau) => 1 - Math.exp(-dt / tau), MotionClock = class {
    constructor() {
      this.time = 0, this.scale = 1, this.rate = 1.44, this.energy = 0.35, this.play = 0, this.follow = 0, this.calm = 0;
    }
    seed(time) {
      Number.isFinite(time) && (this.time = time);
    }
    step({ dt: rawDt, position = 0, playing = !1, reducedMotion = !1, calm = !1, track = null, intensity = 1.4 }) {
      let dt = Math.min(Math.max(Number(rawDt) || 0, 0), 0.1), safeIntensity = Number.isFinite(intensity) ? Math.min(2.5, Math.max(0.5, intensity)) : 1.4;
      this.play += ((playing && !reducedMotion ? 1 : 0) - this.play) * ease(dt, 0.6), this.follow += ((track ? 1 : 0) - this.follow) * ease(dt, 0.8), this.calm += ((calm ? 1 : 0) - this.calm) * ease(dt, 0.2);
      let moving = this.play * (1 - this.calm), target = track ? track.energyAt(Math.max(0, position) + 0.6) : 0.35;
      if (dt > 0) {
        let tau = target > this.energy ? 1.1 : 2.8;
        this.energy += (target - this.energy) * ease(dt, tau);
      }
      let playingRate = (1.44 + (0.66 + (2.76 - 0.66) * this.energy - 1.44) * this.follow) * safeIntensity;
      return this.rate = 0.1 + (playingRate - 0.1) * moving, this.time += dt * this.rate, this.scale = 1 + 0.025 * this.energy * safeIntensity * moving * this.follow, this;
    }
  };

  // src/audioAnalysis.js
  var analysisCache = /* @__PURE__ */ new Map(), notFoundCache = /* @__PURE__ */ new Map(), inFlight = /* @__PURE__ */ new Map();
  function isAudioAnalysisData(data) {
    return !!data && typeof data == "object" && !!data.track && Array.isArray(data.sections) && Array.isArray(data.beats);
  }
  function getAccessToken() {
    try {
      let authState = globalThis.Spicetify?.Platform?.AuthorizationAPI?.getState?.();
      if (authState?.isAuthorized !== !1 && authState?.token?.accessToken)
        return authState.token.accessToken;
    } catch {
    }
    try {
      let sessionToken = globalThis.Spicetify?.Platform?.Session?.accessToken;
      if (typeof sessionToken == "string" && sessionToken.length > 0)
        return sessionToken;
    } catch {
    }
    return null;
  }
  async function tryRefreshToken() {
    try {
      let authApi = globalThis.Spicetify?.Platform?.AuthorizationAPI;
      if (typeof authApi?.getToken == "function") {
        let res = await authApi.getToken({ forceRefresh: !0 });
        if (res?.accessToken) return res.accessToken;
      }
    } catch {
    }
    return getAccessToken();
  }
  function makeTimeoutSignal(ms) {
    if (typeof AbortSignal < "u" && typeof AbortSignal.timeout == "function")
      return { signal: AbortSignal.timeout(ms), cleanup: () => {
      } };
    if (typeof AbortController == "function") {
      let controller = new AbortController(), timer = setTimeout(() => controller.abort(), ms);
      return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
    }
    return { signal: void 0, cleanup: () => {
    } };
  }
  async function authenticatedFetch(url) {
    let token = getAccessToken();
    if (!token) return null;
    let send = async (bearer) => {
      let { signal, cleanup } = makeTimeoutSignal(8e3);
      try {
        let headers = {
          Accept: "application/json",
          Authorization: `Bearer ${bearer}`
        }, version = globalThis.Spicetify?.Platform?.version, appPlatform = globalThis.Spicetify?.Platform?.PlatformData?.app_platform;
        return version && (headers["Spotify-App-Version"] = version), appPlatform && (headers["App-Platform"] = appPlatform), await fetch(url, { headers, signal });
      } finally {
        cleanup();
      }
    }, res = await send(token);
    if (res.status !== 401) return res;
    let refreshed = await tryRefreshToken();
    return !refreshed || refreshed === token ? res : send(refreshed);
  }
  function rememberNotFound(trackId) {
    let now = Date.now();
    if (notFoundCache.size >= 100) {
      for (let [id, expiresAt] of notFoundCache)
        expiresAt <= now && notFoundCache.delete(id);
      if (notFoundCache.size >= 100) {
        let oldest = notFoundCache.keys().next().value;
        oldest !== void 0 && notFoundCache.delete(oldest);
      }
    }
    notFoundCache.set(trackId, now + 216e5);
  }
  function storeAnalysis(trackId, data) {
    if (analysisCache.size >= 50) {
      let oldest = analysisCache.keys().next().value;
      oldest !== void 0 && analysisCache.delete(oldest);
    }
    analysisCache.set(trackId, data);
  }
  async function getAudioAnalysis(uri) {
    if (!uri || typeof uri != "string" || !uri.startsWith("spotify:track:")) return null;
    let trackId = uri.split(":")[2];
    if (!trackId) return null;
    let missUntil = notFoundCache.get(trackId);
    if (missUntil && missUntil > Date.now()) return null;
    missUntil && notFoundCache.delete(trackId);
    let cached = analysisCache.get(trackId);
    if (cached) return cached;
    if (inFlight.has(trackId)) return inFlight.get(trackId);
    let url = `https://spclient.wg.spotify.com/audio-attributes/v1/audio-analysis/${encodeURIComponent(trackId)}?format=json`, task = (async () => {
      try {
        let res = await authenticatedFetch(url);
        if (!res) return null;
        if (res.status === 404)
          return rememberNotFound(trackId), null;
        if (!res.ok) return null;
        let json = await res.json();
        return isAudioAnalysisData(json) ? (storeAnalysis(trackId, json), json) : null;
      } catch {
        return null;
      } finally {
        inFlight.delete(trackId);
      }
    })();
    return inFlight.set(trackId, task), task;
  }

  // src/compat.js
  var NPV_CANVAS_VIDEO_SELECTOR = ".canvasVideoContainerNPV video, [data-npv-root] [data-canvas-surface] video, aside video", SIDEBAR_CARD_ANCESTORS = "aside, #Desktop_PanelContainer_Id, .Root__right-sidebar, #SpicyLyricsNPVCard", SuspendController = class {
    constructor(onChange) {
      this._reasons = /* @__PURE__ */ new Set(), this._onChange = typeof onChange == "function" ? onChange : null;
    }
    set(reason, suspended) {
      let had = this._reasons.has(reason), want = !!suspended;
      return had === want ? this.isSuspended() : (want ? this._reasons.add(reason) : this._reasons.delete(reason), this._onChange && this._onChange(this.isSuspended(), this.getReasons()), this.isSuspended());
    }
    isSuspended() {
      return this._reasons.size > 0;
    }
    getReasons() {
      return Array.from(this._reasons);
    }
    has(reason) {
      return this._reasons.has(reason);
    }
  };
  function isSpicyLyricsActive(doc = globalThis.document) {
    if (!doc || typeof doc.querySelector != "function") return !1;
    try {
      if (doc.body?.classList?.contains?.("SpicyLyrics_Fullscreen") || doc.querySelector(".SpicyLyrics_Fullscreen")) return !0;
      let pages = typeof doc.querySelectorAll == "function" ? Array.from(doc.querySelectorAll("#SpicyLyricsPage")) : [doc.querySelector("#SpicyLyricsPage")].filter(Boolean);
      for (let page of pages) {
        if (page.classList?.contains?.("CardMode") || page.classList?.contains?.("TippyMode") || typeof page.closest == "function" && page.closest(SIDEBAR_CARD_ANCESTORS))
          continue;
        let style = page.style;
        if (!(page.hidden === !0 || style?.display === "none" || style?.visibility === "hidden")) {
          if (page.classList?.contains?.("Fullscreen")) return !0;
          if (typeof page.getBoundingClientRect == "function") {
            let rect = page.getBoundingClientRect();
            if (rect && rect.width > 160 && rect.height > 160) return !0;
            continue;
          }
          return !0;
        }
      }
      return !1;
    } catch {
      return !1;
    }
  }
  function setupSpicyLyricsObserver(onStateChange) {
    let doc = globalThis.document;
    if (!doc?.body) return () => {
    };
    let lastState = isSpicyLyricsActive(doc), scheduled = !1, pageObserver = null, observedPage = null, attachPageObserver = () => {
      let page = doc.querySelector("#SpicyLyricsPage");
      page !== observedPage && (pageObserver && (pageObserver.disconnect(), pageObserver = null), observedPage = page, page && typeof MutationObserver == "function" && (pageObserver = new MutationObserver(() => scheduleCheck()), pageObserver.observe(page, {
        attributes: !0,
        attributeFilter: ["class", "style", "hidden"]
      })));
    }, check = () => {
      scheduled = !1, attachPageObserver();
      let active = isSpicyLyricsActive(doc);
      active !== lastState && (lastState = active, onStateChange(active));
    }, scheduleCheck = () => {
      scheduled || (scheduled = !0, setTimeout(check, 60));
    }, observers = [];
    if (typeof MutationObserver == "function") {
      let bodyObs = new MutationObserver(() => scheduleCheck());
      bodyObs.observe(doc.body, {
        childList: !0,
        subtree: !1,
        attributes: !0,
        attributeFilter: ["class"]
      }), observers.push(bodyObs);
      let mainView = doc.querySelector("#main-view, .main-view-container");
      if (mainView) {
        let mainObs = new MutationObserver(() => scheduleCheck());
        mainObs.observe(mainView, {
          childList: !0,
          subtree: !1
        }), observers.push(mainObs);
      }
    }
    attachPageObserver(), doc.addEventListener("fullscreenchange", scheduleCheck);
    let unlistenHistory = null;
    try {
      let history = globalThis.Spicetify?.Platform?.History;
      if (typeof history?.listen == "function") {
        let sub = history.listen(() => scheduleCheck());
        typeof sub == "function" && (unlistenHistory = sub);
      }
    } catch {
    }
    let pollId = setInterval(() => {
      !doc.hidden && (!observedPage || !observedPage.isConnected) && check();
    }, 1500);
    return onStateChange(lastState), () => {
      clearInterval(pollId), doc.removeEventListener("fullscreenchange", scheduleCheck);
      for (let obs of observers) obs.disconnect();
      if (pageObserver && pageObserver.disconnect(), unlistenHistory)
        try {
          unlistenHistory();
        } catch {
        }
    };
  }
  function setupHiddenCanvasPauser() {
    let doc = globalThis.document;
    if (!doc || typeof doc.addEventListener != "function") return () => {
    };
    let pausedByUs = null, onVisibility = () => {
      try {
        if (doc.hidden) {
          let video2 = doc.querySelector(NPV_CANVAS_VIDEO_SELECTOR);
          video2 && !video2.paused && typeof video2.pause == "function" && (video2.pause(), pausedByUs = video2);
          return;
        }
        let video = pausedByUs;
        pausedByUs = null;
        let isPlaying = globalThis.Spicetify?.Player?.isPlaying?.() ?? !1;
        video && video.isConnected && video.paused && isPlaying && typeof video.play == "function" && video.play().catch(() => {
        });
      } catch {
      }
    };
    return doc.addEventListener("visibilitychange", onVisibility), () => doc.removeEventListener("visibilitychange", onVisibility);
  }

  // node_modules/@kawarp/core/dist/defaults.js
  var DEFAULTS = Object.freeze({
    warpIntensity: 1,
    blurPasses: 8,
    saturation: 1.5,
    tintColor: Object.freeze([0.157, 0.157, 0.235]),
    tintIntensity: 0.15,
    dithering: 8e-3
  }), clamp = (value, min, max) => Math.max(min, Math.min(max, value)), LIMITS = {
    warpIntensity: (value) => clamp(value, 0, 1),
    blurPasses: (value) => clamp(Math.floor(value), 0, 40),
    saturation: (value) => clamp(value, 0, 3),
    tintColor: (value) => [
      clamp(value[0], 0, 1),
      clamp(value[1], 0, 1),
      clamp(value[2], 0, 1)
    ],
    tintIntensity: (value) => clamp(value, 0, 1),
    dithering: (value) => clamp(value, 0, 0.1)
  };

  // node_modules/@kawarp/core/dist/index.js
  var DEFAULT_VIDEO_OPTIONS = {
    sampleWidth: 128,
    sampleHeight: 72,
    downsampleFactor: 2,
    frameRate: 0,
    smoothing: 0
  }, VIDEO_SEEK_THRESHOLD_SECONDS = 0.25, VIDEO_SMOOTHING_SETTLE_RESPONSES = 8, boundedOption = (value, fallback, min, max) => typeof value == "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback, textureSourceSize = (source) => "naturalWidth" in source ? [source.naturalWidth, source.naturalHeight] : "videoWidth" in source ? [source.videoWidth, source.videoHeight] : "displayWidth" in source ? [source.displayWidth, source.displayHeight] : [source.width, source.height], VERTEX_SHADER = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  varying vec2 v_texCoord;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = a_texCoord;
  }
`, KAWASE_BLUR_SHADER = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform vec2 u_resolution;
  uniform float u_offset;
  varying vec2 v_texCoord;

  void main() {
    highp vec2 texelSize = 1.0 / u_resolution;
    highp vec4 color = vec4(0.0);

    color += texture2D(u_texture, v_texCoord + vec2(-u_offset, -u_offset) * texelSize);
    color += texture2D(u_texture, v_texCoord + vec2(u_offset, -u_offset) * texelSize);
    color += texture2D(u_texture, v_texCoord + vec2(-u_offset, u_offset) * texelSize);
    color += texture2D(u_texture, v_texCoord + vec2(u_offset, u_offset) * texelSize);

    gl_FragColor = color * 0.25;
  }
`, BLEND_SHADER = `
  precision highp float;
  uniform sampler2D u_texture1;
  uniform sampler2D u_texture2;
  uniform float u_blend;
  varying vec2 v_texCoord;

  void main() {
    vec4 color1 = texture2D(u_texture1, v_texCoord);
    vec4 color2 = texture2D(u_texture2, v_texCoord);
    gl_FragColor = mix(color1, color2, u_blend);
  }
`, TINT_SHADER = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform vec3 u_tintColor;
  uniform float u_tintIntensity;
  varying vec2 v_texCoord;

  void main() {
    vec4 color = texture2D(u_texture, v_texCoord);
    float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));

    // darkMask: 1.0 for black, 0.0 for luma >= 0.5
    float darkMask = 1.0 - smoothstep(0.0, 0.5, luma);

    // Blend dark areas toward tint color
    color.rgb = mix(color.rgb, u_tintColor, darkMask * u_tintIntensity);

    gl_FragColor = color;
  }
`, DOMAIN_WARP_SHADER = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform float u_time;
  uniform float u_intensity;
  varying vec2 v_texCoord;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                        -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  void main() {
    vec2 uv = v_texCoord;
    float t = u_time * 0.05;

    vec2 center = uv - 0.5;
    float centerWeight = 1.0 - smoothstep(0.0, 0.7, length(center));

    // Large-scale movement (slow, big blobs)
    float n1 = snoise(uv * 0.35 + vec2(t, t * 0.7));
    float n2 = snoise(uv * 0.35 + vec2(-t * 0.8, t * 0.5) + vec2(50.0, 50.0));

    // Medium-scale detail (adds organic movement)
    float n3 = snoise(uv * 0.9 + vec2(t * 1.2, -t) + vec2(100.0, 0.0));
    float n4 = snoise(uv * 0.9 + vec2(-t, t * 1.1) + vec2(0.0, 100.0));

    // Combine two octaves
    vec2 warp = vec2(
      n1 * 0.65 + n3 * 0.35,
      n2 * 0.65 + n4 * 0.35
    ) * centerWeight;

    vec2 warpedUV = uv + warp * u_intensity;
    warpedUV = clamp(warpedUV, 0.0, 1.0);

    gl_FragColor = texture2D(u_texture, warpedUV);
  }
`, OUTPUT_SHADER = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform float u_saturation;
  uniform float u_dithering;
  uniform float u_time;
  uniform float u_scale;
  uniform vec2 u_resolution;
  varying vec2 v_texCoord;

  highp float hash(highp vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec2 uv = (v_texCoord - 0.5) / u_scale + 0.5;
    uv = clamp(uv, 0.0, 1.0);

    vec4 color = texture2D(u_texture, uv);

    vec2 center = v_texCoord - 0.5;
    float vignette = 1.0 - dot(center, center) * 0.3;
    color.rgb *= vignette;

    float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    color.rgb = mix(vec3(gray), color.rgb, u_saturation);

    highp vec2 pixelPos = floor(v_texCoord * u_resolution);
    highp float noise = hash(vec3(pixelPos, floor(u_time * 60.0)));
    color.rgb += (noise - 0.5) * u_dithering;

    gl_FragColor = color;
  }
`, DOWNSAMPLE_SHADER = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform vec2 u_texelSize;
  varying vec2 v_texCoord;

  void main() {
    vec2 offset = u_texelSize * 0.25;
    gl_FragColor = 0.25 * (
      texture2D(u_texture, v_texCoord + vec2(-offset.x, -offset.y)) +
      texture2D(u_texture, v_texCoord + vec2(offset.x, -offset.y)) +
      texture2D(u_texture, v_texCoord + vec2(-offset.x, offset.y)) +
      texture2D(u_texture, v_texCoord + vec2(offset.x, offset.y))
    );
  }
`, SMOOTHING_SHADER = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform sampler2D u_history;
  uniform float u_response;
  uniform float u_minStep;
  varying vec2 v_texCoord;

  void main() {
    vec4 history = texture2D(u_history, v_texCoord);
    vec4 current = texture2D(u_texture, v_texCoord);
    vec4 blended = mix(history, current, u_response);
    vec4 remaining = current - history;
    vec4 minimal = history + sign(remaining) * min(abs(remaining), vec4(u_minStep));
    gl_FragColor = mix(
      minimal,
      blended,
      step(abs(minimal - history), abs(blended - history))
    );
  }
`, Kawarp = class {
    canvas;
    gl;
    halfFloatExt = null;
    halfFloatLinearExt = null;
    // Shader programs
    blurProgram;
    blendProgram;
    tintProgram;
    warpProgram;
    outputProgram;
    // Buffers
    positionBuffer;
    texCoordBuffer;
    // Source texture (original image)
    sourceTexture;
    // Small FBOs for blur (BLUR_SIZE x BLUR_SIZE)
    blurFBO1;
    blurFBO2;
    // Album FBOs for crossfade (BLUR_SIZE x BLUR_SIZE)
    currentAlbumFBO;
    nextAlbumFBO;
    // Full-res FBO for warp output
    warpFBO;
    // Animation state
    animationId = null;
    lastFrameTime = 0;
    accumulatedTime = 0;
    isPlaying = !1;
    disposed = !1;
    // Transition state
    isTransitioning = !1;
    transitionStartTime = 0;
    _transitionDuration;
    // Options
    _warpIntensity;
    _blurPasses;
    _animationSpeed;
    _targetAnimationSpeed;
    _saturation;
    _tintColor;
    _tintIntensity;
    _dithering;
    _scale;
    hasImage = !1;
    // WebGL2 high-precision state (null/false on the default WebGL1 path)
    gl2;
    halfFloatRenderTargets = !1;
    float32RenderTargets = !1;
    floatLinearFiltering = !1;
    _highPrecisionOutput = !1;
    highPrecisionInputRequested;
    // Texture the blur reads from: the image source or the latest video frame
    activeSourceTexture;
    imageSourceWidth = 0;
    imageSourceHeight = 0;
    videoFrameWidth = 0;
    videoFrameHeight = 0;
    // Video source state
    video = null;
    // An in-flight image load is dropped only when a later loadVideo call has
    // since put a video frame on screen
    videoLoadCount = 0;
    // videoLoadCount of the last video that put a frame on screen
    shownVideoLoad = 0;
    videoOptions = { ...DEFAULT_VIDEO_OPTIONS };
    videoCallbackId = null;
    videoUploadTexture = null;
    videoStages = [];
    videoHistory = [];
    videoHistoryIndex = 0;
    hasVideoHistory = !1;
    // Latest downsampled frame the history is easing toward, null once settled
    videoSmoothingTarget = null;
    videoSmoothingTargetAt = 0;
    videoSmoothedAt = 0;
    // Smallest change the history format can store; 0 for float32
    videoHistoryStep = 0;
    // Ideal time of the last sample on the frameRate cadence
    videoSampleSlot = Number.NEGATIVE_INFINITY;
    videoTargetsStale = !0;
    videoSourceWidth = 0;
    videoSourceHeight = 0;
    videoFrameTime = 0;
    videoMediaTime = 0;
    videoFrameShown = !1;
    videoFramePending = !1;
    retainedVideoFrame = null;
    samplingPrograms = null;
    sampleTargets = [];
    sampleTargetsLayout = [0, 0, 0];
    pendingSampleSize = 0;
    samplePixelBuffer = null;
    pendingSample = null;
    // Cached attribute locations
    attribs;
    // Cached uniform locations
    uniforms;
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      let contextAttributes = {
        alpha: !0,
        antialias: !1,
        depth: !1,
        stencil: !1,
        preserveDrawingBuffer: !0,
        powerPreference: "high-performance"
      }, gl2 = options.highPrecisionInput || options.highPrecisionOutput ? canvas.getContext("webgl2", contextAttributes) : null, gl = gl2 ?? canvas.getContext("webgl", contextAttributes);
      if (!gl)
        throw new Error("WebGL not supported");
      this.gl = gl, this.gl2 = gl2, this.highPrecisionInputRequested = !!gl2 && !!options.highPrecisionInput, this.halfFloatExt = gl.getExtension("OES_texture_half_float"), this.halfFloatLinearExt = gl.getExtension("OES_texture_half_float_linear"), gl2 && (this.float32RenderTargets = !!gl2.getExtension("EXT_color_buffer_float"), this.halfFloatRenderTargets = this.float32RenderTargets || !!gl2.getExtension("EXT_color_buffer_half_float"), this.floatLinearFiltering = !!gl2.getExtension("OES_texture_float_linear")), this._warpIntensity = options.warpIntensity ?? DEFAULTS.warpIntensity, this._blurPasses = options.blurPasses ?? DEFAULTS.blurPasses, this._animationSpeed = options.animationSpeed ?? 1, this._targetAnimationSpeed = this._animationSpeed, this._transitionDuration = options.transitionDuration ?? 1e3, this._saturation = options.saturation ?? DEFAULTS.saturation, this._tintColor = [...options.tintColor ?? DEFAULTS.tintColor], this._tintIntensity = options.tintIntensity ?? DEFAULTS.tintIntensity, this._dithering = options.dithering ?? DEFAULTS.dithering, this._scale = options.scale ?? 1, this.blurProgram = this.createProgram(VERTEX_SHADER, KAWASE_BLUR_SHADER), this.blendProgram = this.createProgram(VERTEX_SHADER, BLEND_SHADER), this.tintProgram = this.createProgram(VERTEX_SHADER, TINT_SHADER), this.warpProgram = this.createProgram(VERTEX_SHADER, DOMAIN_WARP_SHADER), this.outputProgram = this.createProgram(VERTEX_SHADER, OUTPUT_SHADER), this.attribs = {
        position: gl.getAttribLocation(this.blurProgram, "a_position"),
        texCoord: gl.getAttribLocation(this.blurProgram, "a_texCoord")
      }, this.uniforms = {
        blur: {
          resolution: gl.getUniformLocation(this.blurProgram, "u_resolution"),
          texture: gl.getUniformLocation(this.blurProgram, "u_texture"),
          offset: gl.getUniformLocation(this.blurProgram, "u_offset")
        },
        blend: {
          texture1: gl.getUniformLocation(this.blendProgram, "u_texture1"),
          texture2: gl.getUniformLocation(this.blendProgram, "u_texture2"),
          blend: gl.getUniformLocation(this.blendProgram, "u_blend")
        },
        warp: {
          texture: gl.getUniformLocation(this.warpProgram, "u_texture"),
          time: gl.getUniformLocation(this.warpProgram, "u_time"),
          intensity: gl.getUniformLocation(this.warpProgram, "u_intensity")
        },
        tint: {
          texture: gl.getUniformLocation(this.tintProgram, "u_texture"),
          tintColor: gl.getUniformLocation(this.tintProgram, "u_tintColor"),
          tintIntensity: gl.getUniformLocation(this.tintProgram, "u_tintIntensity")
        },
        output: {
          texture: gl.getUniformLocation(this.outputProgram, "u_texture"),
          saturation: gl.getUniformLocation(this.outputProgram, "u_saturation"),
          dithering: gl.getUniformLocation(this.outputProgram, "u_dithering"),
          time: gl.getUniformLocation(this.outputProgram, "u_time"),
          scale: gl.getUniformLocation(this.outputProgram, "u_scale"),
          resolution: gl.getUniformLocation(this.outputProgram, "u_resolution")
        }
      }, this.positionBuffer = this.createBuffer(new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1])), this.texCoordBuffer = this.createBuffer(new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1])), this.sourceTexture = this.createTexture(), this.activeSourceTexture = this.sourceTexture, this.blurFBO1 = this.createFramebuffer(128, 128, !0), this.blurFBO2 = this.createFramebuffer(128, 128, !0), this.currentAlbumFBO = this.createFramebuffer(128, 128, !0), this.nextAlbumFBO = this.createFramebuffer(128, 128, !0);
      let initW = Math.max(1, canvas.width || 640), initH = Math.max(1, canvas.height || 360);
      this.warpFBO = this.createFramebuffer(initW, initH, !0), options.highPrecisionOutput && this.applyFloatDrawingBuffer();
    }
    /** Whether the drawing buffer is float16 (requested via highPrecisionOutput) */
    get highPrecisionOutput() {
      return this._highPrecisionOutput;
    }
    /** Whether smoothed video keeps float32 color history (requested via highPrecisionInput) */
    get highPrecisionInput() {
      return this.highPrecisionInputRequested && this.float32RenderTargets;
    }
    // Getters and setters
    get warpIntensity() {
      return this._warpIntensity;
    }
    set warpIntensity(value) {
      this._warpIntensity = LIMITS.warpIntensity(value);
    }
    get blurPasses() {
      return this._blurPasses;
    }
    set blurPasses(value) {
      let newValue = LIMITS.blurPasses(value);
      newValue !== this._blurPasses && (this._blurPasses = newValue, this.hasImage && this.reblurCurrentImage());
    }
    get animationSpeed() {
      return this._targetAnimationSpeed;
    }
    set animationSpeed(value) {
      this._targetAnimationSpeed = Math.max(0, Math.min(16, value));
    }
    get transitionDuration() {
      return this._transitionDuration;
    }
    set transitionDuration(value) {
      this._transitionDuration = Math.max(0, Math.min(5e3, value));
    }
    get saturation() {
      return this._saturation;
    }
    set saturation(value) {
      this._saturation = LIMITS.saturation(value);
    }
    get tintColor() {
      return this._tintColor;
    }
    set tintColor(value) {
      let newValue = LIMITS.tintColor(value);
      newValue.some((v, i) => v !== this._tintColor[i]) && (this._tintColor = newValue, this.hasImage && this.reblurCurrentImage());
    }
    get tintIntensity() {
      return this._tintIntensity;
    }
    set tintIntensity(value) {
      let newValue = LIMITS.tintIntensity(value);
      newValue !== this._tintIntensity && (this._tintIntensity = newValue, this.hasImage && this.reblurCurrentImage());
    }
    get dithering() {
      return this._dithering;
    }
    set dithering(value) {
      this._dithering = LIMITS.dithering(value);
    }
    get scale() {
      return this._scale;
    }
    set scale(value) {
      this._scale = Math.max(0.01, Math.min(4, value));
    }
    setOptions(options) {
      options.warpIntensity !== void 0 && (this.warpIntensity = options.warpIntensity), options.blurPasses !== void 0 && (this.blurPasses = options.blurPasses), options.animationSpeed !== void 0 && (this.animationSpeed = options.animationSpeed), options.transitionDuration !== void 0 && (this.transitionDuration = options.transitionDuration), options.saturation !== void 0 && (this.saturation = options.saturation), options.tintColor !== void 0 && (this.tintColor = options.tintColor), options.tintIntensity !== void 0 && (this.tintIntensity = options.tintIntensity), options.dithering !== void 0 && (this.dithering = options.dithering), options.scale !== void 0 && (this.scale = options.scale);
    }
    getOptions() {
      return {
        warpIntensity: this._warpIntensity,
        blurPasses: this._blurPasses,
        animationSpeed: this._targetAnimationSpeed,
        transitionDuration: this._transitionDuration,
        saturation: this._saturation,
        tintColor: this._tintColor,
        tintIntensity: this._tintIntensity,
        dithering: this._dithering,
        scale: this._scale
      };
    }
    // Image loading methods
    async loadImage(src) {
      if (!src)
        return;
      let videoLoadsAtStart = this.videoLoadCount, bitmap = null;
      try {
        let res = await fetch(src, { mode: "cors" });
        if (res.ok) {
          let blob = await res.blob();
          bitmap = await createImageBitmap(blob);
        }
      } catch {
      }
      if (bitmap || (bitmap = await new Promise((resolve, reject) => {
        let img = new Image();
        img.crossOrigin = "anonymous", img.onload = () => resolve(img), img.onerror = () => reject(new Error(`Failed to load image: ${src}`)), img.src = src;
      })), this.disposed || this.shownVideoLoad > videoLoadsAtStart) {
        "close" in bitmap && bitmap.close();
        return;
      }
      let posterForVideo = !!this.video && this.videoLoadCount !== videoLoadsAtStart, gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture), gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0), gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap), [this.imageSourceWidth, this.imageSourceHeight] = textureSourceSize(bitmap), "close" in bitmap && typeof bitmap.close == "function" && bitmap.close(), this.processNewImage(this.sourceTexture, posterForVideo);
    }
    loadImageElement(source) {
      this.showImageElement(source, !1);
    }
    showImageElement(source, posterForVideo) {
      this.gl.bindTexture(this.gl.TEXTURE_2D, this.sourceTexture), this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, source), [this.imageSourceWidth, this.imageSourceHeight] = textureSourceSize(source), this.processNewImage(this.sourceTexture, posterForVideo);
    }
    loadImageData(data, width, height) {
      this.gl.bindTexture(this.gl.TEXTURE_2D, this.sourceTexture), this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, width, height, 0, this.gl.RGBA, this.gl.UNSIGNED_BYTE, data instanceof Uint8ClampedArray ? new Uint8Array(data.buffer) : data), this.imageSourceWidth = width, this.imageSourceHeight = height, this.processNewImage();
    }
    loadFromImageData(imageData) {
      this.loadImageData(imageData.data, imageData.width, imageData.height);
    }
    async loadBlob(blob) {
      let videoLoadsAtStart = this.videoLoadCount, bitmap = await createImageBitmap(blob);
      if (this.disposed || this.shownVideoLoad > videoLoadsAtStart) {
        bitmap.close();
        return;
      }
      let posterForVideo = !!this.video && this.videoLoadCount !== videoLoadsAtStart;
      this.showImageElement(bitmap, posterForVideo), bitmap.close();
    }
    loadBase64(base64) {
      let src = base64.startsWith("data:") ? base64 : `data:image/png;base64,${base64}`;
      return this.loadImage(src);
    }
    async loadArrayBuffer(buffer, mimeType = "image/png") {
      let blob = new Blob([buffer], { type: mimeType });
      return this.loadBlob(blob);
    }
    loadGradient(colors, angle = 135) {
      let canvas = document.createElement("canvas");
      canvas.width = 512, canvas.height = 512;
      let ctx = canvas.getContext("2d");
      if (!ctx)
        return;
      let angleRad = angle * Math.PI / 180, x1 = 512 / 2 - Math.cos(angleRad) * 512, y1 = 512 / 2 - Math.sin(angleRad) * 512, x2 = 512 / 2 + Math.cos(angleRad) * 512, y2 = 512 / 2 + Math.sin(angleRad) * 512, gradient = ctx.createLinearGradient(x1, y1, x2, y2);
      colors.forEach((color, i) => {
        gradient.addColorStop(i / (colors.length - 1), color);
      }), ctx.fillStyle = gradient, ctx.fillRect(0, 0, 512, 512), this.loadImageElement(canvas);
    }
    /**
     * Use a playing video as the source. Each decoded frame is imported on the
     * GPU, downsampled in stages, optionally smoothed over time, and blurred in
     * place. The first frame crossfades from the current image (instantly on a
     * stopped instance). Video renders
     * upright; images keep their historical flipped orientation.
     *
     * Calling again with the same element only updates the options. A stopped
     * instance skips frames from a playing video and draws single frames from a
     * paused one, so seeking while paused stays visible.
     */
    loadVideo(video, options = {}) {
      if (this.disposed)
        return;
      if (typeof video.requestVideoFrameCallback != "function")
        throw new Error("Video sources require requestVideoFrameCallback");
      let isNewVideo = this.video !== video;
      isNewVideo && (this.videoLoadCount++, this.unloadVideo(), this.video = video, this.videoFrameShown = !1, this.hasVideoHistory = !1, this.videoSampleSlot = Number.NEGATIVE_INFINITY);
      let nextOptions = {
        sampleWidth: Math.round(boundedOption(options.sampleWidth, DEFAULT_VIDEO_OPTIONS.sampleWidth, 1, 1024)),
        sampleHeight: Math.round(boundedOption(options.sampleHeight, DEFAULT_VIDEO_OPTIONS.sampleHeight, 1, 1024)),
        downsampleFactor: boundedOption(options.downsampleFactor, DEFAULT_VIDEO_OPTIONS.downsampleFactor, 1.25, 4),
        frameRate: boundedOption(options.frameRate, DEFAULT_VIDEO_OPTIONS.frameRate, 0, 240),
        smoothing: boundedOption(options.smoothing, DEFAULT_VIDEO_OPTIONS.smoothing, 0, 1e4),
        onError: options.onError
      }, previousOptions = this.videoOptions;
      (isNewVideo || nextOptions.sampleWidth !== previousOptions.sampleWidth || nextOptions.sampleHeight !== previousOptions.sampleHeight || nextOptions.downsampleFactor !== previousOptions.downsampleFactor || nextOptions.smoothing > 0 != previousOptions.smoothing > 0) && (this.videoTargetsStale = !0), this.videoOptions = nextOptions, this.requestVideoFrame(), video.readyState >= video.HAVE_CURRENT_DATA && (isNewVideo || video.paused && this.videoTargetsStale) && this.processVideoFrame(performance.now(), video.currentTime);
    }
    /**
     * Stop following the video. The last frame stays on screen until the next
     * image or video is loaded.
     */
    unloadVideo() {
      let video = this.video;
      video && (this.videoCallbackId !== null && (video.cancelVideoFrameCallback(this.videoCallbackId), this.videoCallbackId = null), video.removeEventListener("pause", this.resumeVideoCallbacks), this.video = null, this.videoFramePending = !1, this.releaseVideoTargets(), this.videoUploadTexture && (this.gl.deleteTexture(this.videoUploadTexture), this.videoUploadTexture = null));
    }
    /**
     * Read a small RGBA8 thumbnail (size x size, bottom row of the rendered
     * orientation first) of the current source, e.g. to measure brightness. WebGL2 reads asynchronously
     * through a pixel buffer and fence; WebGL1 reads synchronously.
     * Resolves to null when there is no source or the instance is disposed.
     */
    sampleSource(size = 32) {
      if (this.disposed || !this.hasImage)
        return Promise.resolve(null);
      let edge = Math.round(boundedOption(size, 32, 1, 128));
      if (this.pendingSample)
        return this.pendingSampleSize === edge ? this.pendingSample : this.pendingSample.then(() => this.sampleSource(edge));
      let gl = this.gl, [sourceWidth, sourceHeight] = this.activeSourceTexture === this.sourceTexture ? [this.imageSourceWidth, this.imageSourceHeight] : [this.videoFrameWidth, this.videoFrameHeight];
      this.prepareSampleTargets(sourceWidth, sourceHeight, edge);
      let sampledTexture = this.activeSourceTexture;
      for (let stage of this.sampleTargets)
        this.drawDownsample(sampledTexture, stage), sampledTexture = stage.texture;
      let pixels = new Uint8Array(edge * edge * 4), gl2 = this.gl2;
      if (!gl2)
        return gl.readPixels(0, 0, edge, edge, gl.RGBA, gl.UNSIGNED_BYTE, pixels), Promise.resolve(pixels);
      this.samplePixelBuffer ??= gl2.createBuffer(), gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, this.samplePixelBuffer), gl2.bufferData(gl2.PIXEL_PACK_BUFFER, pixels.byteLength, gl2.STREAM_READ), gl2.readPixels(0, 0, edge, edge, gl2.RGBA, gl2.UNSIGNED_BYTE, 0), gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, null);
      let fence = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!fence)
        return Promise.resolve(null);
      gl2.flush();
      let sample = new Promise((resolve) => {
        let poll = () => {
          if (this.disposed) {
            gl2.deleteSync(fence), resolve(null);
            return;
          }
          let status = gl2.clientWaitSync(fence, 0, 0);
          if (status === gl2.TIMEOUT_EXPIRED) {
            setTimeout(poll, 4);
            return;
          }
          if (gl2.deleteSync(fence), status === gl2.WAIT_FAILED) {
            resolve(null);
            return;
          }
          gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, this.samplePixelBuffer), gl2.getBufferSubData(gl2.PIXEL_PACK_BUFFER, 0, pixels), gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, null), resolve(pixels);
        };
        setTimeout(poll, 0);
      }).finally(() => {
        this.pendingSample = null;
      });
      return this.pendingSample = sample, this.pendingSampleSize = edge, sample;
    }
    /**
     * Halving stages from the source down to size x size. A single 4-tap
     * reduction from full-resolution artwork would skip most texels and alias.
     */
    prepareSampleTargets(sourceWidth, sourceHeight, edge) {
      let [cachedWidth, cachedHeight, cachedEdge] = this.sampleTargetsLayout;
      if (sourceWidth === cachedWidth && sourceHeight === cachedHeight && edge === cachedEdge)
        return;
      for (let target of this.sampleTargets)
        this.deleteFramebuffer(target);
      this.sampleTargets = [];
      let width = sourceWidth, height = sourceHeight;
      for (; width > edge * 2 || height > edge * 2; )
        width = Math.max(edge, Math.ceil(width / 2)), height = Math.max(edge, Math.ceil(height / 2)), this.sampleTargets.push(this.createByteFramebuffer(width, height));
      this.sampleTargets.push(this.createByteFramebuffer(edge, edge)), this.sampleTargetsLayout = [sourceWidth, sourceHeight, edge];
    }
    createByteFramebuffer(width, height) {
      return this.gl2 ? this.createSizedFramebuffer(width, height, this.gl2.RGBA8) : this.createFramebuffer(width, height);
    }
    requestVideoFrame() {
      !this.video || this.videoCallbackId !== null || (this.videoCallbackId = this.video.requestVideoFrameCallback(this.handleVideoFrame));
    }
    handleVideoFrame = (now, metadata) => {
      this.videoCallbackId = null;
      let video = this.video;
      if (!video || this.disposed)
        return;
      if (!this.isPlaying && !video.paused) {
        this.videoFramePending = !0, video.addEventListener("pause", this.resumeVideoCallbacks, {
          once: !0
        });
        return;
      }
      this.requestVideoFrame();
      let { frameRate } = this.videoOptions;
      if (frameRate > 0 && !video.paused) {
        let interval = 1e3 / frameRate;
        if (now < this.videoSampleSlot + interval * 0.75)
          return;
      }
      this.processVideoFrame(now, metadata.mediaTime);
    };
    resumeVideoCallbacks = () => {
      this.requestVideoFrame();
    };
    processVideoFrame(now, mediaTime) {
      let video = this.video;
      if (!video || video.readyState < video.HAVE_CURRENT_DATA || video.videoWidth === 0 || video.videoHeight === 0)
        return;
      let gl = this.gl, elapsedMs = now - this.videoFrameTime;
      try {
        this.prepareVideoTargets(video.videoWidth, video.videoHeight), gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, this.videoUploadTexture), gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !0), gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      } catch (error) {
        let { onError } = this.videoOptions;
        this.unloadVideo(), onError?.(error);
        return;
      } finally {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !1);
      }
      let frameTexture = this.videoUploadTexture;
      for (let stage of this.videoStages)
        this.drawDownsample(frameTexture, stage), frameTexture = stage.texture;
      let { smoothing } = this.videoOptions, easedByRenderLoop = !1;
      if (smoothing > 0) {
        let expectedMediaAdvance = elapsedMs / 1e3 * video.playbackRate, seeked = Math.abs(mediaTime - this.videoMediaTime - expectedMediaAdvance) > VIDEO_SEEK_THRESHOLD_SECONDS;
        !this.hasVideoHistory || !this.videoFrameShown || !this.isPlaying || video.paused || seeked ? (frameTexture = this.drawSmoothing(frameTexture, 1), this.videoSmoothingTarget = null) : (this.videoSmoothingTarget || (this.videoSmoothedAt = now), this.videoSmoothingTarget = frameTexture, this.videoSmoothingTargetAt = now, easedByRenderLoop = !0), this.hasVideoHistory = !0;
      } else
        this.hasVideoHistory = !1;
      let { frameRate } = this.videoOptions;
      if (frameRate > 0) {
        let interval = 1e3 / frameRate;
        this.videoSampleSlot = now - this.videoSampleSlot > interval * 2 ? now : this.videoSampleSlot + interval;
      }
      this.videoFrameTime = now, this.videoMediaTime = mediaTime, this.videoFrameWidth = this.videoOptions.sampleWidth, this.videoFrameHeight = this.videoOptions.sampleHeight, easedByRenderLoop || this.showVideoFrame(frameTexture);
    }
    // Easing per animation frame keeps a low frame rate source from stepping
    advanceVideoSmoothing(timestamp) {
      let target = this.videoSmoothingTarget;
      if (!target)
        return;
      let { smoothing } = this.videoOptions, settled = timestamp - this.videoSmoothingTargetAt >= smoothing * VIDEO_SMOOTHING_SETTLE_RESPONSES, elapsedMs = Math.max(0, timestamp - this.videoSmoothedAt);
      this.videoSmoothedAt = timestamp;
      let response = settled ? 1 : 1 - Math.exp(-elapsedMs / smoothing);
      this.activeSourceTexture = this.drawSmoothing(target, response), this.releaseRetainedVideoFrame(), this.blurSourceInto(this.nextAlbumFBO), settled && (this.videoSmoothingTarget = null);
    }
    showVideoFrame(texture) {
      this.videoFrameShown ? (this.activeSourceTexture = texture, this.releaseRetainedVideoFrame(), this.blurSourceInto(this.nextAlbumFBO)) : (this.videoFrameShown = !0, this.shownVideoLoad = this.videoLoadCount, this.processNewImage(texture), this.isPlaying || (this.isTransitioning = !1)), this.isPlaying || this.render(this.accumulatedTime);
    }
    prepareVideoTargets(videoWidth, videoHeight) {
      if (!this.videoTargetsStale && videoWidth === this.videoSourceWidth && videoHeight === this.videoSourceHeight)
        return;
      this.releaseVideoTargets(), this.videoUploadTexture ??= this.createTexture();
      let { sampleWidth, sampleHeight, downsampleFactor, smoothing } = this.videoOptions, width = videoWidth, height = videoHeight;
      for (; width > sampleWidth * downsampleFactor || height > sampleHeight * downsampleFactor; ) {
        let nextWidth = Math.max(sampleWidth, Math.ceil(width / downsampleFactor)), nextHeight = Math.max(sampleHeight, Math.ceil(height / downsampleFactor));
        if (nextWidth === width && nextHeight === height)
          break;
        width = nextWidth, height = nextHeight, this.videoStages.push(this.createFramebuffer(width, height, !0));
      }
      if (this.videoStages.push(this.createFramebuffer(sampleWidth, sampleHeight, !0)), smoothing > 0) {
        let float32History = this.highPrecisionInputRequested && this.float32RenderTargets;
        for (let i = 0; i < 2; i++)
          this.videoHistory.push(this.gl2 && float32History ? this.createSizedFramebuffer(sampleWidth, sampleHeight, this.gl2.RGBA32F) : this.createFramebuffer(sampleWidth, sampleHeight, !0));
        let halfFloatHistory = this.gl2 ? this.halfFloatRenderTargets : !!(this.halfFloatExt && this.halfFloatLinearExt);
        this.videoHistoryStep = float32History ? this.float32RenderTargets ? 0 : 1 / 255 : halfFloatHistory ? 1 / 1024 : 1 / 255;
      }
      this.hasVideoHistory = !1, this.videoSourceWidth = videoWidth, this.videoSourceHeight = videoHeight, this.videoTargetsStale = !1;
    }
    /**
     * Free video render targets. The one the blur currently reads from is
     * retained so re-blurring keeps working until another source replaces it.
     */
    releaseVideoTargets() {
      for (let target of [...this.videoStages, ...this.videoHistory])
        target.texture === this.activeSourceTexture ? (this.releaseRetainedVideoFrame(), this.retainedVideoFrame = target) : this.deleteFramebuffer(target);
      this.videoStages = [], this.videoHistory = [], this.videoSmoothingTarget = null, this.videoTargetsStale = !0;
    }
    releaseRetainedVideoFrame() {
      !this.retainedVideoFrame || this.retainedVideoFrame.texture === this.activeSourceTexture || (this.deleteFramebuffer(this.retainedVideoFrame), this.retainedVideoFrame = null);
    }
    getSamplingPrograms() {
      if (this.samplingPrograms)
        return this.samplingPrograms;
      let gl = this.gl, downsample = this.createProgram(VERTEX_SHADER, DOWNSAMPLE_SHADER), smoothing = this.createProgram(VERTEX_SHADER, SMOOTHING_SHADER);
      return this.samplingPrograms = {
        downsample,
        smoothing,
        downsampleUniforms: {
          texture: gl.getUniformLocation(downsample, "u_texture"),
          texelSize: gl.getUniformLocation(downsample, "u_texelSize")
        },
        smoothingUniforms: {
          texture: gl.getUniformLocation(smoothing, "u_texture"),
          history: gl.getUniformLocation(smoothing, "u_history"),
          response: gl.getUniformLocation(smoothing, "u_response"),
          minStep: gl.getUniformLocation(smoothing, "u_minStep")
        }
      }, this.samplingPrograms;
    }
    drawDownsample(source, target) {
      let gl = this.gl, programs = this.getSamplingPrograms();
      gl.useProgram(programs.downsample), this.setupAttributes(), gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer), gl.viewport(0, 0, target.width, target.height), gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, source), gl.uniform1i(programs.downsampleUniforms.texture, 0), gl.uniform2f(programs.downsampleUniforms.texelSize, 1 / target.width, 1 / target.height), gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    drawSmoothing(source, response) {
      let gl = this.gl, programs = this.getSamplingPrograms(), history = this.videoHistory[this.videoHistoryIndex];
      this.videoHistoryIndex = 1 - this.videoHistoryIndex;
      let target = this.videoHistory[this.videoHistoryIndex];
      return !history || !target ? source : (gl.useProgram(programs.smoothing), this.setupAttributes(), gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer), gl.viewport(0, 0, target.width, target.height), gl.activeTexture(gl.TEXTURE1), gl.bindTexture(gl.TEXTURE_2D, history.texture), gl.uniform1i(programs.smoothingUniforms.history, 1), gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, source), gl.uniform1i(programs.smoothingUniforms.texture, 0), gl.uniform1f(programs.smoothingUniforms.response, response), gl.uniform1f(programs.smoothingUniforms.minStep, this.videoHistoryStep), gl.drawArrays(gl.TRIANGLES, 0, 6), target.texture);
    }
    /**
     * Process a new image: blur it and start transition
     * This is the key optimization - blur only runs here, not every frame!
     */
    processNewImage(texture = this.sourceTexture, keepVideo = !1) {
      if (texture === this.sourceTexture && !keepVideo && this.unloadVideo(), this.activeSourceTexture = texture, this.releaseRetainedVideoFrame(), !this.hasImage) {
        this.blurSourceInto(this.nextAlbumFBO), this.blurSourceInto(this.currentAlbumFBO), this.hasImage = !0, this.isTransitioning = !1;
        return;
      }
      let previousAlbumFBO = this.currentAlbumFBO;
      this.currentAlbumFBO = this.nextAlbumFBO, this.nextAlbumFBO = previousAlbumFBO, this.blurSourceInto(this.nextAlbumFBO), this.isTransitioning = !0, this.transitionStartTime = performance.now();
    }
    /**
     * Re-blur the current image (used when blurPasses changes)
     * Updates nextAlbumFBO in place without starting a transition
     */
    reblurCurrentImage() {
      this.blurSourceInto(this.nextAlbumFBO);
    }
    /**
     * Blur the source texture into the target FBO (with tint applied before blur)
     */
    blurSourceInto(targetFBO) {
      let gl = this.gl;
      gl.useProgram(this.tintProgram), this.setupAttributes(), gl.bindFramebuffer(gl.FRAMEBUFFER, this.blurFBO1.framebuffer), gl.viewport(0, 0, 128, 128), gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, this.activeSourceTexture), gl.uniform1i(this.uniforms.tint.texture, 0), gl.uniform3fv(this.uniforms.tint.tintColor, this._tintColor), gl.uniform1f(this.uniforms.tint.tintIntensity, this._tintIntensity), gl.drawArrays(gl.TRIANGLES, 0, 6), gl.useProgram(this.blurProgram), this.setupAttributes(), gl.uniform2f(this.uniforms.blur.resolution, 128, 128), gl.uniform1i(this.uniforms.blur.texture, 0);
      let readFBO = this.blurFBO1, writeFBO = this.blurFBO2;
      for (let i = 0; i < this._blurPasses; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, writeFBO.framebuffer), gl.viewport(0, 0, 128, 128), gl.bindTexture(gl.TEXTURE_2D, readFBO.texture), gl.uniform1f(this.uniforms.blur.offset, i + 0.5), gl.drawArrays(gl.TRIANGLES, 0, 6);
        let swap = readFBO;
        readFBO = writeFBO, writeFBO = swap;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetFBO.framebuffer), gl.viewport(0, 0, 128, 128), gl.bindTexture(gl.TEXTURE_2D, readFBO.texture), gl.uniform1f(this.uniforms.blur.offset, 0), gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    resize() {
      let width = Math.max(1, this.canvas.width), height = Math.max(1, this.canvas.height);
      (this.warpFBO.width !== width || this.warpFBO.height !== height) && (this.warpFBO && this.deleteFramebuffer(this.warpFBO), this.warpFBO = this.createFramebuffer(width, height, !0));
    }
    start() {
      this.disposed || this.isPlaying || (this.isPlaying = !0, this.lastFrameTime = performance.now(), this.video && (this.video.removeEventListener("pause", this.resumeVideoCallbacks), this.requestVideoFrame(), this.videoFramePending && (this.videoFramePending = !1, this.processVideoFrame(this.lastFrameTime, this.video.currentTime))), this.animationId = requestAnimationFrame(this.renderLoop));
    }
    stop() {
      this.isPlaying = !1, this.animationId !== null && (cancelAnimationFrame(this.animationId), this.animationId = null);
    }
    renderFrame(time) {
      let now = performance.now();
      if (time !== void 0)
        this.render(time, now);
      else {
        let dt = (now - this.lastFrameTime) / 1e3;
        this.lastFrameTime = now, this._animationSpeed += (this._targetAnimationSpeed - this._animationSpeed) * 0.05, this.accumulatedTime += dt * this._animationSpeed, this.render(this.accumulatedTime, now);
      }
    }
    dispose() {
      if (this.disposed)
        return;
      this.disposed = !0, this.stop(), this.unloadVideo();
      let gl = this.gl;
      this.retainedVideoFrame && this.deleteFramebuffer(this.retainedVideoFrame);
      for (let target of this.sampleTargets)
        this.deleteFramebuffer(target);
      this.samplingPrograms && (gl.deleteProgram(this.samplingPrograms.downsample), gl.deleteProgram(this.samplingPrograms.smoothing)), this.gl2?.deleteBuffer(this.samplePixelBuffer), gl.deleteProgram(this.blurProgram), gl.deleteProgram(this.blendProgram), gl.deleteProgram(this.tintProgram), gl.deleteProgram(this.warpProgram), gl.deleteProgram(this.outputProgram), gl.deleteBuffer(this.positionBuffer), gl.deleteBuffer(this.texCoordBuffer), gl.deleteTexture(this.sourceTexture), this.deleteFramebuffer(this.blurFBO1), this.deleteFramebuffer(this.blurFBO2), this.deleteFramebuffer(this.currentAlbumFBO), this.deleteFramebuffer(this.nextAlbumFBO), this.deleteFramebuffer(this.warpFBO);
    }
    renderLoop = (timestamp) => {
      if (!this.isPlaying)
        return;
      let dt = (timestamp - this.lastFrameTime) / 1e3;
      this.lastFrameTime = timestamp, this._animationSpeed += (this._targetAnimationSpeed - this._animationSpeed) * 0.05, this.accumulatedTime += dt * this._animationSpeed, this.render(this.accumulatedTime, timestamp), this.animationId = requestAnimationFrame(this.renderLoop);
    };
    /**
     * Main render loop - very efficient!
     * Just: blend album FBOs → domain warp → output
     */
    render(time, timestamp = performance.now()) {
      if (this.disposed || !this.hasImage)
        return;
      this.advanceVideoSmoothing(timestamp);
      let gl = this.gl, width = Math.max(1, this.canvas.width), height = Math.max(1, this.canvas.height);
      (this.warpFBO.width !== width || this.warpFBO.height !== height) && (this.deleteFramebuffer(this.warpFBO), this.warpFBO = this.createFramebuffer(width, height, !0));
      let blendFactor = 1;
      if (this.isTransitioning) {
        let elapsed = Math.max(0, timestamp - this.transitionStartTime);
        blendFactor = this._transitionDuration > 0 ? Math.min(1, elapsed / this._transitionDuration) : 1, blendFactor >= 1 && (this.isTransitioning = !1);
      }
      let currentTexture;
      if (this.isTransitioning && blendFactor < 1) {
        gl.useProgram(this.blendProgram), this.setupAttributes(), gl.bindFramebuffer(gl.FRAMEBUFFER, this.blurFBO1.framebuffer), gl.viewport(0, 0, 128, 128), gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, this.currentAlbumFBO.texture), gl.uniform1i(this.uniforms.blend.texture1, 0), gl.activeTexture(gl.TEXTURE1), gl.bindTexture(gl.TEXTURE_2D, this.nextAlbumFBO.texture), gl.uniform1i(this.uniforms.blend.texture2, 1);
        let easedBlend = 0.5 - 0.5 * Math.cos(blendFactor * Math.PI);
        gl.uniform1f(this.uniforms.blend.blend, easedBlend), gl.drawArrays(gl.TRIANGLES, 0, 6), currentTexture = this.blurFBO1.texture;
      } else
        currentTexture = this.nextAlbumFBO.texture;
      gl.useProgram(this.warpProgram), this.setupAttributes(), gl.bindFramebuffer(gl.FRAMEBUFFER, this.warpFBO.framebuffer), gl.viewport(0, 0, width, height), gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, currentTexture), gl.uniform1i(this.uniforms.warp.texture, 0), gl.uniform1f(this.uniforms.warp.time, time), gl.uniform1f(this.uniforms.warp.intensity, this._warpIntensity), gl.drawArrays(gl.TRIANGLES, 0, 6), gl.useProgram(this.outputProgram), this.setupAttributes(), gl.bindFramebuffer(gl.FRAMEBUFFER, null), gl.viewport(0, 0, width, height), gl.bindTexture(gl.TEXTURE_2D, this.warpFBO.texture), gl.uniform1i(this.uniforms.output.texture, 0), gl.uniform1f(this.uniforms.output.saturation, this._saturation), gl.uniform1f(this.uniforms.output.dithering, this._dithering), gl.uniform1f(this.uniforms.output.time, time), gl.uniform1f(this.uniforms.output.scale, this._scale), gl.uniform2f(this.uniforms.output.resolution, width, height), gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    setupAttributes() {
      let gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer), gl.enableVertexAttribArray(this.attribs.position), gl.vertexAttribPointer(this.attribs.position, 2, gl.FLOAT, !1, 0, 0), gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer), gl.enableVertexAttribArray(this.attribs.texCoord), gl.vertexAttribPointer(this.attribs.texCoord, 2, gl.FLOAT, !1, 0, 0);
    }
    createShader(type, source) {
      let gl = this.gl, shader = gl.createShader(type);
      if (!shader)
        throw new Error("Failed to create shader");
      if (gl.shaderSource(shader, this.gl2 && type === gl.FRAGMENT_SHADER ? `precision highp sampler2D;
${source}` : source), gl.compileShader(shader), !gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        let error = gl.getShaderInfoLog(shader);
        throw gl.deleteShader(shader), new Error(`Shader compile error: ${error}`);
      }
      return shader;
    }
    createProgram(vertexSource, fragmentSource) {
      let gl = this.gl, vertexShader = this.createShader(gl.VERTEX_SHADER, vertexSource), fragmentShader = this.createShader(gl.FRAGMENT_SHADER, fragmentSource), program = gl.createProgram();
      if (!program)
        throw new Error("Failed to create program");
      if (gl.attachShader(program, vertexShader), gl.attachShader(program, fragmentShader), gl.linkProgram(program), !gl.getProgramParameter(program, gl.LINK_STATUS)) {
        let error = gl.getProgramInfoLog(program);
        throw gl.deleteProgram(program), new Error(`Program link error: ${error}`);
      }
      return gl.deleteShader(vertexShader), gl.deleteShader(fragmentShader), program;
    }
    createBuffer(data) {
      let gl = this.gl, buffer = gl.createBuffer();
      if (!buffer)
        throw new Error("Failed to create buffer");
      return gl.bindBuffer(gl.ARRAY_BUFFER, buffer), gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW), buffer;
    }
    createTexture() {
      let gl = this.gl, texture = gl.createTexture();
      if (!texture)
        throw new Error("Failed to create texture");
      return gl.bindTexture(gl.TEXTURE_2D, texture), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR), texture;
    }
    createFramebuffer(width, height, useHighPrecision = !1) {
      if (this.gl2)
        return this.createSizedFramebuffer(width, height, useHighPrecision && this.halfFloatRenderTargets ? this.gl2.RGBA16F : this.gl2.RGBA8);
      let gl = this.gl, texture = this.createTexture(), type = useHighPrecision && this.halfFloatExt && this.halfFloatLinearExt ? this.halfFloatExt.HALF_FLOAT_OES : gl.UNSIGNED_BYTE;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, type, null);
      let framebuffer = gl.createFramebuffer();
      if (!framebuffer)
        throw new Error("Failed to create framebuffer");
      return gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer), gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0), { framebuffer, texture, width, height };
    }
    /**
     * WebGL2 render target with an explicit internal format. Float formats fall
     * back to RGBA8 when the driver reports them incomplete.
     */
    createSizedFramebuffer(width, height, internalFormat) {
      let gl = this.gl2, texture = this.createTexture(), pixelType = internalFormat === gl.RGBA32F ? gl.FLOAT : internalFormat === gl.RGBA16F ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      internalFormat === gl.RGBA32F && !this.floatLinearFiltering && (gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)), gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, gl.RGBA, pixelType, null);
      let framebuffer = gl.createFramebuffer();
      if (!framebuffer)
        throw new Error("Failed to create framebuffer");
      return gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer), gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0), internalFormat !== gl.RGBA8 && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && (internalFormat === gl.RGBA32F ? this.float32RenderTargets = !1 : this.halfFloatRenderTargets = !1, gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR), gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)), { framebuffer, texture, width, height };
    }
    applyFloatDrawingBuffer() {
      let gl = this.gl2;
      !gl?.drawingBufferStorage || !this.halfFloatRenderTargets || (gl.drawingBufferStorage(gl.RGBA16F, Math.max(1, this.canvas.width), Math.max(1, this.canvas.height)), this._highPrecisionOutput = gl.drawingBufferFormat === gl.RGBA16F);
    }
    deleteFramebuffer(fbo) {
      this.gl.deleteFramebuffer(fbo.framebuffer), this.gl.deleteTexture(fbo.texture);
    }
  }, dist_default = Kawarp;

  // src/background.js
  var COVER_CACHE_MAX = 24, MAX_BACKING_PIXELS = 55e4, MIN_BACKING_W = 320, MIN_BACKING_H = 180, TRANSITION_MS = 750;
  function resolveBgMode(settingsMode, kawarpFailed) {
    return kawarpFailed && settingsMode === "dynamic" ? "static" : settingsMode;
  }
  function readPlayerStateFallback(spicetify) {
    try {
      return spicetify?.Platform?.PlayerAPI?._state ?? spicetify?.Player?.data ?? null;
    } catch {
      return null;
    }
  }
  function readPlaybackSnapshot(spicetify = globalThis.Spicetify) {
    let playing = !1, positionMs = 0, resolved = !1;
    try {
      playing = spicetify?.Player?.isPlaying?.() === !0, resolved = !0;
    } catch {
    }
    try {
      let progress = spicetify?.Player?.getProgress?.();
      Number.isFinite(progress) && (positionMs = progress);
    } catch {
    }
    if (!resolved || positionMs === 0) {
      let state = readPlayerStateFallback(spicetify);
      if (state && typeof state.isPaused == "boolean" && (resolved || (playing = !state.isPaused), positionMs === 0 && Number.isFinite(state.positionAsOfTimestamp))) {
        let elapsed = !state.isPaused && Number.isFinite(state.timestamp) ? Math.max(0, Date.now() - state.timestamp) : 0;
        positionMs = state.positionAsOfTimestamp + elapsed;
      }
    }
    return { playing, positionMs };
  }
  function createBackgroundEngine({ getSettings, onFallbackColor, onStatusChange }) {
    let coverCache = /* @__PURE__ */ new Map(), motionClock = new MotionClock(), reducedMotionQuery = typeof window < "u" && typeof window.matchMedia == "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: !1 }, activeSettings = getSettings(), hasLoadedRealCover = !1, rootEl = null, canvasEl = null, staticLayerEl = null, colorLayerEl = null, vignetteEl = null, kawarp = null, kawarpFailed = !1, rafId = null, lastFrameMs = 0, lastMotionMs = 0, running = !1, renderErrorCount = 0, MAX_RENDER_ERRORS = 3, currentCoverUrl = null, currentDataUrl = null, currentImageData = null, appliedKawarpUrl = null, currentAccentHex = "#1db954", currentTrackMotion = null, activeStaticSlide = null, pendingDecodeUrl = null, resizeTimer = null, decodeCanvas = null, decodeCtx = null, suspend = new SuspendController(() => {
      syncLoop(), emitStatus();
    });
    function getDecodeContext() {
      return decodeCanvas || (decodeCanvas = document.createElement("canvas"), decodeCanvas.width = 128, decodeCanvas.height = 128, decodeCtx = decodeCanvas.getContext("2d", { willReadFrequently: !0 })), decodeCtx;
    }
    function ensureDom() {
      if (rootEl && rootEl.isConnected) return rootEl;
      let doc = document, existing = doc.getElementById("sd-bg-root");
      return existing ? (rootEl = existing, canvasEl = existing.querySelector("#sd-kawarp-canvas"), staticLayerEl = existing.querySelector("#sd-static-layer"), colorLayerEl = existing.querySelector("#sd-color-layer"), vignetteEl = existing.querySelector("#sd-vignette-layer"), rootEl) : (rootEl = doc.createElement("div"), rootEl.id = "sd-bg-root", rootEl.setAttribute("aria-hidden", "true"), canvasEl = doc.createElement("canvas"), canvasEl.id = "sd-kawarp-canvas", staticLayerEl = doc.createElement("div"), staticLayerEl.id = "sd-static-layer", colorLayerEl = doc.createElement("div"), colorLayerEl.id = "sd-color-layer", vignetteEl = doc.createElement("div"), vignetteEl.id = "sd-vignette-layer", rootEl.append(canvasEl, staticLayerEl, colorLayerEl, vignetteEl), doc.body?.firstChild ? doc.body.insertBefore(rootEl, doc.body.firstChild) : doc.body ? doc.body.appendChild(rootEl) : doc.documentElement.appendChild(rootEl), fitCanvas(), window.addEventListener("resize", onResize, { passive: !0 }), rootEl);
    }
    function onResize() {
      resizeTimer && clearTimeout(resizeTimer), resizeTimer = setTimeout(() => {
        resizeTimer = null, fitCanvas();
      }, 150);
    }
    function fitCanvas() {
      if (!canvasEl) return;
      let w = window.innerWidth || 1280, h = window.innerHeight || 720, dpr = Math.min(2, window.devicePixelRatio || 1), pw = w * dpr / 2, ph = h * dpr / 2, cap = Math.sqrt(MAX_BACKING_PIXELS / Math.max(1, pw * ph));
      cap < 1 && (pw *= cap, ph *= cap);
      let cw = Math.max(MIN_BACKING_W, Math.round(pw)), ch = Math.max(MIN_BACKING_H, Math.round(ph));
      if (!(canvasEl.width === cw && canvasEl.height === ch) && (canvasEl.width = cw, canvasEl.height = ch, kawarp))
        try {
          kawarp.resize();
        } catch {
        }
    }
    function getEffectiveMode() {
      return resolveBgMode(activeSettings.bgMode, kawarpFailed);
    }
    function syncBgModeDataset() {
      let root = document.documentElement;
      if (!root) return;
      let mode = getEffectiveMode();
      root.dataset.sdBgMode !== mode && (root.dataset.sdBgMode = mode);
    }
    function computeTintIntensity(hex) {
      let luma = isValidHex(hex) ? getLuminance(hex) : 0.45;
      return isRedDominantHex(hex) ? 0.18 : luma <= 0.75 ? 0 : Math.min(0.22, (luma - 0.75) / 0.25 * 0.22);
    }
    function ensureKawarp() {
      if (kawarp) return kawarp;
      if (kawarpFailed) return null;
      ensureDom();
      let s = activeSettings;
      try {
        return kawarp = new dist_default(canvasEl, {
          warpIntensity: 1,
          blurPasses: s.blurPasses,
          animationSpeed: 0.1,
          transitionDuration: 0,
          saturation: 1.5,
          dithering: 8e-3,
          tintColor: [0, 0, 0],
          tintIntensity: computeTintIntensity(currentAccentHex),
          scale: 1
        }), currentImageData ? (kawarp.loadFromImageData(currentImageData), appliedKawarpUrl = currentCoverUrl, hasLoadedRealCover = !0, kawarp.transitionDuration = TRANSITION_MS) : currentDataUrl && (kawarp.loadBase64(currentDataUrl).catch(() => {
        }), appliedKawarpUrl = currentCoverUrl, hasLoadedRealCover = !0, kawarp.transitionDuration = TRANSITION_MS), kawarp;
      } catch (err) {
        return kawarpFailed = !0, suspend.set("error", !0), console.warn("[SpicyTheme] WebGL Kawarp init failed, falling back to static blur:", err), syncBgModeDataset(), emitStatus(), null;
      }
    }
    function renderFrameNow(nowMs) {
      if (!kawarp) return;
      let s = activeSettings, dt = lastMotionMs > 0 ? (nowMs - lastMotionMs) / 1e3 : 0.016;
      lastMotionMs = nowMs;
      let { playing, positionMs } = readPlaybackSnapshot();
      if (s.musicReactive)
        motionClock.step({
          dt,
          position: positionMs / 1e3,
          playing,
          reducedMotion: reducedMotionQuery.matches,
          calm: !1,
          track: currentTrackMotion,
          intensity: s.motionIntensity
        }), Math.abs(kawarp.scale - motionClock.scale) > 5e-4 && (kawarp.scale = motionClock.scale), kawarp.renderFrame(motionClock.time);
      else {
        let targetSpeed = playing && !reducedMotionQuery.matches ? 0.85 * s.motionIntensity : 0.1;
        kawarp.animationSpeed !== targetSpeed && (kawarp.animationSpeed = targetSpeed), kawarp.scale !== 1 && (kawarp.scale = 1), kawarp.renderFrame();
      }
    }
    function loop(nowMs) {
      if (!running) return;
      rafId = requestAnimationFrame(loop);
      let frameBudget = 1e3 / Math.max(15, activeSettings.fpsCap || 30);
      if (!(lastFrameMs > 0 && nowMs - lastFrameMs < frameBudget - 1)) {
        lastFrameMs = nowMs;
        try {
          renderFrameNow(nowMs), renderErrorCount = 0;
        } catch (err) {
          renderErrorCount++, renderErrorCount === 1 && console.warn("[SpicyTheme] Kawarp render error:", err), renderErrorCount >= MAX_RENDER_ERRORS && (console.warn("[SpicyTheme] Kawarp render failed repeatedly, suspending:", err), stopLoop(), suspend.set("error", !0));
        }
      }
    }
    function startLoop() {
      if (running) return;
      let k = ensureKawarp();
      if (k) {
        running = !0, renderErrorCount = 0, lastFrameMs = 0, lastMotionMs = performance.now();
        try {
          k.renderFrame(activeSettings.musicReactive ? motionClock.time : void 0);
        } catch {
        }
        rafId = requestAnimationFrame(loop);
      }
    }
    function stopLoop() {
      running && (running = !1, rafId !== null && (cancelAnimationFrame(rafId), rafId = null));
    }
    function syncLoop() {
      let wantDynamic = activeSettings.bgMode === "dynamic" && !kawarpFailed;
      suspend.set("mode-off", !wantDynamic), suspend.isSuspended() ? stopLoop() : startLoop();
    }
    function crossfadeStaticSlide(dataUrl) {
      if (ensureDom(), !staticLayerEl || !dataUrl) return;
      let prev = activeStaticSlide, slide = document.createElement("div");
      for (slide.className = "sd-static-slide sd-pending", slide.style.setProperty("--sd-cover-image", `url("${dataUrl}")`), staticLayerEl.appendChild(slide), requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          slide.classList.remove("sd-pending"), slide.classList.add("sd-transition-in"), prev && prev !== slide && (prev.classList.remove("sd-transition-in"), prev.classList.add("sd-transition-away"), setTimeout(() => {
            prev.parentNode === staticLayerEl && prev.remove();
          }, 620));
        });
      }), activeStaticSlide = slide; staticLayerEl.children.length > 2; ) {
        let first = staticLayerEl.firstElementChild;
        if (first && first !== activeStaticSlide) first.remove();
        else break;
      }
    }
    function applyCoverEntry({ dataUrl, imageData }, sourceUrl = currentCoverUrl) {
      currentDataUrl = dataUrl, currentImageData = imageData || null;
      let s = activeSettings;
      if (kawarp) {
        if (!(sourceUrl && sourceUrl === appliedKawarpUrl)) {
          let instant = !hasLoadedRealCover || suspend.isSuspended() || !running;
          try {
            let targetTint = computeTintIntensity(currentAccentHex);
            kawarp.tintIntensity !== targetTint && (kawarp.tintIntensity = targetTint), kawarp.transitionDuration = instant ? 0 : TRANSITION_MS, imageData && typeof kawarp.loadFromImageData == "function" ? (kawarp.loadFromImageData(imageData), appliedKawarpUrl = sourceUrl, hasLoadedRealCover = !0, renderFrameNow(performance.now()), kawarp.transitionDuration = TRANSITION_MS) : dataUrl && (appliedKawarpUrl = sourceUrl, kawarp.loadBase64(dataUrl).then(() => {
              hasLoadedRealCover = !0, renderFrameNow(performance.now()), kawarp.transitionDuration = TRANSITION_MS;
            }).catch(() => {
              kawarp.transitionDuration = TRANSITION_MS;
            }));
          } catch {
            try {
              kawarp.transitionDuration = TRANSITION_MS;
            } catch {
            }
          }
        }
      } else s.bgMode === "dynamic" && !suspend.isSuspended() && ensureKawarp();
      getEffectiveMode() === "static" ? crossfadeStaticSlide(dataUrl) : activeStaticSlide && activeStaticSlide.style.setProperty("--sd-cover-image", `url("${dataUrl}")`);
    }
    function setCoverUrl(httpUrl, { needsFallbackColor = !1 } = {}) {
      if (ensureDom(), !httpUrl || !/^https?:/i.test(httpUrl)) return;
      currentCoverUrl = httpUrl, pendingDecodeUrl = httpUrl;
      let cached = coverCache.get(httpUrl);
      if (cached) {
        applyCoverEntry(cached, httpUrl), needsFallbackColor && cached.fallbackHex && onFallbackColor && onFallbackColor(cached.fallbackHex, httpUrl);
        return;
      }
      let img = new Image();
      img.crossOrigin = "anonymous", img.onload = () => {
        try {
          let cx = getDecodeContext();
          if (!cx || !decodeCanvas) return;
          let size = 128, iw = img.naturalWidth || size, ih = img.naturalHeight || size, scale = Math.max(size / iw, size / ih), dw = iw * scale, dh = ih * scale;
          cx.clearRect(0, 0, size, size), cx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
          let dataUrl = decodeCanvas.toDataURL("image/jpeg", 0.84), imageData = null, fallbackHex = null;
          try {
            imageData = cx.getImageData(0, 0, size, size), fallbackHex = extractDominantColorFromCanvas(imageData);
          } catch {
          }
          let entry = { dataUrl, imageData, fallbackHex };
          if (coverCache.size >= COVER_CACHE_MAX) {
            let oldest = coverCache.keys().next().value;
            oldest !== void 0 && coverCache.delete(oldest);
          }
          if (coverCache.set(httpUrl, entry), pendingDecodeUrl !== httpUrl) return;
          applyCoverEntry(entry, httpUrl), needsFallbackColor && fallbackHex && onFallbackColor && onFallbackColor(fallbackHex, httpUrl);
        } catch {
        }
      }, img.onerror = () => {
      }, img.src = httpUrl;
    }
    function setAccent(hex) {
      if (isValidHex(hex) && (currentAccentHex = hex, kawarp))
        try {
          kawarp.tintColor = [0, 0, 0], kawarp.tintIntensity = computeTintIntensity(hex);
        } catch {
        }
    }
    function setTrackMotion(trackMotion) {
      let next = trackMotion || null;
      currentTrackMotion !== next && (currentTrackMotion = next, emitStatus());
    }
    function applySettings(settings) {
      if (activeSettings = settings || getSettings(), ensureDom(), kawarp)
        try {
          kawarp.blurPasses !== activeSettings.blurPasses && (kawarp.blurPasses = activeSettings.blurPasses), kawarp.saturation !== 1.5 && (kawarp.saturation = 1.5), kawarp.tintIntensity = computeTintIntensity(currentAccentHex);
        } catch {
        }
      getEffectiveMode() === "static" && currentDataUrl && !activeStaticSlide ? crossfadeStaticSlide(currentDataUrl) : getEffectiveMode() === "static" && currentDataUrl && activeStaticSlide && activeStaticSlide.style.setProperty("--sd-cover-image", `url("${currentDataUrl}")`), syncBgModeDataset(), syncLoop(), emitStatus();
    }
    function getStatus() {
      let s = activeSettings;
      return {
        bgMode: getEffectiveMode(),
        running,
        suspended: suspend.isSuspended(),
        suspendReasons: suspend.getReasons(),
        fpsCap: s.fpsCap,
        trackAnalyzed: currentTrackMotion !== null,
        musicReactive: s.musicReactive,
        kawarpFailed,
        hasCover: !!currentDataUrl,
        coverUrl: currentCoverUrl
      };
    }
    function emitStatus() {
      if (typeof onStatusChange == "function")
        try {
          onStatusChange(getStatus());
        } catch {
        }
    }
    function setSuspended(reason, isSuspended) {
      suspend.set(reason, isSuspended);
    }
    function getCoverFallbackColor(httpUrl) {
      return coverCache.get(httpUrl)?.fallbackHex ?? null;
    }
    function dispose() {
      if (stopLoop(), window.removeEventListener("resize", onResize), resizeTimer && clearTimeout(resizeTimer), kawarp) {
        try {
          kawarp.dispose();
        } catch {
        }
        kawarp = null;
      }
      rootEl && rootEl.parentNode && rootEl.remove();
    }
    return {
      init: () => {
        ensureDom(), syncBgModeDataset(), syncLoop(), emitStatus();
      },
      setCoverUrl,
      setAccent,
      setTrackMotion,
      setSuspended,
      applySettings,
      getStatus,
      getCoverFallbackColor,
      dispose
    };
  }

  // src/playerEnhancements.js
  var BYLINE_SELECTOR = '[data-testid="now-playing-widget-v2-byline"]', LEGACY_YEAR_LINE_HOSTS = [
    '[data-testid="now-playing-widget"]',
    ".main-trackInfo-container:not(#upcomingSongDiv)"
  ], IMAGE_LABEL_PRIORITY = ["xlarge", "large", "standard", "default", "small"], DOM_COVER_SELECTORS = [
    '[data-testid="now-playing-widget"] img',
    '[data-testid="CoverSlotCollapsed__container"] img',
    ".main-nowPlayingWidget-coverArt img"
  ], albumInfoCache = /* @__PURE__ */ new Map(), MAX_ALBUM_CACHE = 80, YEAR_RETRY_DELAYS_MS = [1500, 5e3, 15e3];
  function getPlaybackState(overrideState = null) {
    if (overrideState && typeof overrideState == "object")
      return overrideState;
    try {
      let sp = globalThis.Spicetify;
      return sp?.Player?.data ?? sp?.Platform?.PlayerAPI?._state ?? sp?.Player?.origin?._state ?? null;
    } catch {
      return null;
    }
  }
  function getPlaybackItem(overrideState = null) {
    let state = getPlaybackState(overrideState);
    return state?.item ?? state?.track ?? null;
  }
  function toHttpCover(url) {
    if (!url || typeof url != "string") return "";
    let out = url.trim();
    return /^spotify:image:/i.test(out) && (out = out.replace(/^spotify:image:/i, "https://i.scdn.co/image/")), out.includes("/Your-DJ-Cover-Art-300.png") && (out = out.replace("/Your-DJ-Cover-Art-300.png", "/Your-DJ-Cover-Art-1280.png")), out;
  }
  function pickBestImageEntry(imageList) {
    if (!Array.isArray(imageList) || imageList.length === 0) return "";
    let valid = imageList.filter((entry) => entry && typeof (entry.url || entry.uri) == "string" && (entry.url || entry.uri).trim().length > 0);
    if (valid.length === 0) return "";
    for (let label of IMAGE_LABEL_PRIORITY) {
      let match = valid.find((entry) => String(entry.label || "").toLowerCase() === label);
      if (match) return match.url || match.uri;
    }
    let largest = null, largestWidth = -1;
    for (let entry of valid) {
      let w = Number(entry.width) || 0;
      w > largestWidth && (largestWidth = w, largest = entry);
    }
    return largest ? largest.url || largest.uri : valid[0].url || valid[0].uri;
  }
  function extractCoverUrlFromItem(item) {
    if (!item || typeof item != "object") return "";
    let lists = [item.images, item.album?.images, item.show?.images];
    for (let list of lists) {
      let picked = pickBestImageEntry(list);
      if (picked) return toHttpCover(picked);
    }
    let meta = item.metadata ?? {}, metaCandidates = [meta.image_xlarge_url, meta.image_large_url, meta.image_url];
    for (let candidate of metaCandidates)
      if (typeof candidate == "string" && candidate.trim().length > 0)
        return toHttpCover(candidate);
    return "";
  }
  function readDomNowPlayingCover(doc = globalThis.document) {
    if (!doc || typeof doc.querySelector != "function") return "";
    try {
      for (let sel of DOM_COVER_SELECTORS) {
        let img = doc.querySelector(sel), src = img?.currentSrc || img?.src || "";
        if (typeof src == "string" && /^https?:/i.test(src.trim()))
          return toHttpCover(src);
      }
    } catch {
    }
    return "";
  }
  function getCoverInfo(overrideState = null) {
    let item = getPlaybackItem(overrideState), meta = item?.metadata ?? {}, albumUri = item?.album?.uri ?? meta.album_uri ?? "", albumTitle = item?.album?.name ?? meta.album_title ?? "";
    return {
      uri: item?.uri || albumUri || "",
      albumUri,
      albumTitle,
      coverUrl: extractCoverUrlFromItem(item),
      isLocal: !!item?.isLocal || String(item?.uri || "").startsWith("spotify:local"),
      isAd: item?.provider === "ad" || String(item?.uri || "").startsWith("spotify:ad"),
      isEpisode: item?.type === "episode",
      meta
    };
  }
  function escapeHtml(str) {
    return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function findTrackTextColumn(host) {
    if (!host?.children) return host;
    for (let child of host.children) {
      if (child.id === "sd-track-year-line") continue;
      let tid = child.getAttribute?.("data-testid") || "";
      if (!/cover/i.test(tid) && (child.textContent || "").trim().length > 0)
        return child;
    }
    return host;
  }
  function resolveYearLineTarget() {
    let byline = document.querySelector(BYLINE_SELECTOR);
    if (byline) {
      let overlay2 = typeof byline.closest == "function" ? byline.closest(".main-trackInfo-overlay") : null;
      if (overlay2?.parentElement)
        return { container: overlay2.parentElement, after: overlay2 };
      if (byline.parentElement)
        return { container: byline.parentElement, after: byline };
    }
    let overlay = document.querySelector(".main-trackInfo-overlay");
    if (overlay?.parentElement)
      return { container: overlay.parentElement, after: overlay };
    for (let sel of LEGACY_YEAR_LINE_HOSTS) {
      let host = document.querySelector(sel);
      if (host) return { container: findTrackTextColumn(host), after: null };
    }
    return null;
  }
  function extractYear(value) {
    let year = String(value || "").slice(0, 4);
    return /^\d{4}$/.test(year) ? year : "";
  }
  function getAccessToken2() {
    try {
      let authState = globalThis.Spicetify?.Platform?.AuthorizationAPI?.getState?.(), token = authState?.token?.accessToken || authState?.accessToken;
      if (typeof token == "string" && token.length > 0) return token;
    } catch {
    }
    try {
      let token = globalThis.Spicetify?.Platform?.Session?.accessToken;
      if (typeof token == "string" && token.length > 0) return token;
    } catch {
    }
    return null;
  }
  async function resolveAlbumDate(albumUri) {
    let id = albumUri.split(":")[2];
    try {
      let sp = globalThis.Spicetify;
      if (sp?.GraphQL?.Request && sp?.GraphQL?.Definitions?.getAlbum) {
        let res = await sp.GraphQL.Request(sp.GraphQL.Definitions.getAlbum, {
          uri: albumUri,
          locale: "",
          offset: 0,
          limit: 1
        }), year = extractYear(res?.data?.albumUnion?.date?.isoString);
        if (year) return year;
      }
    } catch {
    }
    try {
      if (id && globalThis.Spicetify?.CosmosAsync?.get) {
        let res = await globalThis.Spicetify.CosmosAsync.get(`https://api.spotify.com/v1/albums/${id}`), year = extractYear(res?.release_date);
        if (year) return year;
      }
    } catch {
    }
    try {
      let token = getAccessToken2();
      if (id && token) {
        let res = await fetch(`https://api.spotify.com/v1/albums/${encodeURIComponent(id)}`, {
          headers: { Accept: "application/json", Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          let json = await res.json(), year = extractYear(json?.release_date);
          if (year) return year;
        }
      }
    } catch {
    }
    return "";
  }
  async function fetchAlbumDate(albumUri) {
    if (!albumUri || !albumUri.includes("spotify:album:")) return "";
    let cached = albumInfoCache.get(albumUri);
    if (cached) return cached;
    let task = resolveAlbumDate(albumUri);
    if (albumInfoCache.size >= MAX_ALBUM_CACHE) {
      let oldest = albumInfoCache.keys().next().value;
      oldest !== void 0 && albumInfoCache.delete(oldest);
    }
    albumInfoCache.set(albumUri, task);
    let year = await task;
    return !year && albumInfoCache.get(albumUri) === task && albumInfoCache.delete(albumUri), year;
  }
  function createPlayerEnhancements({ getSettings }) {
    let activeTrackUri = "", pulseTimer = null, currentLineHtml = "", currentLineUri = "", retryTimer = null, yearFetchTimer = null, yearFetchToken = 0;
    function cancelMountRetry() {
      retryTimer && (clearTimeout(retryTimer), retryTimer = null);
    }
    function cancelYearFetch() {
      yearFetchTimer && (clearTimeout(yearFetchTimer), yearFetchTimer = null), yearFetchToken++;
    }
    function removeYearLine() {
      cancelMountRetry(), cancelYearFetch();
      let el = document.getElementById("sd-track-year-line");
      el && el.remove(), currentLineHtml = "", currentLineUri = "";
    }
    function mountYearLine(html, trackUri) {
      if (!getSettings().showYearLine || trackUri !== activeTrackUri) return !1;
      let target = resolveYearLineTarget();
      if (!target?.container) return !1;
      let node = document.getElementById("sd-track-year-line");
      return node || (node = document.createElement("div"), node.id = "sd-track-year-line"), (node.parentElement !== target.container || target.after && node.previousElementSibling !== target.after) && (target.after ? target.after.insertAdjacentElement("afterend", node) : target.container.appendChild(node)), node.innerHTML !== html && (node.innerHTML = html), node.style.display = html ? "" : "none", currentLineHtml = html, currentLineUri = trackUri, !0;
    }
    function renderYearLine(text, trackUri, retriesLeft = 12) {
      if (!getSettings().showYearLine) {
        removeYearLine();
        return;
      }
      trackUri === activeTrackUri && (cancelMountRetry(), !mountYearLine(text, trackUri) && (currentLineHtml = text, currentLineUri = trackUri, retriesLeft > 0 && (retryTimer = setTimeout(() => {
        retryTimer = null, renderYearLine(text, trackUri, retriesLeft - 1);
      }, 300))));
    }
    function ensureYearLineMounted() {
      if (!getSettings().showYearLine || !currentLineHtml || currentLineUri !== activeTrackUri) return;
      let node = document.getElementById("sd-track-year-line");
      if (node?.isConnected) {
        let target = resolveYearLineTarget();
        if (target?.container && node.parentElement === target.container && (!target.after || node.previousElementSibling === target.after))
          return;
      }
      mountYearLine(currentLineHtml, activeTrackUri);
    }
    function triggerTrackSwapPulse() {
      let root = document.documentElement;
      root && (root.dataset.sdTrackSwap = "1", pulseTimer && clearTimeout(pulseTimer), pulseTimer = setTimeout(() => {
        root.removeAttribute("data-sd-track-swap"), pulseTimer = null;
      }, 650));
    }
    function updateForTrack(coverInfo, { pulse = !0 } = {}) {
      if (activeTrackUri = coverInfo.uri, pulse && triggerTrackSwapPulse(), !getSettings().showYearLine) {
        removeYearLine();
        return;
      }
      if (cancelYearFetch(), coverInfo.isAd) {
        renderYearLine("<span>Advertisement</span>", coverInfo.uri);
        return;
      }
      if (coverInfo.isEpisode) {
        let publisher = escapeHtml(coverInfo.meta["show.publisher"] || "Podcast");
        renderYearLine(`<span>${publisher}</span>`, coverInfo.uri);
        return;
      }
      let title = escapeHtml(coverInfo.albumTitle);
      if (!title) {
        removeYearLine();
        return;
      }
      if (renderYearLine(`<span>${title}</span>`, coverInfo.uri), coverInfo.albumUri && !coverInfo.isLocal) {
        let reqUri = coverInfo.uri, reqAlbumUri = coverInfo.albumUri, token = yearFetchToken, tryFetch = (attempt) => {
          fetchAlbumDate(reqAlbumUri).then((year) => {
            if (!(token !== yearFetchToken || reqUri !== activeTrackUri || !getSettings().showYearLine)) {
              if (year) {
                renderYearLine(
                  `<span>${title}</span><span class="sd-year-dot"> \u2022 </span><span>${year}</span>`,
                  reqUri
                );
                return;
              }
              attempt < YEAR_RETRY_DELAYS_MS.length && (yearFetchTimer = setTimeout(() => {
                yearFetchTimer = null, tryFetch(attempt + 1);
              }, YEAR_RETRY_DELAYS_MS[attempt]));
            }
          });
        };
        tryFetch(0);
      }
    }
    function syncVisibility() {
      getSettings().showYearLine ? activeTrackUri && updateForTrack(getCoverInfo(), { pulse: !1 }) : removeYearLine();
    }
    return {
      updateForTrack,
      ensureYearLineMounted,
      syncVisibility,
      dispose: () => {
        pulseTimer && clearTimeout(pulseTimer), removeYearLine();
      }
    };
  }

  // src/settingsUI.js
  var MODE_LABELS = {
    dynamic: "Dynamic",
    static: "Static Blur",
    color: "Color Wash",
    off: "Off"
  }, ICON_SLIDERS = '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" style="pointer-events:none"><path d="M10.5 2a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5h-2.585a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h7.585A1.5 1.5 0 0 1 10.5 2zm-5 4.5a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5H6.915a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h2.585A1.5 1.5 0 0 1 5.5 6.5zm5 4.5a1.5 1.5 0 0 1 1.415 1H14.5a.75.75 0 0 1 0 1.5h-2.585a1.5 1.5 0 0 1-2.83 0H1.5a.75.75 0 0 1 0-1.5h7.585A1.5 1.5 0 0 1 10.5 11z"/></svg>', ICON_ZEN = '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" style="pointer-events:none"><path d="M2 3.25A1.25 1.25 0 0 1 3.25 2h2.5a.75.75 0 0 1 0 1.5H3.5v2.25a.75.75 0 0 1-1.5 0v-2.5zm8.25-.5a.75.75 0 0 1 0-1.5h2.5A1.25 1.25 0 0 1 14 2.5v2.5a.75.75 0 0 1-1.5 0V2.75h-2.25zM2.75 10.25a.75.75 0 0 1 .75.75v1.5H5.75a.75.75 0 0 1 0 1.5h-2.5A1.25 1.25 0 0 1 2 12.75v-1.75a.75.75 0 0 1 .75-.75zm10.5 0a.75.75 0 0 1 .75.75v1.75A1.25 1.25 0 0 1 12.75 14h-2.5a.75.75 0 0 1 0-1.5h2.25V11a.75.75 0 0 1 .75-.75z"/></svg>', ICON_CLOSE = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" style="pointer-events:none"><path d="m3.5 3.5 9 9M12.5 3.5l-9 9"/></svg>', ICON_TAB_BG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none"><rect x="2" y="2.5" width="12" height="11" rx="2.5"/><path d="m2.5 11 3.2-3.2a1 1 0 0 1 1.4 0L10 10.7l1.8-1.8a1 1 0 0 1 1.4 0l.5.5"/><circle cx="10.75" cy="5.75" r="1"/></svg>', ICON_TAB_MOTION = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" style="pointer-events:none"><path d="M1.5 8c1.5-3.5 3-3.5 4.5 0s3 3.5 4.5 0 2.5-3 4-1.2"/></svg>', ICON_TAB_UI = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none"><rect x="2" y="2.5" width="12" height="11" rx="2.5"/><path d="M2 6h12M6 6v7.5"/></svg>', VERSION_LABEL = "v1.2.0";
  function formatStatusText(status) {
    if (!status) return "Initializing\u2026";
    if (status.suspended && status.suspendReasons?.includes("error")) return "Fallback \u2022 Static";
    if (status.bgMode === "off") return "Background Off";
    if (status.bgMode === "color") return "Color Wash Active";
    if (status.bgMode === "static") return "Static Blur Active";
    if (status.suspended)
      return status.suspendReasons?.includes("spicy-lyrics") ? "Paused \u2022 Spicy Lyrics" : status.suspendReasons?.includes("hidden") ? "Paused \u2022 Hidden" : "Paused";
    let motion = status.musicReactive ? status.trackAnalyzed ? "Music-Reactive" : "Ambient Drift" : "Smooth Warp";
    return `WebGL \u2022 ${status.fpsCap} FPS \u2022 ${motion}`;
  }
  function findTopbarHost() {
    try {
      let avatar = document.querySelector('[data-testid="user-widget-link"]');
      if (avatar) {
        let p = avatar.parentElement, depth = 0;
        for (; p && depth < 6; ) {
          if (p.querySelectorAll("button").length >= 2) return p;
          p = p.parentElement, depth++;
        }
      }
    } catch {
    }
    for (let sel of [
      '[data-testid="topbar-content-wrapper"]',
      '[data-testid="topbar-content"]',
      '[data-testid="topbar"]'
    ]) {
      let el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }
  function createSettingsUI({ store, getStatus }) {
    let backdropEl = null, statusEl = null, paneTitleEl = null, isOpen = !1, activeTab = "background", controls = /* @__PURE__ */ new Map(), tabButtons = /* @__PURE__ */ new Map(), tabPanes = /* @__PURE__ */ new Map(), mountRetries = 0, mountTimer = null;
    function buildRangeRow({ key, label, min, max, step, format }) {
      let row = document.createElement("div");
      row.className = "sd-field sd-field-range";
      let head = document.createElement("div");
      head.className = "sd-field-head";
      let title = document.createElement("label");
      title.className = "sd-field-label", title.textContent = label, title.htmlFor = `sd-input-${key}`;
      let valueEl = document.createElement("span");
      valueEl.className = "sd-field-value", head.append(title, valueEl);
      let input = document.createElement("input");
      return input.type = "range", input.id = `sd-input-${key}`, input.className = "sd-range", input.min = String(min), input.max = String(max), input.step = String(step), input.addEventListener("input", () => {
        let val = Number(input.value);
        valueEl.textContent = format(val), store.update({ [key]: val });
      }), row.append(head, input), controls.set(key, {
        sync: (s) => {
          input.value = String(s[key]), valueEl.textContent = format(s[key]);
        }
      }), row;
    }
    function buildToggleRow({ key, label, description }) {
      let row = document.createElement("label");
      row.className = "sd-field sd-field-toggle";
      let textWrap = document.createElement("div");
      textWrap.className = "sd-field-text";
      let title = document.createElement("span");
      if (title.className = "sd-field-label", title.textContent = label, textWrap.appendChild(title), description) {
        let desc = document.createElement("span");
        desc.className = "sd-field-desc", desc.textContent = description, textWrap.appendChild(desc);
      }
      let input = document.createElement("input");
      input.type = "checkbox", input.className = "sd-switch-input", input.addEventListener("change", () => {
        store.update({ [key]: input.checked });
      });
      let slider = document.createElement("span");
      return slider.className = "sd-switch", row.append(textWrap, input, slider), controls.set(key, {
        sync: (s) => {
          input.checked = !!s[key];
        }
      }), row;
    }
    function buildSegmentedRow({ key, label, options, labelMap }) {
      let row = document.createElement("div");
      row.className = "sd-field sd-field-segmented";
      let title = document.createElement("span");
      title.className = "sd-field-label", title.textContent = label;
      let group = document.createElement("div");
      group.className = "sd-segmented";
      let buttons = /* @__PURE__ */ new Map();
      for (let opt of options) {
        let btn = document.createElement("button");
        btn.type = "button", btn.className = "sd-seg-btn", btn.textContent = labelMap ? labelMap[opt] : String(opt), btn.addEventListener("click", () => {
          store.update({ [key]: opt });
        }), group.appendChild(btn), buttons.set(opt, btn);
      }
      return row.append(title, group), controls.set(key, {
        sync: (s) => {
          for (let [opt, btn] of buttons)
            btn.classList.toggle("is-active", s[key] === opt);
        }
      }), row;
    }
    function selectTab(id, titleText) {
      activeTab = id;
      for (let [key, btn] of tabButtons)
        btn.toggleAttribute("data-active", key === id), btn.classList.toggle("is-active", key === id);
      for (let [key, pane] of tabPanes) {
        let match = key === id;
        pane.hidden = !match, pane.classList.toggle("is-active", match);
      }
      paneTitleEl && titleText && (paneTitleEl.textContent = titleText);
    }
    function createModal() {
      if (backdropEl) return backdropEl;
      backdropEl = document.createElement("div"), backdropEl.id = "sd-settings-backdrop", backdropEl.className = "sd-hidden", backdropEl.hidden = !0, backdropEl.setAttribute("aria-hidden", "true"), backdropEl.style.setProperty("display", "none", "important");
      let modal = document.createElement("div");
      modal.id = "sd-settings-modal", modal.className = "sd-sp", modal.setAttribute("role", "dialog"), modal.setAttribute("aria-modal", "true"), modal.setAttribute("aria-label", "SpicyTheme Settings");
      let sidebar = document.createElement("aside");
      sidebar.className = "sd-sp-sidebar";
      let brand = document.createElement("div");
      brand.className = "sd-sp-brand";
      let brandRow = document.createElement("div");
      brandRow.className = "sd-sp-brand-row";
      let h2 = document.createElement("h2");
      h2.className = "sd-sp-title", h2.textContent = "SpicyTheme";
      let ver = document.createElement("span");
      ver.className = "sd-sp-version", ver.textContent = VERSION_LABEL, brandRow.append(h2, ver), statusEl = document.createElement("span"), statusEl.className = "sd-status-pill", statusEl.textContent = formatStatusText(getStatus()), brand.append(brandRow, statusEl);
      let nav = document.createElement("nav");
      nav.className = "sd-sp-tabs", nav.setAttribute("aria-label", "Settings sections");
      let tabsMeta = [
        { id: "background", label: "Background", icon: ICON_TAB_BG },
        { id: "motion", label: "Motion", icon: ICON_TAB_MOTION },
        { id: "interface", label: "Interface", icon: ICON_TAB_UI }
      ];
      for (let tab of tabsMeta) {
        let btn = document.createElement("button");
        btn.type = "button", btn.className = "sd-sp-tab", btn.innerHTML = `<span class="sd-sp-tab-icon">${tab.icon}</span><span>${tab.label}</span>`, btn.addEventListener("click", (e) => {
          e.preventDefault(), selectTab(tab.id, tab.label);
        }), nav.appendChild(btn), tabButtons.set(tab.id, btn);
      }
      let sidebarFooter = document.createElement("div");
      sidebarFooter.className = "sd-sp-sidebar-footer";
      let resetBtn = document.createElement("button");
      resetBtn.type = "button", resetBtn.className = "sd-reset-btn", resetBtn.textContent = "Reset to Defaults", resetBtn.addEventListener("click", () => {
        store.update(DEFAULT_SETTINGS);
      });
      let hint = document.createElement("span");
      hint.className = "sd-footer-hint", hint.textContent = "Ctrl+Shift+D \u2022 Alt+Z", sidebarFooter.append(resetBtn, hint), sidebar.append(brand, nav, sidebarFooter);
      let mainPane = document.createElement("div");
      mainPane.className = "sd-sp-main";
      let paneHeader = document.createElement("header");
      paneHeader.className = "sd-sp-pane-header", paneTitleEl = document.createElement("h3"), paneTitleEl.className = "sd-sp-pane-title", paneTitleEl.textContent = "Background";
      let closeBtn = document.createElement("button");
      closeBtn.type = "button", closeBtn.id = "sd-modal-close-btn", closeBtn.className = "sd-close-btn", closeBtn.setAttribute("aria-label", "Close settings"), closeBtn.innerHTML = ICON_CLOSE, closeBtn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
      }), closeBtn.addEventListener("click", (e) => {
        e.preventDefault(), e.stopPropagation(), close();
      }), paneHeader.append(paneTitleEl, closeBtn);
      let body = document.createElement("div");
      body.className = "sd-modal-body";
      let bgPane = document.createElement("section");
      bgPane.className = "sd-sp-pane", bgPane.append(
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
          format: (v) => `${v.toFixed(2)}\xD7`
        }),
        buildRangeRow({
          key: "brightness",
          label: "Brightness",
          min: 0.25,
          max: 1,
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
      let motionPane = document.createElement("section");
      motionPane.className = "sd-sp-pane", motionPane.append(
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
          format: (v) => `${v.toFixed(2)}\xD7`
        })
      );
      let interfacePane = document.createElement("section");
      interfacePane.className = "sd-sp-pane", interfacePane.append(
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
      ), tabPanes.set("background", bgPane), tabPanes.set("motion", motionPane), tabPanes.set("interface", interfacePane), body.append(bgPane, motionPane, interfacePane), mainPane.append(paneHeader, body), modal.append(sidebar, mainPane), backdropEl.appendChild(modal);
      let pressedBackdrop = !1;
      return backdropEl.addEventListener("pointerdown", (e) => {
        pressedBackdrop = e.target === backdropEl;
      }), backdropEl.addEventListener("click", (e) => {
        pressedBackdrop && e.target === backdropEl && (e.preventDefault(), close()), pressedBackdrop = !1;
      }), document.body.appendChild(backdropEl), selectTab(activeTab, tabsMeta.find((t) => t.id === activeTab)?.label || "Background"), syncControls(store.get()), backdropEl;
    }
    function syncControls(settings) {
      for (let ctrl of controls.values())
        ctrl.sync(settings);
      let zenBtn = document.getElementById("sd-topbar-zen-btn");
      zenBtn && zenBtn.classList.toggle("is-active", !!settings.zenMode);
    }
    function updateStatus(status) {
      statusEl && (statusEl.textContent = formatStatusText(status));
    }
    function open() {
      createModal(), syncControls(store.get()), updateStatus(getStatus()), isOpen = !0, backdropEl.hidden = !1, backdropEl.setAttribute("aria-hidden", "false"), backdropEl.style.removeProperty("display"), backdropEl.classList.remove("sd-hidden");
    }
    function close() {
      backdropEl && (isOpen = !1, backdropEl.classList.add("sd-hidden"), backdropEl.hidden = !0, backdropEl.setAttribute("aria-hidden", "true"), backdropEl.style.setProperty("display", "none", "important"));
    }
    function toggle() {
      isOpen ? close() : open();
    }
    function ensureTopbarButtons() {
      let host = findTopbarHost();
      if (!host) return !1;
      let pill = document.getElementById("sd-topbar-pill");
      if (pill ? pill.parentElement !== host && host.insertBefore(pill, host.firstChild) : (pill = document.createElement("div"), pill.id = "sd-topbar-pill", pill.className = "sd-topbar-pill", host.insertBefore(pill, host.firstChild)), !pill.querySelector("#sd-topbar-zen-btn")) {
        let zenBtn = document.createElement("button");
        zenBtn.id = "sd-topbar-zen-btn", zenBtn.type = "button", zenBtn.className = "sd-topbar-btn", zenBtn.setAttribute("aria-label", "Toggle Zen Mode"), zenBtn.title = "Zen / Compact Mode (Alt+Z)", zenBtn.innerHTML = ICON_ZEN, zenBtn.classList.toggle("is-active", !!store.get().zenMode), zenBtn.addEventListener("click", (e) => {
          e.stopPropagation(), store.update({ zenMode: !store.get().zenMode });
        }), pill.appendChild(zenBtn);
      }
      if (!pill.querySelector("#sd-topbar-settings-btn")) {
        let btn = document.createElement("button");
        btn.id = "sd-topbar-settings-btn", btn.type = "button", btn.className = "sd-topbar-btn", btn.setAttribute("aria-label", "SpicyTheme Settings"), btn.title = "SpicyTheme Settings (Ctrl+Shift+D)", btn.innerHTML = ICON_SLIDERS, btn.addEventListener("click", (e) => {
          e.stopPropagation(), toggle();
        }), pill.appendChild(btn);
      }
      return !0;
    }
    function scheduleTopbarMount() {
      if (mountTimer && clearTimeout(mountTimer), ensureTopbarButtons()) {
        mountRetries = 0;
        return;
      }
      mountRetries++ < 30 && (mountTimer = setTimeout(scheduleTopbarMount, 350));
    }
    function ensureMounted() {
      let pill = document.getElementById("sd-topbar-pill");
      return pill?.isConnected && pill.querySelector("#sd-topbar-settings-btn") && pill.querySelector("#sd-topbar-zen-btn") ? !0 : (mountRetries = 0, scheduleTopbarMount(), !1);
    }
    function registerSpicetifyMenu() {
      try {
        let Menu = globalThis.Spicetify?.Menu;
        typeof Menu?.Item == "function" && new Menu.Item("SpicyTheme Settings", !1, open).register();
      } catch {
      }
    }
    function onKeyDown(e) {
      let tag = e.target?.tagName?.toLowerCase(), isTyping = tag === "input" || tag === "textarea" || e.target?.isContentEditable;
      if (e.key === "Escape" && isOpen) {
        e.preventDefault(), close();
        return;
      }
      if (e.ctrlKey && e.shiftKey && (e.key === "D" || e.key === "d")) {
        e.preventDefault(), toggle();
        return;
      }
      !isTyping && e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "Z" || e.key === "z") && (e.preventDefault(), store.update({ zenMode: !store.get().zenMode }));
    }
    function init() {
      registerSpicetifyMenu(), scheduleTopbarMount(), window.addEventListener("keydown", onKeyDown);
      try {
        globalThis.Spicetify?.Platform?.History?.listen?.(() => {
          mountRetries = 0, scheduleTopbarMount();
        });
      } catch {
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
        mountTimer && clearTimeout(mountTimer), window.removeEventListener("keydown", onKeyDown), document.getElementById("sd-topbar-pill")?.remove(), document.getElementById("sd-topbar-settings-btn")?.remove(), document.getElementById("sd-topbar-zen-btn")?.remove(), backdropEl?.remove();
      }
    };
  }

  // src/index.js
  var VERSION = "1.2.0", COLOR_CACHE_MAX = 200, PROBE_DELAYS_MS = [60, 180, 450, 900], STALE_COVER_GUARD_MS = 650, DOM_FALLBACK_AFTER_MS = 180, WATCHER_INTERVAL_MS = 1500, MOTION_RETRY_MS = 15e3, YEAR_LINE_GUARD_MS = 40, YEAR_LINE_BAR_SELECTOR = '[data-testid="now-playing-bar"]';
  function waitForSpotify(cb) {
    if (globalThis.Spicetify?.Player && globalThis.Spicetify?.Platform && globalThis.document?.body) {
      cb();
      return;
    }
    setTimeout(() => waitForSpotify(cb), 120);
  }
  function boot() {
    let store = createSettingsStore(), writer = createThemeVarWriter(document.documentElement), colorCache = /* @__PURE__ */ new Map(), appliedHex = null, activeTrackUri = "", activeAlbumUri = "", appliedCoverUrl = "", appliedYearLineKey = "", accentResolvedForUri = "", motionAttemptUri = "", motionFailedUri = "", motionRetryAt = 0, previousTrackCoverUrl = "", previousTrackAlbumUri = "", trackChangedAt = 0, probeTimers = [], spicyLyricsVisible = !1, settingsUI = null, yearLineObserver = null, yearLineObserverTarget = null, yearLineGuardTimer = null;
    applySettingsToDom(store.get(), document.documentElement), document.documentElement.style.setProperty("--warning_message", " ");
    let background = createBackgroundEngine({
      getSettings: () => store.get(),
      onFallbackColor: (hex, coverUrl) => {
        isValidHex(hex) && coverUrl === appliedCoverUrl && accentResolvedForUri !== activeTrackUri && (accentResolvedForUri = activeTrackUri, applyAccentColor(hex, activeTrackUri));
      },
      onStatusChange: (status) => {
        settingsUI?.updateStatus(status);
      }
    }), enhancements = createPlayerEnhancements({
      getSettings: () => store.get()
    });
    settingsUI = createSettingsUI({
      store,
      getStatus: () => background.getStatus()
    });
    function clearProbeTimers() {
      for (let id of probeTimers) clearTimeout(id);
      probeTimers = [];
    }
    function scheduleHydrationProbes() {
      clearProbeTimers();
      for (let delay of PROBE_DELAYS_MS) {
        let id = setTimeout(() => {
          probeTimers = probeTimers.filter((t) => t !== id), syncPlaybackState(null);
        }, delay);
        probeTimers.push(id);
      }
    }
    function cacheColor(uri, hex) {
      if (!(!uri || !isValidHex(hex))) {
        if (colorCache.size >= COLOR_CACHE_MAX) {
          let oldest = colorCache.keys().next().value;
          oldest !== void 0 && colorCache.delete(oldest);
        }
        colorCache.set(uri, hex);
      }
    }
    function applyAccentColor(rawHex, trackUri) {
      let safeHex = isValidHex(rawHex) ? rawHex : DEFAULT_ACCENT;
      trackUri && cacheColor(trackUri, safeHex);
      let tuned = adjustAccentForDarkBg(safeHex);
      appliedHex !== tuned.hex && (appliedHex = tuned.hex, background.setAccent(tuned.hex), writer.setMany({
        "--spice-button": tuned.hex,
        "--spice-rgb-button": tuned.rgb.join(","),
        "--spice-button-active": tuned.activeHex,
        "--spice-rgb-button-active": tuned.activeRgb.join(","),
        "--spice-text": "#ffffff",
        "--spice-rgb-text": "255,255,255",
        "--spice-subtext": "#b8bac2",
        "--spice-rgb-subtext": "184,186,194",
        "--spice-selected-row": tuned.activeHex,
        "--spice-rgb-selected-row": tuned.activeRgb.join(","),
        "--sd-accent": tuned.hex,
        "--sd-accent-rgb": tuned.rgb.join(","),
        "--sd-accent-active": tuned.activeHex,
        "--sd-glow-rgb": tuned.glowRgb.join(","),
        "--sd-deep-rgb": tuned.deepRgb.join(","),
        "--sd-wash-rgb": tuned.washRgb.join(","),
        "--colormatrix": buildColorMatrixSvg(tuned.hex)
      }));
    }
    async function resolveTrackAccent(info) {
      let { uri, albumUri, coverUrl, isLocal, isAd } = info;
      if (isLocal || isAd) return !1;
      if (uri && colorCache.has(uri))
        return applyAccentColor(colorCache.get(uri), uri), !0;
      let sp = globalThis.Spicetify;
      if (typeof sp?.colorExtractor == "function")
        try {
          if (uri) {
            let pal = await sp.colorExtractor(uri), hex = pickFromPalette(pal);
            if (hex)
              return uri === activeTrackUri && applyAccentColor(hex, uri), !0;
          }
          if (albumUri && albumUri !== uri) {
            let albumPal = await sp.colorExtractor(albumUri), hex = pickFromPalette(albumPal);
            if (hex)
              return uri === activeTrackUri && applyAccentColor(hex, uri), !0;
          }
        } catch {
        }
      try {
        if (uri && sp?.GraphQL?.Request && sp?.GraphQL?.Definitions?.fetchExtractedColorForTrackEntity) {
          let hex = (await sp.GraphQL.Request(
            sp.GraphQL.Definitions.fetchExtractedColorForTrackEntity,
            { uri }
          ))?.data?.trackUnion?.albumOfTrack?.coverArt?.extractedColors?.colorDark?.hex;
          if (isValidHex(hex))
            return uri === activeTrackUri && applyAccentColor(hex.trim(), uri), !0;
        }
      } catch {
      }
      let fallback = background.getCoverFallbackColor(coverUrl);
      return fallback && uri === activeTrackUri ? (applyAccentColor(fallback, uri), !0) : !1;
    }
    async function loadMotionForTrack(uri) {
      if (!store.get().musicReactive || !uri || !uri.startsWith("spotify:track:"))
        return background.setTrackMotion(null), !1;
      let data = await getAudioAnalysis(uri);
      return uri !== activeTrackUri ? !!data : store.get().musicReactive ? (background.setTrackMotion(data ? new TrackMotion(data) : null), !!data) : (background.setTrackMotion(null), !1);
    }
    function requestMotionForTrack(uri) {
      !uri || !uri.startsWith("spotify:track:") || (motionAttemptUri = uri, motionFailedUri = "", motionRetryAt = Date.now() + MOTION_RETRY_MS, loadMotionForTrack(uri).then((ok) => {
        uri === activeTrackUri && (ok ? motionRetryAt = 0 : (motionFailedUri = uri, motionRetryAt = Date.now() + MOTION_RETRY_MS));
      }).catch(() => {
        uri === activeTrackUri && (motionFailedUri = uri, motionRetryAt = Date.now() + MOTION_RETRY_MS);
      }));
    }
    function ensureYearLineGuard() {
      if (enhancements.ensureYearLineMounted(), typeof MutationObserver != "function") return;
      let bar = document.querySelector(YEAR_LINE_BAR_SELECTOR);
      !bar || bar === yearLineObserverTarget || (yearLineObserver && yearLineObserver.disconnect(), yearLineObserverTarget = bar, yearLineObserver = new MutationObserver(() => {
        yearLineGuardTimer || (yearLineGuardTimer = setTimeout(() => {
          yearLineGuardTimer = null, enhancements.ensureYearLineMounted();
        }, YEAR_LINE_GUARD_MS));
      }), yearLineObserver.observe(bar, { childList: !0, subtree: !0 }));
    }
    function syncPlaybackState(overrideState = null) {
      let info = getCoverInfo(overrideState);
      if (!info.uri && !info.coverUrl) return;
      let now = Date.now(), trackChanged = !!(info.uri && info.uri !== activeTrackUri);
      trackChanged ? (previousTrackCoverUrl = appliedCoverUrl, previousTrackAlbumUri = activeAlbumUri, trackChangedAt = now, activeTrackUri = info.uri, activeAlbumUri = info.albumUri, accentResolvedForUri = "", motionAttemptUri = "", motionFailedUri = "", motionRetryAt = 0, background.setTrackMotion(null), scheduleHydrationProbes()) : info.albumUri && (activeAlbumUri = info.albumUri);
      let elapsedSinceChange = trackChangedAt > 0 ? now - trackChangedAt : 1 / 0;
      previousTrackCoverUrl && elapsedSinceChange > STALE_COVER_GUARD_MS && (previousTrackCoverUrl = "", previousTrackAlbumUri = "");
      let coverUrl = info.coverUrl, isDifferentAlbum = !info.albumUri || !previousTrackAlbumUri || info.albumUri !== previousTrackAlbumUri, isStalePrevCover = !!(previousTrackCoverUrl && coverUrl === previousTrackCoverUrl && isDifferentAlbum);
      if (isStalePrevCover && elapsedSinceChange >= DOM_FALLBACK_AFTER_MS) {
        let domCover = readDomNowPlayingCover();
        domCover && domCover !== previousTrackCoverUrl && (coverUrl = domCover, isStalePrevCover = !1);
      }
      if (coverUrl && !isStalePrevCover && coverUrl !== appliedCoverUrl) {
        appliedCoverUrl = coverUrl, previousTrackCoverUrl = "", previousTrackAlbumUri = "";
        let hasCachedColor = !!(info.uri && colorCache.has(info.uri));
        background.setCoverUrl(coverUrl, { needsFallbackColor: !hasCachedColor });
      } else previousTrackCoverUrl && coverUrl && coverUrl !== previousTrackCoverUrl && (previousTrackCoverUrl = "", previousTrackAlbumUri = "");
      let yearLineKey = `${info.uri}::${info.albumUri}::${info.albumTitle}::${info.isAd}::${info.isEpisode}`;
      if (yearLineKey !== appliedYearLineKey && (appliedYearLineKey = yearLineKey, enhancements.updateForTrack(info, { pulse: trackChanged })), ensureYearLineGuard(), info.uri && accentResolvedForUri !== info.uri) {
        let reqUri = info.uri;
        resolveTrackAccent({ ...info, coverUrl: isStalePrevCover ? "" : coverUrl }).then((ok) => {
          ok && reqUri === activeTrackUri && (accentResolvedForUri = reqUri);
        }).catch(() => {
        });
      }
      store.get().musicReactive && !!info.uri && info.uri.startsWith("spotify:track:") ? (motionAttemptUri !== info.uri || motionFailedUri === info.uri && now >= motionRetryAt) && requestMotionForTrack(info.uri) : background.setTrackMotion(null);
    }
    function syncSpicyLyricsSuspend() {
      let shouldPause = store.get().autoPauseSpicyLyrics && spicyLyricsVisible;
      background.setSuspended("spicy-lyrics", shouldPause);
    }
    store.subscribe((next) => {
      applySettingsToDom(next, document.documentElement), background.applySettings(next), enhancements.syncVisibility(), settingsUI.syncControls(next), syncSpicyLyricsSuspend(), next.musicReactive && activeTrackUri ? requestMotionForTrack(activeTrackUri) : next.musicReactive || background.setTrackMotion(null);
    }), background.init(), applyAccentColor(DEFAULT_ACCENT, ""), settingsUI.init(), document.addEventListener("visibilitychange", () => {
      background.setSuspended("hidden", !!document.hidden), document.hidden || syncPlaybackState(null);
    }), background.setSuspended("hidden", !!document.hidden), setupSpicyLyricsObserver((active) => {
      spicyLyricsVisible = active, syncSpicyLyricsSuspend();
    }), setupHiddenCanvasPauser(), globalThis.Spicetify.Player.addEventListener("songchange", (e) => syncPlaybackState(e?.data)), globalThis.Spicetify.Player.addEventListener("onplaypause", () => {
      settingsUI.updateStatus(background.getStatus()), syncPlaybackState(null);
    });
    try {
      (globalThis.Spicetify?.Platform?.PlayerAPI ?? globalThis.Spicetify?.Player?.origin)?._events?.addListener?.("update", (e) => syncPlaybackState(e?.data));
    } catch {
    }
    setInterval(() => {
      document.hidden || (settingsUI?.ensureMounted?.(), syncPlaybackState(null), ensureYearLineGuard());
    }, WATCHER_INTERVAL_MS), syncPlaybackState(null), ensureYearLineGuard(), globalThis.SpicyTheme = {
      version: VERSION,
      openSettings: () => settingsUI.open(),
      closeSettings: () => settingsUI.close(),
      getSettings: () => store.get(),
      setSettings: (patch) => store.update(patch),
      resetSettings: () => store.reset(),
      getStatus: () => ({
        ...background.getStatus(),
        activeTrackUri,
        appliedCoverUrl
      }),
      resync: () => syncPlaybackState(null)
    }, globalThis.SpicyDynamic = globalThis.SpicyTheme;
    try {
      typeof globalThis.Spicetify.showNotification == "function" && globalThis.Spicetify.showNotification(`SpicyTheme v${VERSION} active`);
    } catch {
    }
  }
  waitForSpotify(boot);
})();
