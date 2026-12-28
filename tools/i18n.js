// Brings web/src/lang/zh-Hant.js in step with the texts in the code: adds what is missing and takes out what is no longer
// used. What is there already stays as it is, so corrections by hand are kept. English is written by hand; what it lacks,
// or has too much, is listed at the end.
//   npm run i18n
import { writeFileSync } from 'node:fs';
import en from '../web/src/lang/en.js';
import hant from '../web/src/lang/zh-Hant.js';
import { keysOfThePage } from './texts.js';
import { toTraditional } from './zh-hant.js';

const keys = [...new Set(['、', ...keysOfThePage()])];
const quoted = text => `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
const lines = keys.map(key => `  ${quoted(key)}: ${quoted(hant[key] ?? toTraditional(key))}`);
writeFileSync(new URL('../web/src/lang/zh-Hant.js', import.meta.url),
  `// Traditional Chinese, with the words that OK-Manager on the PC uses. The keys are the texts in the code. See tools/i18n.js.\nexport default {\n${lines.join(',\n')}\n};\n`);

const say = (title, texts) => { if (texts.length) console.log(`${title}\n${texts.map(text => `  ${text}`).join('\n')}\n`); };
say('zh-Hant.js：新加的，请看一遍', keys.filter(key => !(key in hant)).map(key => `${key}  →  ${toTraditional(key)}`));
say('zh-Hant.js：不再用到，已经删掉', Object.keys(hant).filter(key => !keys.includes(key)));
say('en.js：还没有翻译，请手动加上', keys.filter(key => !(key in en)));
say('en.js：不再用到，请手动删掉', Object.keys(en).filter(key => !keys.includes(key)));
console.log(`一共 ${keys.length} 条文字。`);
