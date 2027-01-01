/**
 * Compilador determinista W3C DTCG 2025.10 -> CSS Custom Properties + JS Module.
 * Valida 3 niveles estrictos (global -> semantic -> component), exige $description
 * en todo token semántico, impide referencias circulares y prohíbe cadenas con '%'.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SOURCE_PATH = path.join(ROOT, 'tokens.dtcg.json');
const OUT_CSS = path.join(ROOT, 'src', 'ui', 'tokens.generated.css');
const OUT_JS = path.join(ROOT, 'src', 'ui', 'tokens.generated.js');

const MODES = ['default', 'high-contrast', 'colorblind-safe'];

function isTokenNode(node) {
  return node && typeof node === 'object' && Object.prototype.hasOwnProperty.call(node, '$value');
}

function getByPath(root, dottedPath) {
  const parts = dottedPath.split('.');
  let cur = root;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, part)) {
      return undefined;
    }
    cur = cur[part];
  }
  return cur;
}

function resolveValue(root, rawValue, mode = 'default', seen = new Set()) {
  if (typeof rawValue === 'string' && rawValue.startsWith('{') && rawValue.endsWith('}')) {
    const refPath = rawValue.slice(1, -1);
    if (seen.has(refPath)) {
      throw new Error(`Circular token reference detected: ${Array.from(seen).join(' -> ')} -> ${refPath}`);
    }
    const target = getByPath(root, refPath);
    if (!isTokenNode(target)) {
      throw new Error(`Broken token reference: {${refPath}}`);
    }
    const nextSeen = new Set(seen);
    nextSeen.add(refPath);
    const modeVal = target.$extensions?.modes?.[mode] ?? target.$value;
    return resolveValue(root, modeVal, mode, nextSeen);
  }
  return rawValue;
}

function toCssVarName(prefixParts) {
  const kebab = prefixParts
    .map((p) => p.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase());
  return `--ui-${kebab.join('-')}`;
}

function collectTokens(node, prefix, out) {
  for (const [key, val] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    const nextPath = [...prefix, key];
    if (isTokenNode(val)) {
      out.push({ path: nextPath, node: val });
    } else if (val && typeof val === 'object') {
      collectTokens(val, nextPath, out);
    }
  }
}

function validateAndCompile() {
  const raw = JSON.parse(fs.readFileSync(SOURCE_PATH, 'utf8'));
  for (const tier of ['global', 'semantic', 'component']) {
    if (!raw[tier] || typeof raw[tier] !== 'object') {
      throw new Error(`Missing required DTCG tier: "${tier}"`);
    }
  }

  const globalTokens = [];
  const semanticTokens = [];
  const componentTokens = [];
  collectTokens(raw.global, ['global'], globalTokens);
  collectTokens(raw.semantic, ['semantic'], semanticTokens);
  collectTokens(raw.component, ['component'], componentTokens);

  // Validaciones estrictas W3C DTCG 2025.10
  for (const entry of [...globalTokens, ...semanticTokens, ...componentTokens]) {
    if (!entry.node.$type) {
      throw new Error(`Token missing $type: ${entry.path.join('.')}`);
    }
    if (typeof entry.node.$value === 'string' && /^\d+(?:\.\d+)?%$/.test(entry.node.$value.trim())) {
      throw new Error(`Token must use pure decimal ratio instead of percentage: ${entry.path.join('.')} = ${entry.node.$value}`);
    }
  }
  for (const entry of semanticTokens) {
    if (typeof entry.node.$description !== 'string' || entry.node.$description.trim().length < 8) {
      throw new Error(`Semantic token missing meaningful $description: ${entry.path.join('.')}`);
    }
  }

  const byMode = {};
  for (const mode of MODES) {
    const resolvedSemantic = {};
    const resolvedComponent = {};
    for (const entry of semanticTokens) {
      const val = entry.node.$extensions?.modes?.[mode] ?? entry.node.$value;
      resolvedSemantic[entry.path.slice(1).join('.')] = resolveValue(raw, val, mode);
    }
    for (const entry of componentTokens) {
      const val = entry.node.$extensions?.modes?.[mode] ?? entry.node.$value;
      resolvedComponent[entry.path.slice(1).join('.')] = resolveValue(raw, val, mode);
    }
    byMode[mode] = { semantic: resolvedSemantic, component: resolvedComponent };
  }

  const emitVars = (mode, onlyModed = false) => {
    const lines = [];
    for (const entry of semanticTokens) {
      if (onlyModed && !entry.node.$extensions?.modes?.[mode]) continue;
      const cssKey = toCssVarName(entry.path.slice(1));
      const val = entry.node.$extensions?.modes?.[mode] ?? entry.node.$value;
      lines.push(`  ${cssKey}: ${resolveValue(raw, val, mode)};`);
    }
    for (const entry of componentTokens) {
      if (onlyModed) {
        const resolvedDef = resolveValue(raw, entry.node.$value, 'default');
        const resolvedMode = resolveValue(raw, entry.node.$extensions?.modes?.[mode] ?? entry.node.$value, mode);
        if (resolvedDef === resolvedMode) continue;
      }
      const cssKey = toCssVarName(entry.path.slice(1));
      const val = entry.node.$extensions?.modes?.[mode] ?? entry.node.$value;
      lines.push(`  ${cssKey}: ${resolveValue(raw, val, mode)};`);
    }
    return lines.join('\n');
  };

  const wire = raw.global.color.neutral;
  const cssContent = `/* AUTO-GENERATED FROM tokens.dtcg.json — DO NOT EDIT MANUALLY. */
