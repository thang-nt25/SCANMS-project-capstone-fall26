// Preserve selectors, cascade, breakpoints and animation steps while converting
// native declarations to Tailwind v4 @apply. Refuse to write on output drift.
const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');
const { compile } = require('@tailwindcss/node');
const base = path.resolve(__dirname, '..');
const file = path.join(base, 'src/index.css');
const archive = path.resolve(base, '../.tmp/tailwind-index-20261205');
const encode = value => value.replace(/_/g, '\\_').replace(/\s/g, '_');
const simple = {
  'display:flex':'flex', 'display:grid':'grid', 'display:block':'block',
  'display:none':'hidden', 'display:inline-flex':'inline-flex',
  'position:relative':'relative', 'position:absolute':'absolute',
  'position:fixed':'fixed', 'position:sticky':'sticky',
  'align-items:center':'items-center', 'justify-content:center':'justify-center',
  'flex-direction:column':'flex-col', 'text-align:center':'text-center',
  'overflow:hidden':'overflow-hidden', 'cursor:pointer':'cursor-pointer',
};
function signature(css) {
  const valueSignature = value => {
    let result = '', quote = '';
    for (let i = 0; i < value.length; i++) {
      const char = value[i];
      if (char === '\\') { result += char + (value[++i] || ''); continue; }
      if (quote) { result += char; if (char === quote) quote = ''; continue; }
      if (char === '"' || char === "'") { quote = char; result += char; continue; }
      if (char === ',') {
        result = result.trimEnd() + ',';
        while (/\s/.test(value[i + 1] || '') && i + 1 < value.length) i++;
      } else result += char;
    }
    return result;
  };
  const normalize = node => {
    if (node.type === 'comment') return null;
    if (node.type === 'decl') return ['decl', node.prop, valueSignature(node.value), !!node.important];
    return [node.type, node.selector || node.name || '', node.params || '',
      ...(node.nodes || []).map(normalize).filter(Boolean)];
  };
  return normalize(postcss.parse(css));
}
async function expand(source) {
  const compiler = await compile(source, { base, onDependency() {} });
  return compiler.build([]);
}
(async () => {
  const original = fs.readFileSync(file, 'utf8');
  const root = postcss.parse(original, { from: file });
  let converted = 0;
  let animationDeclarations = 0;
  root.walkDecls(decl => {
    if (decl.prop.startsWith('--')) return; // Design tokens are native Tailwind theme variables.
    let parent = decl.parent;
    while (parent) {
      if (parent.type === 'atrule' && /keyframes$/.test(parent.name)) {
        animationDeclarations++;
        return; // Tailwind does not allow @apply inside @keyframes.
      }
      parent = parent.parent;
    }
    const utility = simple[`${decl.prop}:${decl.value}`] || `[${decl.prop}:${encode(decl.value)}]`;
    decl.replaceWith(postcss.atRule({ name: 'apply', params: utility + (decl.important ? '!' : ''), raws: { before: decl.raws.before } }));
    converted++;
  });
  const migrated = root.toString();
  const before = await expand(original);
  const after = await expand(migrated);
  fs.mkdirSync(archive, { recursive: true });
  fs.writeFileSync(path.join(archive, 'before.css'), before);
  fs.writeFileSync(path.join(archive, 'after.css'), after);
  const beforeSignature = JSON.stringify(signature(before));
  const afterSignature = JSON.stringify(signature(after));
  const same = beforeSignature === afterSignature;
  const report = { converted, animationDeclarations, compiledRulesAndDeclarationsIdentical: same, tokensRetained: true };
  fs.writeFileSync(path.join(archive, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  if (!same) throw Error('Compiled CSS differs; source was not changed. Inspect archived output.');
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(archive, 'index.original.css'), original, { flag: 'wx' });
    fs.writeFileSync(file, migrated);
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
