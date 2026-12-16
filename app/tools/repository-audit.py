#!/usr/bin/env python3
"""Read-only Git inventory. Labels are triage, never automatic deletion decisions."""
import collections, json, os, pathlib, re, subprocess

def git(*args):
    return subprocess.check_output(["git", *args]).decode("utf-8", "replace").strip()
base = os.environ["AUDIT_BASE"]
head = os.environ["AUDIT_HEAD"]
assert git("rev-parse", head) == head
commits = git("rev-list", "--reverse", "--topo-order", f"{base}..{head}").splitlines()
net = set(git("diff", "--name-only", base, head).splitlines())
tree = {}
for row in git("ls-tree", "-r", head).splitlines():
    meta, path = row.split("\t", 1)
    tree[path] = meta.split()[-1]
report = {"base": base, "head": head, "commits": [], "netPaths": sorted(net), "candidates": [], "trackedIgnored": [], "duplicates": []}
def kind(paths, subject):
    if len(paths) == 0: return "history-only"
    if all(p.startswith(("docs/", ".github/")) or p.endswith(".md") for p in paths): return "docs-ci"
    if all(p.startswith(("assets/", "masterplan/", "app/public/")) for p in paths): return "media-data"
    if all("/tests/" in p or p.startswith("app/tools/") for p in paths): return "tests-tooling"
    if any(p.startswith("services/state-api/") for p in paths): return "api-data"
    if any(p.startswith("app/src/") for p in paths): return "application"
    return "mixed"
print(f"AUDIT BASE={base} HEAD={head} COMMITS={len(commits)} NET_PATHS={len(net)} TRACKED={len(tree)}")
categories = collections.Counter()
for commit in commits:
    parents = git("show", "-s", "--format=%P", commit).split()
    subject = git("show", "-s", "--format=%s", commit)
    touched = git("diff", "--name-only", parents[0], commit).splitlines() if parents else []
    surviving = sorted(set(touched)&net)
    label = "merge-history" if len(parents)>1 else kind(touched,subject)
    # History-only is relative to the current tree. It does not imply a commit must be removed.
    disposition = "HISTORY_ONLY" if not surviving else ("MERGE_KEEP" if len(parents)>1 else "REVIEW_CURRENT_TREE")
    categories[label] += 1
    item = {"sha":commit,"subject":subject,"category":label,"paths":touched,"netPaths":surviving,"disposition":disposition}
    report["commits"].append(item)
    print("COMMIT",commit[:10],label,disposition,f"{len(surviving)}/{len(touched)}",subject)
print("CATEGORIES",json.dumps(categories,sort_keys=True))
print("NET_PATH_GROUPS",json.dumps(collections.Counter("/".join(p.split("/")[:3]) for p in net),sort_keys=True))
# Inspect the frozen tree, not the temporary audit branch. LFS pointers are enough for exact-blob duplicate checks.
groups = collections.defaultdict(list)
for path, oid in tree.items(): groups[oid].append(path)
dups = [paths for paths in groups.values() if len(paths)>1 and any(p in net for p in paths)]
report["duplicates"] = dups
print("DUPLICATE_GROUPS",len(dups))
for paths in dups[:35]:
    print("DUPLICATE_CANDIDATE",json.dumps(paths[:8],ensure_ascii=False))
# Check ignored tracked paths and obvious scratch files. Never delete asset or generated directories solely by filename.
ignored = git("ls-files", "-ci", "--exclude-standard").splitlines()
report["trackedIgnored"] = [p for p in ignored if p in tree]
print("TRACKED_IGNORED",json.dumps(report["trackedIgnored"],ensure_ascii=False))
scratch = [p for p in tree if re.search(r"(^|/)(?:\.DS_Store|Thumbs\.db|[^/]+\.(?:bak|backup|tmp|log|zip)|[^/]+\.source-backup\.pdf|[^/]+\.tmp\.pdf)$",p,re.I)]
print("SCRATCH_CANDIDATES",json.dumps(scratch,ensure_ascii=False))
# Scan all textual tracked blobs, including manifests, docs, tools and styles. Larger or binary files are left unmodified.
texts={}
skipped=[]
for p in tree:
    path=pathlib.Path(p)
    if not path.is_file(): continue
    try:
        if path.stat().st_size>12*1024*1024: skipped.append(p); continue
        content=path.read_bytes()
        if b"\x00" in content[:4096]: continue
        text=content.decode("utf-8",errors="strict")
        if text.startswith("version https://git-lfs.github.com/spec/v1"): continue
        texts[p]=text
    except (UnicodeDecodeError,OSError): continue
print("TEXT_SCAN",len(texts),"LARGE_SKIPPED",len(skipped))
dynamic=[]
for p,content in texts.items():
    if p.startswith(("app/src/","app/tools/","services/")) and re.search(r"import\.meta\.glob|require\.context|import\(\s*[^\"'\x60]",content):
        dynamic.append(p)
print("DYNAMIC_LOADERS",json.dumps(dynamic,ensure_ascii=False))
for p, source in texts.items():
    if not p.startswith("app/src/") or not p.endswith((".jsx",".js",".tsx",".ts",".css")): continue
    path=pathlib.PurePosixPath(p); stem=path.stem
    if stem.lower() in {"index","main","app","style","styles","types","utils","constants","config","globals","global"}: continue
    siblings={q for q in texts if str(pathlib.PurePosixPath(q).with_suffix(""))==str(path.with_suffix(""))}
    if p.endswith(".css") and any(q.endswith((".jsx",".js",".tsx",".ts")) for q in siblings): continue
    # Search exact filename stem, exported named symbols and CSS class names across all sources,
    # not just the changed path list. Documentation references are reported separately.
    symbols={stem}
    for q in siblings:
        content=texts[q]
        symbols.update(re.findall(r"\bexport\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)",content))
        if q.endswith(".css"): symbols.update(re.findall(r"\.([A-Za-z_][\w-]{4,})\b",content))
    symbols={x for x in symbols if len(x)>3}
    if not symbols: continue
    refs=[]; docs=[]
    needle=re.compile("|".join(re.escape(x) for x in sorted(symbols,key=len,reverse=True)))
    for q, content in texts.items():
        if q in siblings: continue
        if needle.search(content):
            if q.endswith(".md") or q.startswith("docs/"): docs.append(q)
            else: refs.append(q)
            if len(refs)>1: break
    if refs: continue
    item={"files":sorted(siblings),"symbols":sorted(symbols),"docRefs":docs,"netChanged":bool(siblings&net)}
    report["candidates"].append(item)
    print("UNREFERENCED_CANDIDATE",json.dumps(item,ensure_ascii=False))
print("CANDIDATE_COUNT",len(report["candidates"]))
pathlib.Path(os.environ["RUNNER_TEMP"],"plotflow-repo-audit.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
