#!/usr/bin/env node
// Convert the Hextra content/ tree into emdash entry payloads (Portable Text JSON).
//
// Usage: node migration/convert.mjs
// Reads  migration/media-manifest.json (written by upload_media.py)
// Writes migration/out/<collection>__<slug>.json, one file per entry.
//
// Each payload maps directly onto the MCP content_create arguments:
//   { collection, slug, status, publishedAt, data, seo, taxonomies }

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const CONTENT = path.join(ROOT, "content");
const NM = path.join(ROOT, "astro", "node_modules");
const OUT = path.join(HERE, "out");

const { fromMarkdown } = await import(path.join(NM, "mdast-util-from-markdown/index.js"));
const { gfm } = await import(path.join(NM, "micromark-extension-gfm/index.js"));
const { gfmFromMarkdown } = await import(path.join(NM, "mdast-util-gfm/index.js"));

const manifest = JSON.parse(fs.readFileSync(process.env.MEDIA_MANIFEST || path.join(HERE, "media-manifest.json"), "utf8"));

// Source file -> target entry. Docs are flattened into `pages`.
const ENTRIES = [
  { src: "_index.md", collection: "pages", slug: "welcome" },
  { src: "docs/_index.md", collection: "pages", slug: "docs" },
  { src: "docs/M365/_index.md", collection: "pages", slug: "m365" },
  { src: "docs/M365/fresh_tenant_setup/_index.md", collection: "pages", slug: "fresh-tenant-setup", obsidian: true },
  { src: "docs/M365/defender/mdo_present_security_confis/index.md", collection: "pages", slug: "mdo-preset-security-policies" },
  { src: "docs/Purview/_index.md", collection: "pages", slug: "purview" },
  { src: "docs/Purview/sits_for_table_based_data/_index.md", collection: "pages", slug: "sits-for-table-based-data" },
  { src: "blog/dlp_monitor_policy/index.md", collection: "posts", slug: "dlp-monitor-policy" },
  { src: "blog/autolabeling/index.md", collection: "posts", slug: "autolabeling" },
  { src: "blog/network_dlp/index.md", collection: "posts", slug: "network-dlp" },
  { src: "blog/purview_ai_art_of_the_possible/index.md", collection: "posts", slug: "purview-ai-art-of-the-possible" },
];

// Old Hugo paths -> new emdash URLs, for internal links and feature cards.
const LINK_MAP = {
  "/docs/m365/fresh_tenant_setup": "/pages/fresh-tenant-setup",
  "/docs/purview/sits_for_table_based_data": "/pages/sits-for-table-based-data",
  "/docs/m365": "/pages/m365",
  "/docs/purview": "/pages/purview",
  "/docs": "/pages/docs",
};

const EMOJI = { link: "🔗", blue_book: "📘", book: "📖", warning: "⚠️", bulb: "💡" };

const ALERT_LABEL = {
  NOTE: "Note", INFO: "Info", TIP: "Tip", IMPORTANT: "Important", WARNING: "Warning", CAUTION: "Caution",
};

const warnings = [];

// ---------------------------------------------------------------- front matter

function parseFrontMatter(raw) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  let listKey = null;
  for (const line of m[1].split("\n")) {
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item && listKey) {
      meta[listKey].push(unquote(item[1]));
      continue;
    }
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (!kv) continue;
    listKey = null;
    if (kv[2] === "") {
      meta[kv[1]] = [];
      listKey = kv[1];
    } else {
      meta[kv[1]] = unquote(kv[2]);
    }
  }
  return { meta, body: raw.slice(m[0].length) };
}

const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, "$2");

// ----------------------------------------------------------- shortcode rewrite

// MkDocs-style admonitions (!!! type "Title" + indented body) -> GitHub alert quotes.
function rewriteAdmonitions(body) {
  return body.replace(/^!!!\s*(\w+)(?:\s+"([^"]*)")?[ \t]*\n((?:(?:    |\t).*(?:\n|$))*)/gm, (_, kind, title, inner) => {
    const lines = inner.split("\n").map((l) => l.replace(/^(    |\t)/, "")).filter((l, i, a) => l || i < a.length - 1);
    return [`> [!${kind.toUpperCase()}]${title ? " " + title : ""}`, ...lines.map((l) => `> ${l}`)].join("\n") + "\n\n";
  });
}

