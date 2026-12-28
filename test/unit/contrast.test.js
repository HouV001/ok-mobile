import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../../web/app.css', import.meta.url), 'utf8');
const coloursIn = block => Object.fromEntries([...block.matchAll(/--([a-z-]+): (#[0-9a-f]{3,6})/g)].map(([, name, colour]) => [name, colour]));
const THEMES = { light: coloursIn(css.split('@media')[0]), dark: coloursIn(css.split(':root[data-theme="dark"]')[1].split('}')[0]) };
const TEXT_ON = [['field-ink', 'field'], ['field-soft', 'field'], ['cta-ink', 'cta'], ['ink', 'bg'], ['muted', 'bg'], ['good', 'bg'], ['bad', 'bg'], ['live', 'bg'], ['ink', 'soft'], ['live', 'soft'], ['bg', 'bad']];

/** How bright a colour is, as the accessibility guidelines (WCAG 2) count it. */
function brightness(colour) {
  const hex = colour.length === 4 ? [...colour.slice(1)].map(c => c + c).join('') : colour.slice(1);
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const [theme, colours] of Object.entries(THEMES)) {
  test(`every text can be read well in the ${theme} theme`, () => {
    for (const [text, ground] of TEXT_ON) {
      const [low, high] = [brightness(colours[text]), brightness(colours[ground])].sort((a, b) => a - b);
      assert.ok((high + 0.05) / (low + 0.05) >= 4.5, `${text} on ${ground}`);
    }
  });
}
