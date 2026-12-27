(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WynntilsBarOverlay = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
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
  // A source expression is embedded inside other function calls, so it cannot break out of the
  // enclosing template braces or add expression lines of its own.
  const UNSAFE_SOURCE = /[{}]/;
  const DEFAULT_OPTIONS = Object.freeze({
    sourceId: 'capped_health',
    customSource: 'capped_health',
    width: 10,
    fillColor: '#55FF55',
    emptyColor: '#3A3A3A',
    glyph: '█',
    showValue: true,
  });

  function sourceExpression(options) {
    if (options.sourceId === 'custom') {
      const expression = String(options.customSource == null ? '' : options.customSource).trim();
      if (!expression) throw new TypeError('A custom bar source requires an expression.');
      if (UNSAFE_SOURCE.test(expression) || /[\r\n]/.test(expression)) {
        throw new TypeError('Invalid custom bar source expression.');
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

  function normalize(options) {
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
    // Resolve lazily so an empty custom expression fails the same way for every caller.
    merged.expression = sourceExpression(merged);
    return Object.freeze(merged);
  }

  function cell(countExpression, color, glyph) {
    return `{with_color(styled_text(repeat("${glyph}";${countExpression}));from_hex("${color}"))}`;
  }

  // The filled length is floored at evaluation time, so the bar stays correct in game instead of
  // being frozen at the preview sample. clamp() keeps malformed CappedValues inside the track.
  function buildContent(options) {
    const settings = normalize(options);
    const percentage = `clamp(percentage(${settings.expression});0;100)`;
    const filled = `integer(divide(multiply(${percentage};${settings.width});100))`;
    const empty = `subtract(${settings.width};${filled})`;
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