// Obsidian treats every newline as a line break. Make each plain line its own
// paragraph and stop lazy continuation from gluing lines onto list items.
function obsidianLines(body) {
  const out = [];
  let fence = null;
  const special = /^(\s|[-*+]\s|\d+[.)]\s|>|\||#|!\[|```|~~~|<|$)/;
  for (let line of body.split("\n")) {
    const f = line.match(/^\s*(```+|~~~+)/);
    if (f) fence = fence ? (f[1][0] === fence[0] ? null : fence) : f[1];
    if (!fence && !f) {
      line = line.replace(/\\[ \t]*$/, "").replace(/[ \t]+$/, "");
      const prev = out[out.length - 1];
      if (line && !special.test(line) && prev && prev.trim() !== "") out.push("");
    }
    out.push(line);
  }
  return out.join("\n");
}

function rewriteShortcodes(body) {
  return rewriteAdmonitions(body)
    // MkDocs Material icon codes render as literal text outside MkDocs.
    .replace(/:material-[\w*-]+:[ \t]*/g, "")
    // gridjs-md tables: keep the table, turn the title into a bold caption line.
    .replace(/^[ \t]*\{\{<\s*gridjs-md\b([^>]*)>\}\}[ \t]*$/gm, (_, attrs) => {
      const t = attrs.match(/title="([^"]*)"/);
      return t ? `\n**${t[1]}**\n` : "";
    })
    .replace(/^[ \t]*\{\{<\s*\/gridjs-md\s*>\}\}[ \t]*$/gm, "")
    .replace(/\{\{<\s*youtube\s+([\w-]+)\s*>\}\}/g, (_, id) => `@@YOUTUBE:${id}@@`)
    .replace(/\{\{<\s*recent-posts\s*>\}\}/g, "")
    .replace(/\{\{<\s*hextra\/feature-card\b([^>]*)>\}\}/g, (_, attrs) => {
      const get = (k) => (attrs.match(new RegExp(`${k}="([^"]*)"`)) || [])[1] || "";
      const link = LINK_MAP[get("link").toLowerCase().replace(/\/$/, "")] || get("link");
      return `- [**${get("title")}**](${link}) — ${get("subtitle")}`;
    })
    .replace(/\{\{<\s*callout[^>]*>\}\}([\s\S]*?)\{\{<\s*\/callout\s*>\}\}/g, (_, inner) =>
      inner.trim().split("\n").map((l) => `> ${l}`).join("\n"),
    )
    // Hextra renders :shortcode: emoji (enableEmoji: true).
    .replace(/:([a-z_]+):/g, (m, name) => EMOJI[name] || m);
}

// --------------------------------------------------------- mdast -> Portable Text

function makeKeyGen() {
  let n = 0;
  return () => `k${(n++).toString(36)}`;
}