/* Run: npm run tokens:build */

:root {
  color-scheme: dark;
  --ui-text-scale: 1;
  --ui-safe-zone-scale: ${resolveValue(raw, raw.semantic.ratio.safeZoneDefault.$value, 'default')};
  --ui-qte-scrim-opacity: ${resolveValue(raw, raw.component.qte.scrim.opacity.medium.$value, 'default')};
  --ui-qte-glyph-scale: ${resolveValue(raw, raw.component.qte.glyph.scale.m.$value, 'default')};
  --ui-font-base: ${resolveValue(raw, raw.semantic.font.baseSize.$value, 'default')};
${emitVars('default', false)}
  --ui-color-bg-deep-panel: rgba(13, 19, 28, var(--ui-ratio-scrim-panel));
  --ui-color-surface-glass: rgba(25, 35, 48, var(--ui-ratio-scrim-panel));
  --ui-color-backdrop: rgba(5, 8, 13, var(--ui-ratio-scrim-backdrop));
  --ui-color-qte-scrim-fill: rgba(5, 8, 13, var(--ui-qte-scrim-opacity));
  --ui-color-selected-wash: rgba(212, 163, 73, 0.16);
  --ui-color-danger-wash: rgba(138, 28, 50, 0.34);
  --ui-color-success-wash: rgba(52, 211, 153, 0.14);
  --ui-color-info-wash: rgba(56, 189, 248, 0.14);
  --ui-color-warning-wash: rgba(230, 180, 80, 0.16);
  --ui-color-shadow-panel: 0 18px 44px rgba(5, 8, 13, 0.72);
  --ui-color-shadow-control: 0 3px 0 rgba(5, 8, 13, 0.9);
  --ui-font-size-xs: calc(var(--ui-font-base) * 0.875 * var(--ui-text-scale));
  --ui-font-size-sm: calc(var(--ui-font-base) * 0.94 * var(--ui-text-scale));
  --ui-font-size-md: calc(var(--ui-font-base) * 1 * var(--ui-text-scale));
  --ui-font-size-lg: calc(var(--ui-font-base) * 1.18 * var(--ui-text-scale));
  --ui-font-size-xl: calc(var(--ui-font-base) * 1.48 * var(--ui-text-scale));
  --ui-font-size-display: calc(var(--ui-font-base) * 2.25 * var(--ui-text-scale));
}

[data-ui-density="tv"] {
  --ui-font-base: ${resolveValue(raw, raw.semantic.font.tvBaseSize.$value, 'default')};
}

[data-ui-theme="high-contrast"] {
${emitVars('high-contrast', true)}
  --ui-color-bg-deep-panel: rgba(6, 9, 14, 0.98);
  --ui-color-surface-glass: rgba(14, 21, 31, 0.98);
  --ui-color-backdrop: rgba(5, 8, 13, 0.92);
  --ui-color-selected-wash: rgba(240, 197, 101, 0.24);
  --ui-color-danger-wash: rgba(122, 17, 40, 0.48);
  --ui-control-border-width: 2px;
}

