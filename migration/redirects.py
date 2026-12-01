#!/usr/bin/env python3
"""Create 301 redirects in emdash from the old Hextra (chrisbues.com) URLs.

Usage:
    python3 migration/redirects.py --list                  # print the rules, change nothing
    EMDASH_URL=... EMDASH_TOKEN=... python3 migration/redirects.py           # create rules
    EMDASH_URL=... python3 migration/redirects.py --check  # verify each old URL redirects

Add --reset to a create run to delete every existing redirect on the site
first (all groups, including emdash's automatic slug-change redirects).

Add --extras (page .md copies, other feeds, featured images) and/or --images
(every other screenshot) to any of the above. Each create makes emdash republish
the whole redirect table, so the default set is kept small and requests are
spaced out (EMDASH_REDIRECT_DELAY seconds, default 3) to stay inside the
Worker's CPU limit.

The token needs the content:read and settings:manage scopes (or admin), and
must belong to an Admin user. Re-running skips rules whose
source already exists, so it is safe to run more than once.

Old URLs come from the live site's sitemap.xml plus Hugo's extra outputs
(page .md copies, section/tag RSS feeds) and every image the content uses.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
MANIFEST = HERE / "media-manifest.json"
GROUP = "Hextra migration"
UA = os.environ.get("EMDASH_USER_AGENT", "emdash-media-migration/1.0")

# Old Hugo path (no trailing slash) -> new emdash path.
PAGES = {
    "/docs": "/pages/docs",
    "/docs/m365": "/pages/m365",
    "/docs/purview": "/pages/purview",
    "/docs/m365/fresh_tenant_setup": "/pages/fresh-tenant-setup",
    "/docs/purview/sits_for_table_based_data": "/pages/sits-for-table-based-data",
    "/blog": "/posts",
    "/blog/dlp_monitor_policy": "/posts/dlp-monitor-policy",
    "/blog/autolabeling": "/posts/autolabeling",
    "/blog/network_dlp": "/posts/network-dlp",
}
# Old tag pages; /tags/[slug] -> /tag/[slug] covers all but m365, which was only
# used on docs pages (no tags in emdash) and goes to the M365 page instead.
TAGS = ["purview", "dlp", "mip", "tutorial", "data-loss-prevention", "m365"]
FEATURED = {"purview_dlp_monitor_policy.png", "purview_auto_labeling_scenarios.png",
            "purview_network_dlp.png"}


def build_rules(extras=False, images=False):
    """Core rules by default; --extras and --images add the long tail.

    emdash matches exact rules and patterns with or without a trailing slash, so
    each page needs one rule. Paths with a file extension (.md, .xml, .png) only
    match exact rules, never patterns.
    """
    rules = []

    def add(src, dst):
        rules.append({"source": src, "destination": dst})

    # Core: every page in the old sitemap.
    for old, new in PAGES.items():
        add(old, new)
    add("/tags/m365", "/pages/m365")          # exact rule wins over the pattern below
    add("/tags/[slug]", "/tag/[slug]")
    add("/tags", "/posts")
    add("/categories", "/posts")
    add("/blog/index.xml", "/rss.xml")

    manifest = json.loads(MANIFEST.read_text())

    def image_rule(key):
        # Hugo lowercases directory names but keeps the file name's case.
        directory, _, name = key.rpartition("/")
        media = manifest[key]
        add(f"/{directory.lower()}/{name}",
            media.get("url") or f"/_emdash/api/media/file/{media['storageKey']}")

    featured = [k for k in manifest if k.startswith("blog/") and k.split("/")[-1] in FEATURED]
    if extras:
        for old, new in PAGES.items():
            add(old + ".md", new)            # Hextra's Markdown copy of the page
        for feed in ("/docs/index.xml", "/docs/m365/index.xml", "/docs/purview/index.xml",
                     "/tags/index.xml", "/categories/index.xml"):
            add(feed, "/rss.xml")
        for tag in TAGS:
            add(f"/tags/{tag}/index.xml", "/rss.xml")
        for key in sorted(featured):          # social-share preview images
            image_rule(key)
    if images:
        for key in sorted(manifest):
            if key not in featured:
                image_rule(key)

    for r in rules:
        r.update({"type": 301, "enabled": True, "groupName": GROUP})
    return rules


def twin(path):
    if len(path) <= 1:
        return path
    return path[:-1] if path.endswith("/") else path + "/"


def request(base, token, method, path, body=None):
    headers = {"User-Agent": UA, "Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{base}{path}", data=data, method=method, headers=headers)
    with urllib.request.urlopen(req) as resp:
        return json.load(resp)


def existing_redirects(base, token):
    items, cursor = [], None
    while True:
        q = "?limit=100" + (f"&cursor={urllib.request.quote(cursor)}" if cursor else "")
        body = request(base, token, "GET", f"/_emdash/api/redirects{q}")
        data = body.get("data", body)
        items += data.get("items", [])
        cursor = data.get("nextCursor")
        if not cursor:
            return items


def delete_all(base, token, delay):
    """Delete every redirect on the site, including emdash's automatic ones."""
    items = existing_redirects(base, token)
    print(f"deleting {len(items)} existing redirects")
    failed = 0
    for item in items:
        label = f"{item['source']} -> {item.get('destination') or '-'}"
        if item.get("auto"):
            label += " (auto)"
        result = with_retry(lambda: request(base, token, "DELETE",
                                            f"/_emdash/api/redirects/{item['id']}"),
                            item["source"], ok_codes=(404,))
        if result == "failed":
            failed += 1
        else:
            print(f"  deleted {label}")
        time.sleep(delay)
    return failed


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def check(base, rules):
    opener = urllib.request.build_opener(NoRedirect)
    bad = 0
    expanded = []
    for r in rules:
        if "[slug]" in r["source"]:
            for tag in TAGS:
                if tag != "m365":
                    expanded.append({"source": r["source"].replace("[slug]", tag) + "/",
                                     "destination": r["destination"].replace("[slug]", tag)})
        else:
            expanded.append({"source": r["source"] + ("/" if "." not in r["source"].rsplit("/", 1)[-1] else ""),
                             "destination": r["destination"]})
    rules = expanded
    for r in rules:
        req = urllib.request.Request(base + r["source"], method="GET", headers={"User-Agent": UA})
        try:
            resp = opener.open(req)
            status, location = resp.status, resp.headers.get("Location")
        except urllib.error.HTTPError as e:
            status, location = e.code, e.headers.get("Location")
        target = (location or "").replace(base, "")
        ok = status in (301, 308) and target == r["destination"]
        bad += not ok
        print(f"  {'ok ' if ok else 'BAD'} {status} {r['source']} -> {target or '-'}")
    print(f"{len(rules) - bad}/{len(rules)} redirect as expected")
    return bad