function convert(mdast, ctx) {
  const key = makeKeyGen();
  const blocks = [];

  // Inline nodes -> { spans, markDefs, lifted } where lifted holds images found inline.
  function inline(nodes, marks = [], markDefs = [], lifted = []) {
    const spans = [];
    for (const node of nodes) {
      switch (node.type) {
        case "text":
          pushText(spans, node.value, marks);
          break;
        case "inlineCode":
          pushText(spans, node.value, [...marks, "code"]);
          break;
        case "strong":
          inline(node.children, [...marks, "strong"], markDefs, lifted).spans.forEach((s) => spans.push(s));
          break;
        case "emphasis":
          inline(node.children, [...marks, "em"], markDefs, lifted).spans.forEach((s) => spans.push(s));
          break;
        case "delete":
          inline(node.children, [...marks, "strike-through"], markDefs, lifted).spans.forEach((s) => spans.push(s));
          break;
        case "link": {
          const k = key();
          markDefs.push({ _type: "link", _key: k, href: mapHref(node.url) });
          inline(node.children, [...marks, k], markDefs, lifted).spans.forEach((s) => spans.push(s));
          break;
        }
        case "image": {
          const img = imageBlock(node);
          if (img) lifted.push(img);
          break;
        }
        case "__unused":
          break;
        case "break":
          pushText(spans, "\n", marks);
          break;
        case "html": {
          const v = node.value.trim().toLowerCase();
          if (/^<br\s*\/?>$/.test(v) || v === "</li>") pushText(spans, "; ", marks);
          // <ul>, <li>, </ul> are dropped; </li> above becomes a separator.
          break;
        }
        default:
          warnings.push(`${ctx.src}: unhandled inline node ${node.type}`);
      }
    }
    return { spans, markDefs, lifted };
  }

  function pushText(spans, text, marks) {
    if (!text) return;
    const last = spans[spans.length - 1];
    if (last && sameMarks(last.marks, marks)) last.text += text;
    else spans.push({ _type: "span", _key: key(), text, marks: [...marks] });
  }

  const sameMarks = (a, b) => a.length === b.length && a.every((m, i) => m === b[i]);

  function tidy(spans) {
    // Collapse separator noise from <ul><li> conversions and trim edges.
    for (const s of spans) s.text = s.text.replace(/(;\s*){2,}/g, "; ");
    if (spans.length) {
      spans[0].text = spans[0].text.replace(/^[\s;]+/, "");
      const last = spans[spans.length - 1];
      last.text = last.text.replace(/[\s;]+$/, "");
    }
    return spans.filter((s) => s.text !== "");
  }

  function textBlock(children, extra = {}) {
    const { spans, markDefs, lifted } = inline(children);
    const out = [];
    const clean = tidy(spans);
    if (clean.length) {
      out.push({ _type: "block", _key: key(), style: "normal", markDefs, children: clean, ...extra });
    }
    // Images can't live inside text blocks or list items; place them right after.
    return out.concat(lifted);
  }

  function imageBlock(node) {
    const media = resolveMedia(ctx.dir, node.url);
    const alt = cleanAlt(node.alt, node.url);
    if (!media) {
      warnings.push(`${ctx.src}: image not uploaded, dropped: ${node.url}`);
      return null;
    }
    const img = {
      _type: "image",
      _key: key(),
      asset: { _type: "reference", _ref: media.id, url: mediaUrl(media), provider: "local" },
    };
    if (alt) img.alt = alt;
    if (media.width) img.width = media.width;
    if (media.height) img.height = media.height;
    return img;
  }

  function blockquote(node) {
    // GitHub / Obsidian alerts: > [!NOTE] Optional title
    const out = [];
    let label = null;
    node.children.forEach((child, i) => {
      if (child.type !== "paragraph") {
        out.push(...walk(child, { level: 0 }));
        return;
      }
      const kids = [...child.children];
      if (i === 0 && kids[0]?.type === "text") {
        const m = kids[0].value.match(/^\[!(\w+)\][ \t]*([^\n]*)\n?/);
        if (m) {
          const kind = ALERT_LABEL[m[1].toUpperCase()] || m[1];
          label = m[2] ? `${kind}: ${m[2]}` : kind;
          kids[0] = { ...kids[0], value: kids[0].value.slice(m[0].length) };
        }
      }
      const blocks = textBlock(kids, {});
      const first = blocks.find((b) => b._type === "block");
      for (const b of blocks) if (b._type === "block") b.style = "blockquote";
      if (label && first) {
        first.children.unshift({ _type: "span", _key: key(), text: `${label}${first.children.length ? " — " : ""}`, marks: ["strong"] });
        label = null;
      }
      out.push(...blocks);
    });
    if (label) {
      out.unshift({ _type: "block", _key: key(), style: "blockquote", markDefs: [],
        children: [{ _type: "span", _key: key(), text: label, marks: ["strong"] }] });
    }
    return out;
  }

  function list(node, level) {
    const out = [];
    const listItem = node.ordered ? "number" : "bullet";
    const firsts = [];
    for (const [idx, item] of node.children.entries()) {
      let first = true;
      const startLen = out.length;
      for (const child of item.children) {
        if (child.type === "paragraph" && first) {
          let children = child.children;
          if (item.checked === true || item.checked === false) {
            children = [{ type: "text", value: item.checked ? "☑ " : "☐ " }, ...children];
          }
          out.push(...textBlock(children, { listItem, level }));
        } else if (child.type === "paragraph") {
          // Continuation paragraph inside an item: Portable Text can't nest it, so it
          // becomes a plain paragraph after the item (and marks the list interrupted).
          out.push(...textBlock(child.children));
        } else if (child.type === "list") {
          out.push(...list(child, level + 1));
        } else {
          out.push(...walk(child, { level }));
        }
        first = false;
      }
      const head = out[startLen];
      if (head && head.listItem === listItem && head.level === level) firsts.push([head, (node.start ?? 1) + idx]);
    }
    // An ordered list interrupted by an image, code block or callout would restart
    // at 1 after every interruption. Keep the real step numbers as paragraph text.
    const interrupted = node.ordered && level === 1 && out.some((b) => !(b._type === "block" && b.listItem));
    if (interrupted) for (const [b, n] of firsts) b._stepNumber = n;
    return out;
  }

  function table(node) {
    const lifted = [];
    const rows = node.children.map((row, r) => ({
      _type: "tableRow",
      _key: key(),
      cells: row.children.map((cell) => {
        const md = [];
        const { spans } = inline(cell.children, [], md, lifted);
        return {
          _type: "tableCell",
          _key: key(),
          content: tidy(spans),
          markDefs: md,
          isHeader: r === 0,
        };
      }),
    }));
    return [{ _type: "table", _key: key(), hasHeaderRow: true, rows }, ...lifted];
  }

  function walk(node, opts = { level: 0 }) {
    switch (node.type) {
      case "heading":
        return textBlock(node.children).map((b) =>
          b._type === "block" ? { ...b, style: `h${node.depth}` } : b,
        );
      case "paragraph": {
        const only = node.children.length === 1 && node.children[0];
        if (only?.type === "text") {
          const yt = only.value.trim().match(/^@@YOUTUBE:([\w-]+)@@$/);
          if (yt) return youtube(yt[1]);
        }
        return textBlock(node.children);
      }
      case "blockquote":
        return blockquote(node);
      case "list":
        return list(node, (opts.level || 0) + 1);
      case "code":
        return [{ _type: "code", _key: key(), language: (node.lang || "text").toLowerCase(), code: node.value }];
      case "table":
        return table(node);
      case "thematicBreak":
        return [{ _type: "break", _key: key(), style: "lineBreak" }];
      case "html":
        if (node.value.trim()) warnings.push(`${ctx.src}: raw HTML block kept as text: ${node.value.slice(0, 60)}`);
        return node.value.trim()
          ? [{ _type: "block", _key: key(), style: "normal", markDefs: [],
              children: [{ _type: "span", _key: key(), text: node.value.trim(), marks: [] }] }]
          : [];
      default:
        warnings.push(`${ctx.src}: unhandled block node ${node.type}`);
        return [];
    }
  }

  function youtube(id) {
    const k = key();
    return [{
      _type: "block", _key: key(), style: "normal",
      markDefs: [{ _type: "link", _key: k, href: `https://www.youtube.com/watch?v=${id}` }],
      children: [
        { _type: "span", _key: key(), text: "▶ ", marks: [] },
        { _type: "span", _key: key(), text: "Watch the video on YouTube", marks: [k] },
      ],
    }];
  }

  for (const node of mdast.children) blocks.push(...walk(node));
  return blocks;
}

