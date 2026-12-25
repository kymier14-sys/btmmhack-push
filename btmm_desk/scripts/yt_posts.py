#!/usr/bin/env python3
"""Collect the public YouTube posts of @BTMMHACK (past trade screenshots).

Reads the public posts tab, follows continuation tokens, saves post text,
published label, image URLs and downloads the images. No login, read-only.
Outputs: out/yt/posts.json, out/yt/images/*.jpg
"""
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
YT = ROOT / "out" / "yt"
IMG = YT / "images"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
CHANNEL = "https://www.youtube.com/@BTMMHACK/posts"


def get(url, data=None, headers=None):
    h = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9"}
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, data=data, headers=h)
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read()


def walk_posts(o, out):
    if isinstance(o, dict):
        if "backstagePostRenderer" in o:
            out.append(o["backstagePostRenderer"])
        for v in o.values():
            walk_posts(v, out)
    elif isinstance(o, list):
        for v in o:
            walk_posts(v, out)


def next_token(o):
    """First continuation token inside the posts section of a browse response."""
    toks = []
    def w(x):
        if isinstance(x, dict):
            if "continuationCommand" in x and x["continuationCommand"].get("token"):
                toks.append(x["continuationCommand"]["token"])
            for v in x.values():
                w(v)
        elif isinstance(x, list):
            for v in x:
                w(v)
    w(o)
    return toks[0] if toks else None


def post_images(p):
    imgs = []
    att = p.get("backstageAttachment", {})
    if "backstageImageRenderer" in att:
        th = att["backstageImageRenderer"].get("image", {}).get("thumbnails", [])
        if th:
            imgs.append(th[-1]["url"])
    if "postMultiImageRenderer" in att:
        for im in att["postMultiImageRenderer"].get("images", []):
            th = im.get("backstageImageRenderer", {}).get("image", {}).get("thumbnails", [])
            if th:
                imgs.append(th[-1]["url"])
    return imgs


def jsonable(obj):
    """Posts renderers contain only dicts/lists/strings; keep as-is."""
    return obj


def main():
    YT.mkdir(parents=True, exist_ok=True)
    IMG.mkdir(parents=True, exist_ok=True)
    page = get(CHANNEL).decode("utf-8", "replace")
    m = re.search(r"var ytInitialData\s*=\s*(\{.*?\});</script>", page, re.S)
    cm = re.search(r"ytcfg\.set\((\{.*?\})\);", page, re.S)
    if not m or not cm:
        raise SystemExit("cannot parse YouTube page")
    initial = json.loads(m.group(1))
    cfg = json.loads(cm.group(1))
    key = cfg["INNERTUBE_API_KEY"]
    ctx = cfg["INNERTUBE_CONTEXT"]

    posts = []
    seen = set()

    def add(obj):
        ps = []
        walk_posts(obj, ps)
        for p in ps:
            pid = p.get("postId")
            if not pid or pid in seen:
                continue
            seen.add(pid)
            txt = "".join(r.get("text", "") for r in p.get("contentText", {}).get("runs", []))
            pub = "".join(r.get("text", "") for r in p.get("publishedTimeText", {}).get("runs", []))
            posts.append({"postId": pid, "url": f"https://www.youtube.com/post/{pid}", "published": pub,
                          "text": txt, "images": post_images(p)})

    add(initial)
    tok = next_token(initial)
    pages = 1
    while tok and pages < 40:
        body = json.dumps({"context": ctx, "continuation": tok}).encode()
        raw = get(f"https://www.youtube.com/youtubei/v1/browse?key={key}&prettyPrint=false", data=body,
                  headers={"Content-Type": "application/json"})
        resp = json.loads(raw)
        before = len(posts)
        add(resp)
        pages += 1
        print(f"page {pages}: +{len(posts) - before} posts (total {len(posts)})")
        tok = next_token(resp) if len(posts) > before else None

    # download images (original size if possible)
    n_img = 0
    for p in posts:
        local = []
        for j, u in enumerate(p["images"]):
            orig = re.sub(r"=s\d+.*$", "=s0", u)
            name = f"{p['postId']}_{j + 1}.jpg"
            dst = IMG / name
            if not dst.exists():
                ok = False
                for cand in (orig, u):
                    try:
                        b = get(cand)
                        dst.write_bytes(b)
                        ok = True
                        break
                    except Exception as e:  # noqa: BLE001
                        print("  image fail", name, type(e).__name__, str(e)[:80])
                if not ok:
                    continue
            local.append(str(dst.relative_to(ROOT)))
            n_img += 1
        p["local_images"] = local

    out = {"fetched": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "channel": CHANNEL,
           "page": "https://www.youtube.com/@BTMMHACK/posts", "posts": posts}
    (YT / "posts.json").write_text(json.dumps(out, indent=1) + "\n")
    print(f"posts={len(posts)} images={n_img} pages={pages}")


if __name__ == "__main__":
    sys.exit(main())
