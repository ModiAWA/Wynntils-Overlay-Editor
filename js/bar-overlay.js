(function (root, factory) {
  const api = factory(root.WynntilsEditorCore);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WynntilsBarOverlay = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (Core) {
  'use strict';

  // Every source must return a CappedValue in the official function snapshot and must also be
  // simulated, otherwise the bar cannot preview and the generator would emit broken Content.
  const SOURCES = Object.freeze([
    Object.freeze({ id: 'capped_health' }),
    Object.freeze({ id: 'capped_mana' }),
    Object.freeze({ id: 'sprint' }),
    Object.freeze({ id: 'custom' }),
  ]);
  const SOURCE_IDS = new Set(SOURCES.map((source) => source.id));
  const GLYPHS = Object.freeze(['█', '▰', '▬', '■']);
  const MIN_WIDTH = 1;
  const MAX_WIDTH = 40;
  const HEX_COLOR = /^#[0-9a-f]{6}$/i;
  // A glyph is interpolated into a quoted string literal, so quoting characters are refused.
  const UNSAFE_GLYPH = /["'\\{};]/;
  const DEFAULT_OPTIONS = Object.freeze({
    sourceId: 'capped_health',
    customSource: 'capped_health',
    width: 10,
    fillColor: '#55FF55',
    emptyColor: '#3A3A3A',
    glyph: '█',
    showValue: true,
  });

  function sourceExpression(options, lang) {
    if (options.sourceId === 'custom') {
      const expression = String(options.customSource == null ? '' : options.customSource).trim();
      if (/[{}\r\n]/.test(expression)) throw new TypeError(Core.tr(lang, 'barSourceInvalid'));
      const analysis = Core.analyzeExpression(expression, lang);
      if (!analysis.valid || analysis.returnType !== 'CappedValue') {
        const message = !expression
          ? Core.tr(lang, 'barSourceHint')
          : analysis.message || Core.tr(lang, 'barSourceType', { type: analysis.returnType });
        throw new TypeError(message);
      }
      return expression;
    }
    return options.sourceId;
  }

  function normalizeWidth(value) {
    const width = Math.trunc(Number(value));
    if (!Number.isFinite(width)) return DEFAULT_OPTIONS.width;
    return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));
  }

  function normalizeColor(value, fallback) {
    const color = String(value == null ? '' : value)
      .trim()
      .toUpperCase();
    if (!color) return fallback;
    if (!HEX_COLOR.test(color)) throw new TypeError(`Invalid bar color: ${value}`);
    return color;
  }

  function normalizeGlyph(value) {
    const glyph = String(value == null ? '' : value);
    if (!glyph) return DEFAULT_OPTIONS.glyph;
    if (Array.from(glyph).length !== 1 || UNSAFE_GLYPH.test(glyph)) {
      throw new TypeError(`Invalid bar glyph: ${value}`);
    }
    return glyph;
  }

  function normalize(options, lang = 'en') {
    const input = options && typeof options === 'object' ? options : {};
    const requested = input.sourceId == null ? DEFAULT_OPTIONS.sourceId : input.sourceId;
    if (!SOURCE_IDS.has(requested)) throw new TypeError(`Unknown bar source: ${requested}`);
    const sourceId = requested;
    const merged = {
      sourceId,
      customSource: input.customSource == null ? DEFAULT_OPTIONS.customSource : input.customSource,
      width: normalizeWidth(input.width == null ? DEFAULT_OPTIONS.width : input.width),
      fillColor: normalizeColor(input.fillColor, DEFAULT_OPTIONS.fillColor),
      emptyColor: normalizeColor(input.emptyColor, DEFAULT_OPTIONS.emptyColor),
      glyph: normalizeGlyph(input.glyph),
      showValue: input.showValue == null ? DEFAULT_OPTIONS.showValue : Boolean(input.showValue),
    };
    merged.expression = sourceExpression(merged, lang);
    return Object.freeze(merged);
  }

  function cell(countExpression, color, glyph) {
    return `{with_color(styled_text(repeat("${glyph}";${countExpression}));from_hex("${color}"))}`;
  }

  function buildContent(options, lang) {
    const settings = normalize(options, lang);
    // Multiply before division so exact cell boundaries (e.g. 1/3 over 3 cells) stay exact.
    const { expression, width } = settings;
    const ratio = `safe_divide(multiply(current(${expression});${width});cap(${expression});0)`;
    const filled = `integer(clamp(${ratio};0;${width}))`;
    const empty = `integer(subtract(${width};${filled}))`;
    const parts = [
      cell(filled, settings.fillColor, settings.glyph),
      cell(empty, settings.emptyColor, settings.glyph),
    ];
    if (settings.showValue) {
      parts.push(` {current(${settings.expression})}/{cap(${settings.expression})}`);
    }
    return parts.join('');
  }

  return Object.freeze({
    SOURCES,
    GLYPHS,
    MIN_WIDTH,
    MAX_WIDTH,
    DEFAULT_OPTIONS,
    normalize,
    buildContent,
  });
});
