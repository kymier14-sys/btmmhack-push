// Guard tests for the home screen widgets.
// 1. Every layout inflated by RemoteViews (res/layout/widget_*.xml) may only
//    use view classes that RemoteViews allows. A plain <View> (or any other
//    class without @RemoteView) makes the launcher fail to inflate the whole
//    card and show its blank placeholder (v3.17 - v3.20 bug).
// 2. Every widget (res/xml/*_widget_info.xml) must let the launcher resize it
//    down to a 2x2 square: minResizeWidth and minResizeHeight <= 110 dp, and
//    resizeMode must allow both horizontal and vertical resize. New widgets
//    must follow this rule too (v3.46).
// 3. Every widget must ship a mini layout for the small sizes: the layout
//    named in android:initialLayout (widget_X.xml) needs widget_X_mini.xml
//    beside it (v3.46: 2x2 square support for every widget, including future
//    widgets).
// Run: node alerts/widget-layout-test.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const res = join(dirname(fileURLToPath(import.meta.url)), '..', 'android', 'btmm-adr-widget', 'res');
const root = join(res, 'layout');
const xmlRoot = join(res, 'xml');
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

// 2 + 3: every widget info must allow a 2x2 square and have a mini layout.
let infoBad = 0;
let infos = 0;
for (const name of readdirSync(xmlRoot).filter((f) => f.endsWith('_widget_info.xml')).sort()) {
  infos++;
  const text = readFileSync(join(xmlRoot, name), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const attr = (k) => {
    const m = text.match(new RegExp(`android:${k}="([^"]*)"`));
    return m ? m[1] : '';
  };
  const dp = (v) => {
    const m = String(v).match(/^([0-9.]+)dp$/);
    return m ? parseFloat(m[1]) : NaN;
  };
  const mrw = dp(attr('minResizeWidth'));
  const mrh = dp(attr('minResizeHeight'));
  if (!(mrw <= 110 && mrh <= 110)) {
    console.log(`FAIL ${name}: minResize ${attr('minResizeWidth') || '(none)'} x ${attr('minResizeHeight') || '(none)'} must allow 2x2 (<= 110dp both)`);
    infoBad++;
  }
  const mode = attr('resizeMode');
  if (!/horizontal/.test(mode) || !/vertical/.test(mode)) {
    console.log(`FAIL ${name}: resizeMode "${mode}" must be horizontal|vertical`);
    infoBad++;
  }
  const lm = attr('initialLayout').match(/^@layout\/(.+)$/);
  const mini = lm ? `${lm[1]}_mini.xml` : '';
  if (!lm || !existsSync(join(root, mini))) {
    console.log(`FAIL ${name}: missing mini layout ${mini || '(bad initialLayout)'} for small sizes (2x2)`);
    infoBad++;
  }
}
if (infos === 0) {
  console.log('FAIL: no widget info files found');
  process.exit(1);
}

console.log(`widget layouts: ${files} files, ${bad} bad tags; widget info: ${infos} files, ${infoBad} bad (min resize 2x2 + mini layout)`);
process.exit(bad || infoBad ? 1 : 0);