// ------------------------------------------------------------------- helpers

function mapHref(href) {
  const lower = href.toLowerCase().replace(/\/$/, "");
  return LINK_MAP[lower] || href;
}

function resolveMedia(dir, src) {
  if (/^https?:/.test(src)) return null;
  const rel = path.relative(CONTENT, path.resolve(dir, src)).split(path.sep).join("/");
  if (manifest[rel]) return manifest[rel];
  const fallback = path.relative(CONTENT, path.join(dir, path.basename(src))).split(path.sep).join("/");
  return manifest[fallback] || null;
}

function mediaUrl(media) {
  return media.url || `/_emdash/api/media/file/${media.storageKey}`;
}

function cleanAlt(alt, src) {
  const a = (alt || "").trim().replace(/^"(.*)"$/, "$1");
  const stem = path.basename(src).replace(/\.[^.]+$/, "");
  return !a || a === "undefined" || a === stem ? "" : a;
}

function featuredImage(dir, src, alt) {
  const media = resolveMedia(dir, src);
  if (!media) return undefined;
  return {
    provider: "local",
    id: media.id,
    alt: alt || media.alt || "",
    width: media.width,
    height: media.height,
    mimeType: media.mimeType,
    filename: media.filename,
    meta: { storageKey: media.storageKey },
  };
}