[data-ui-theme="colorblind-safe"] {
${emitVars('colorblind-safe', true)}
  --ui-color-selected-wash: rgba(230, 159, 0, 0.20);
  --ui-color-danger-wash: rgba(138, 58, 20, 0.40);
  --ui-color-success-wash: rgba(86, 180, 233, 0.18);
  --ui-color-warning-wash: rgba(240, 228, 66, 0.18);
  --ui-color-info-wash: rgba(223, 149, 191, 0.18);
}

/* Modo estructural Grey-Box (validación de geometría y flujo antes de arte final) */
[data-ui-wireframe="true"] {
  --ui-color-bg-deep: ${wire.wireBg.$value};
  --ui-color-bg-recessed: ${wire.wireBg.$value};
  --ui-color-surface-menu-base: ${wire.wireSurface.$value};
  --ui-color-surface-menu-elevated: ${wire.wireSurface.$value};
  --ui-color-border-subtle: ${wire.wireBorder.$value};
  --ui-color-border-control: ${wire.wireBorder.$value};
  --ui-color-text-primary: ${wire.wireText.$value};
  --ui-color-text-secondary: ${wire.wireMuted.$value};
  --ui-color-text-disabled: ${wire.wireBorder.$value};
  --ui-color-action-primary: ${wire.wireAccent.$value};
  --ui-color-action-primary-hover: ${wire.wireText.$value};
  --ui-color-action-primary-pressed: ${wire.wireMuted.$value};
  --ui-color-action-on-primary: ${wire.wireBlack.$value};
  --ui-color-focus-outer: ${wire.wireText.$value};
  --ui-color-focus-inner: ${wire.wireBlack.$value};
  --ui-color-bg-deep-panel: ${wire.wireBg.$value};
  --ui-color-surface-glass: ${wire.wireSurface.$value};
  --ui-color-selected-wash: ${wire.wireSurface.$value};
  --ui-color-danger-wash: ${wire.wireSurface.$value};
  --ui-color-success-wash: ${wire.wireSurface.$value};
  --ui-color-warning-wash: ${wire.wireSurface.$value};
  --ui-color-info-wash: ${wire.wireSurface.$value};
  --ui-color-shadow-panel: none;
  --ui-color-shadow-control: none;
}

@media (prefers-contrast: more) {
  :root:not([data-ui-theme="colorblind-safe"]):not([data-ui-wireframe="true"]) {
${emitVars('high-contrast', true)}
    --ui-control-border-width: 2px;
  }
}

@media (forced-colors: active) {
  :root {
    --ui-color-bg-deep: Canvas;
    --ui-color-bg-recessed: Canvas;
    --ui-color-surface-menu-base: Canvas;
    --ui-color-surface-menu-elevated: ButtonFace;
    --ui-color-border-subtle: CanvasText;
    --ui-color-border-control: ButtonText;
    --ui-color-text-primary: CanvasText;
    --ui-color-text-secondary: CanvasText;
    --ui-color-text-disabled: GrayText;
    --ui-color-action-primary: Highlight;
    --ui-color-action-primary-hover: Highlight;
    --ui-color-action-primary-pressed: Highlight;
    --ui-color-action-on-primary: HighlightText;
    --ui-color-focus-outer: Highlight;
    --ui-color-focus-inner: Canvas;
    --ui-color-qte-anticipation: Highlight;
    --ui-color-qte-window: Highlight;
    --ui-color-qte-urgent: Highlight;
    --ui-color-bg-deep-panel: Canvas;
    --ui-color-surface-glass: Canvas;
  }
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --ui-duration-hover: 0ms;
    --ui-duration-panel-transition: 0ms;
    --ui-duration-instant: 0ms;
  }
}
`;

  const jsContent = `/* AUTO-GENERATED FROM tokens.dtcg.json — DO NOT EDIT MANUALLY. */
export const TOKEN_MODES = Object.freeze(${JSON.stringify(MODES)});

export const DESIGN_TOKENS = Object.freeze(${JSON.stringify(byMode, null, 2)});

export function getModeTokens(mode = 'default') {
  return DESIGN_TOKENS[mode] || DESIGN_TOKENS.default;
}
`;

  fs.writeFileSync(OUT_CSS, cssContent, 'utf8');
  fs.writeFileSync(OUT_JS, jsContent, 'utf8');
  console.log(`[tokens] OK — ${globalTokens.length} global, ${semanticTokens.length} semantic, ${componentTokens.length} component tokens compiled for ${MODES.join(', ')}.`);
}

validateAndCompile();
