// Guard test: every layout inflated by RemoteViews (res/layout/widget_*.xml)
// may only use view classes that RemoteViews allows. A plain <View> (or any
// other class without @RemoteView) makes the launcher fail to inflate the
// whole card and show its blank placeholder (v3.17 - v3.20 bug).
// Run: node alerts/widget-layout-test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'android', 'btmm-adr-widget', 'res', 'layout');
// RemoteViews allowed classes (docs: app widgets layout). Views that need API 31+
// (CheckBox, RadioButton, RadioGroup, Switch) are left out on purpose: minSdk is 26.
const ALLOWED = new Set([
  'FrameLayout', 'GridLayout', 'LinearLayout', 'RelativeLayout', 'StackView',
  'ViewFlipper', 'AdapterViewFlipper', 'GridView', 'ListView', 'AnalogClock',
  'Button', 'Chronometer', 'ImageButton', 'ImageView', 'ProgressBar',
  'TextClock', 'TextView', 'ViewStub',
]);

let bad = 0;
let files = 0;
for (const name of readdirSync(root).filter((f) => f.startsWith('widget_') && f.endsWith('.xml')).sort()) {
  files++;
  const text = readFileSync(join(root, name), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const tags = [...text.matchAll(/<([A-Za-z][A-Za-z0-9_.]*)/g)].map((m) => m[1]);
  const seen = new Set();
  for (const tag of tags) {
    if (ALLOWED.has(tag)) continue;
    // Account for the root tag too: it is only a problem if it is not allowed.
    if (seen.has(tag)) continue;
    seen.add(tag);
    console.log(`FAIL ${name}: <${tag}> is not allowed in a RemoteViews layout`);
    bad++;
  }
}
if (files === 0) {
  console.log('FAIL: no widget layouts found');
  process.exit(1);
}
console.log(`widget layouts: ${files} files, ${bad} bad tags`);
process.exit(bad ? 1 : 0);