function gitFirstDate(file) {
  try {
    const out = execFileSync("git", ["log", "--diff-filter=A", "--follow", "--format=%aI", "--", file], { cwd: ROOT })
      .toString().trim().split("\n");
    return out[out.length - 1] || null;
  } catch {
    return null;
  }
}

function toIso(date, file) {
  const d = date || gitFirstDate(path.join("content", file));
  if (!d) return null;
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00Z` : d).toISOString();
}

const tagSlug = (t) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");


// ------------------------------------------------ Portable Text -> flat Markdown
// emdash's MCP Markdown converter handles flat Markdown well (lists with levels,
// tables, code, quotes) and resolves /_emdash/api/media/file/... image URLs to
// media-library references, so we hand it this instead of verbose PT JSON.

function escapeMd(text) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/([*_`\[\]])/g, "\\$1")
    .replace(/</g, "&lt;");
}

function spansToMd(spans, markDefs = [], { inTable = false } = {}) {
  const links = Object.fromEntries(markDefs.map((d) => [d._key, d.href]));
  let out = "";
  // Group consecutive spans sharing the same link so a link wraps all of them.
  let i = 0;
  while (i < spans.length) {
    const linkKey = spans[i].marks.find((m) => links[m]);
    let j = i;
    const group = [];
    while (j < spans.length && spans[j].marks.find((m) => links[m]) === linkKey) group.push(spans[j++]);
    const inner = group.map((s) => markSpan(s, inTable)).join("");
    out += linkKey ? `[${inner}](${links[linkKey].replace(/\)/g, "%29").replace(/ /g, "%20")})` : inner;
    i = j;
  }
  return out;
}

function markSpan(span, inTable) {
  let text = span.text.replace(/\s*\n\s*/g, " ");
  if (!text) return "";
  const marks = span.marks;
  if (marks.includes("code")) {
    const fence = text.includes("`") ? "``" : "`";
    let t = `${fence}${text.includes("`") ? " " + text + " " : text}${fence}`;
    if (inTable) t = t.replace(/\|/g, "\\|");
    return wrapMarks(t, marks);
  }
  let t = escapeMd(text);
  if (inTable) t = t.replace(/\|/g, "\\|");
  return wrapMarks(t, marks);
}

function wrapMarks(t, marks) {
  // Keep leading/trailing whitespace outside emphasis markers.
  const lead = t.match(/^\s*/)[0];
  const trail = t.match(/\s*$/)[0];
  let core = t.trim();
  if (!core) return t;
  if (marks.includes("strike-through")) core = `~~${core}~~`;
  if (marks.includes("em")) core = `*${core}*`;
  if (marks.includes("strong")) core = `**${core}**`;
  return lead + core + trail;
}