def with_retry(call, label, ok_codes=()):
    """Run one API call, retrying Worker resource-limit errors.

    Returns "done", "exists" (an HTTP code in ok_codes, e.g. a retry finding the
    first attempt already committed) or "failed".
    """
    for attempt in range(1, 6):
        try:
            call()
            return "done"
        except urllib.error.HTTPError as e:
            detail = e.read()[:300]
            if e.code in ok_codes:
                return "exists"
            if e.code in (429, 500, 502, 503, 504) and attempt < 5:
                wait = 10 * attempt
                print(f"  retry {label}: HTTP {e.code}, waiting {wait}s", file=sys.stderr)
                time.sleep(wait)
                continue
            print(f"  FAILED {label}: HTTP {e.code} {detail!r}", file=sys.stderr)
            return "failed"


def create(base, token, rule):
    """POST one rule. Returns "created", "exists" or "failed"."""
    result = with_retry(lambda: request(base, token, "POST", "/_emdash/api/redirects", rule),
                        rule["source"], ok_codes=(409,))
    return "created" if result == "done" else result


def main():
    rules = build_rules(extras="--extras" in sys.argv, images="--images" in sys.argv)
    if "--list" in sys.argv:
        for r in rules:
            print(f"{r['source']}  ->  {r['destination']}")
        print(f"{len(rules)} rules")
        return

    base = os.environ.get("EMDASH_URL", "").rstrip("/")
    token = os.environ.get("EMDASH_TOKEN", "")
    if not base:
        sys.exit("Set EMDASH_URL first.")
    if "--check" in sys.argv:
        sys.exit(1 if check(base, rules) else 0)
    if not token:
        sys.exit("Set EMDASH_TOKEN first.")

    delay = float(os.environ.get("EMDASH_REDIRECT_DELAY", "3"))
    if "--reset" in sys.argv and delete_all(base, token, delay):
        sys.exit("Some deletes failed; not creating rules. Re-run with --reset to retry.")
    have = {item.get("source") for item in existing_redirects(base, token)}
    counts = {"created": 0, "exists": 0, "failed": 0}
    for r in rules:
        # A rule from an earlier run with or without the trailing slash covers it.
        if r["source"] in have or twin(r["source"]) in have:
            counts["exists"] += 1
            continue
        result = create(base, token, r)
        counts[result] += 1
        if result == "created":
            print(f"  ok {r['source']} -> {r['destination']}")
        time.sleep(delay)
    print(f"done: {counts['created']} created, {counts['exists']} already there, {counts['failed']} failed")
    sys.exit(1 if counts["failed"] else 0)


if __name__ == "__main__":
    main()
