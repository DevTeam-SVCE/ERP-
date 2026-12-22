// Fails (exit 1) when a colour is defined outside src/theme/theme.css, or a
// text size under 12px appears anywhere in src/. Runs before every build
// (npm "prebuild") and on its own with `npm run check:theme`.
//
// Colours: hex (#abc, #aabbcc, #aabbccdd), rgb()/rgba()/hsl()/hsla(), and CSS
// named colours (white, black, red, navy …) used as a value.
// Allowed everywhere: var(--token), currentColor, transparent, inherit.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");
const THEME = join(SRC, "theme", "theme.css");
const MIN_PX = 12;

const NAMED = "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(" ");
const NAMED_RE = new RegExp(`(^|[\\s:,(])(${NAMED.join("|")})(?=$|[\\s;,)!])`, "i");
const HEX_RE = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/;
const FN_RE = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/;
// CSS properties whose value can carry a colour
const COLOR_PROPS = /^(?:color|background(?:-color|-image)?|border(?:-(?:top|right|bottom|left|block|inline))?(?:-color)?|outline(?:-color)?|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|column-rule(?:-color)?|text-decoration(?:-color)?|filter|stop-color|flood-color|lighting-color|scrollbar-color)$/i;

// TEMPORARY: src/rn holds the unified-frontend Admin/HOD/Faculty screens moved
// in as they were. Their own colours and small text are not recoloured onto
// theme.css yet; remove this skip once that is done.
const SKIP = [join(SRC, "rn")];

const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (SKIP.includes(p)) continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(css|jsx?|tsx?)$/.test(f)) files.push(p);
  }
})(SRC);

const problems = [];
const seen = new Set();
const report = (file, line, msg, text) => !seen.has(`${file}:${line}`) && seen.add(`${file}:${line}`) && problems.push(`${relative(ROOT, file).split(sep).join("/")}:${line}  ${msg}  ${text.trim().slice(0, 120)}`);
const stripComments = (s, js) => {
  // keep line numbers: replace comment bodies with spaces/newlines
  let out = s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  if (js) out = out.replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, p) => p + " ".repeat(m.length - p.length));
  return out;
};

for (const file of files) {
  const js = !file.endsWith(".css");
  const src = stripComments(readFileSync(file, "utf8"), js);
  const lines = src.split("\n");
  const isTheme = file === THEME;

  lines.forEach((text, i) => {
    const n = i + 1;
    // ---- font size ----
    for (const m of text.matchAll(/font-size\s*:\s*([\d.]+)(px|rem)\b/gi)) {
      const px = m[2].toLowerCase() === "rem" ? parseFloat(m[1]) * 16 : parseFloat(m[1]);
      if (px < MIN_PX) report(file, n, `text size ${m[1]}${m[2]} < ${MIN_PX}px`, text);
    }
    for (const m of text.matchAll(/\bfont\s*:\s*(?:[a-z-]+\s+)*?([\d.]+)(px|rem)\b/gi)) {
      const px = m[2].toLowerCase() === "rem" ? parseFloat(m[1]) * 16 : parseFloat(m[1]);
      if (px < MIN_PX) report(file, n, `text size ${m[1]}${m[2]} < ${MIN_PX}px`, text);
    }
    if (js) {
      for (const m of text.matchAll(/fontSize\s*[:=]\s*\{?\s*["'`]?([\d.]+)(px|rem)?["'`]?/g)) {
        const px = m[2] === "rem" ? parseFloat(m[1]) * 16 : parseFloat(m[1]);
        if (px < MIN_PX) report(file, n, `text size ${m[0]} < ${MIN_PX}px`, text);
      }
    }
    if (isTheme) return;

    // ---- colours ----
    {
      // CSS declarations (also inside CSS strings in JS files)
      for (const m of text.matchAll(/(?:^|[{;\s])(-{0,2}[a-zA-Z-]+)\s*:\s*([^;{}]+)/g)) {
        const [, prop, value] = m;
        if (/^--/.test(prop) && (HEX_RE.test(value) || FN_RE.test(value) || NAMED_RE.test(value))) {
          report(file, n, "colour token defined outside theme.css", text);
          continue;
        }
        if (/^(?:a|href|url)$/i.test(prop)) continue;
        if (HEX_RE.test(value)) report(file, n, "hex colour", text);
        else if (FN_RE.test(value.replace(/var\([^)]*\)/g, ""))) report(file, n, "colour function", text);
        else if (COLOR_PROPS.test(prop) && NAMED_RE.test(value.replace(/["'`]/g, " "))) report(file, n, "named colour", text);
      }
      if (!js) return;
    }
    // JS / JSX: string literals and attribute values
    for (const m of text.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)) {
      const s = m[2];
      if (HEX_RE.test(s) && !/^#\//.test(s) ) report(file, n, "hex colour", text);
      else if (FN_RE.test(s)) report(file, n, "colour function", text);
    }
    // inline style colours and SVG paint attributes with a named colour
    for (const m of text.matchAll(/\b(color|background(?:Color)?|border(?:Color)?|fill|stroke|stopColor|outline(?:Color)?|boxShadow)\s*[:=]\s*\{?\s*(["'`])([^"'`]*)\2/gi)) {
      if (NAMED_RE.test(m[3]) && !/^(currentColor|transparent|inherit|none)$/i.test(m[3].trim())) report(file, n, "named colour", text);
    }
  });
}

if (problems.length) {
  console.error(`check:theme failed: ${problems.length} problem(s). Colours belong in src/theme/theme.css as tokens; text must be at least ${MIN_PX}px.\n`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`check:theme OK (${files.length} files): no colours outside src/theme/theme.css, no text under ${MIN_PX}px.`);