function toMarkdown(blocks) {
  const out = [];
  let prevList = false;
  let prevLevel = 0;
  let runBase = 0;
  for (const b of blocks) {
    const isList = b._type === "block" && b.listItem && b._stepNumber === undefined;
    if (out.length && !(isList && prevList)) out.push("");
    if (isList) {
      // A list run must start at level 1 and deepen one step at a time, or the
      // indentation turns into an indented code block. Shift the whole run so
      // relative nesting survives when a run starts below level 1.
      if (!prevList) runBase = (b.level || 1) - 1;
      const want = Math.max(1, (b.level || 1) - runBase);
      b.level = Math.min(want, prevList ? prevLevel + 1 : 1);
      prevLevel = b.level;
    }
    prevList = isList;
    switch (b._type) {
      case "block": {
        const text = spansToMd(b.children, b.markDefs);
        if (b._stepNumber !== undefined) {
          out.push(`**${b._stepNumber}.** ${text}`);
        } else if (b.listItem) {
          const indent = "    ".repeat((b.level || 1) - 1);
          out.push(`${indent}${b.listItem === "number" ? "1." : "-"} ${text}`);
        } else if (/^h[1-6]$/.test(b.style)) {
          out.push(`${"#".repeat(Number(b.style[1]))} ${text}`);
        } else if (b.style === "blockquote") {
          out.push(`> ${text}`);
        } else {
          out.push(text);
        }
        break;
      }
      case "image":
        out.push(`![${(b.alt || "").replace(/[\[\]]/g, "")}](${b.asset.url})`);
        break;
      case "code": {
        const fence = b.code.includes("```") ? "~~~~" : "```";
        out.push(`${fence}${b.language === "text" ? "" : b.language}\n${b.code}\n${fence}`);
        break;
      }
      case "table": {
        const rows = b.rows.map((r) => `| ${r.cells.map((c) => spansToMd(c.content, c.markDefs, { inTable: true }) || " ").join(" | ")} |`);
        const cols = b.rows[0].cells.length;
        rows.splice(1, 0, `|${" --- |".repeat(cols)}`);
        out.push(rows.join("\n"));
        break;
      }
      case "break":
        out.push("---");
        break;
      default:
        warnings.push(`unknown block in serializer: ${b._type}`);
    }
  }
  return out.join("\n") + "\n";
}

// ---------------------------------------------------------------------- main

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const summary = [];
for (const entry of ENTRIES) {
  const file = path.join(CONTENT, entry.src);
  const { meta, body } = parseFrontMatter(fs.readFileSync(file, "utf8"));
  let source = rewriteShortcodes(body);
  if (entry.obsidian) source = obsidianLines(source);
  const tree = fromMarkdown(source, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });
  const content = convert(tree, { src: entry.src, dir: path.dirname(file) });

  const description = typeof meta.description === "string" ? meta.description.trim() : "";
  const payload = {
    collection: entry.collection,
    slug: entry.slug,
    status: meta.draft === "true" ? "draft" : "published",
    publishedAt: toIso(meta.date, entry.src),
    data: { title: meta.title, content },
    seo: description ? { description } : undefined,
  };
  if (entry.collection === "posts") {
    if (description) payload.data.excerpt = description;
    if (typeof meta.featuredImage === "string" && meta.featuredImage) {
      const fi = featuredImage(path.dirname(file), meta.featuredImage, meta.title);
      if (fi) payload.data.featured_image = fi;
      else warnings.push(`${entry.src}: featured image not uploaded: ${meta.featuredImage}`);
    }
    const tags = [...new Set((Array.isArray(meta.tags) ? meta.tags : []).map(tagSlug))];
    if (tags.length) payload.taxonomies = { tag: tags };
  }

  const markdown = toMarkdown(content);
  const base = path.join(OUT, `${entry.collection}__${entry.slug}`);
  fs.writeFileSync(`${base}.pt.json`, JSON.stringify(content));
  fs.writeFileSync(`${base}.md`, markdown);
  payload.data.content = markdown;
  const outFile = `${base}.json`;
  fs.writeFileSync(outFile, JSON.stringify(payload));
  const images = content.filter((b) => b._type === "image").length;
  summary.push(`${payload.status.padEnd(9)} ${entry.collection}/${entry.slug}  blocks=${content.length} images=${images} md=${markdown.length}`);
}

console.log(summary.join("\n"));
if (warnings.length) console.log("\nWarnings:\n  " + warnings.join("\n  "));
