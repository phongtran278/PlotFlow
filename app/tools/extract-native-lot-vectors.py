"""Extract closed yellow lot fills from the canonical PDF, normalized to page coordinates."""
import hashlib, json, math, sys
from pathlib import Path
import fitz

source = Path(sys.argv[1])
target = Path(sys.argv[2])
expected = "1a7f0462b384321487c8eaafc45e66853e797a4a5bb3198f633cb8d4d5ee1dfa"
if hashlib.sha256(source.read_bytes()).hexdigest() != expected:
    raise SystemExit("Unexpected canonical masterplan PDF hash")
doc = fitz.open(source)
page = doc[0]
scale = 10000000
def area(v):
    return abs(sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(v,v[1:]+v[:1]))/2)
polys=[]
for d in page.get_drawings():
    f=d['fill']; r=d['rect']; items=d['items']
    if not f or min(f[0],f[1])<.8 or min(f[0],f[1])-f[2]<.15 or not(1<r.width<55 and 1<r.height<55):
        continue
    if not all(i[0]=='l' for i in items) or not 3<=len(items)<=12:
        continue
    v=[tuple(i[1]) for i in items]
    if any(math.dist(tuple(i[2]),tuple(j[1]))>.03 for i,j in zip(items,items[1:]+items[:1])) or not 2<area(v)<1000:
        continue
    polys.append([n for x,y in v for n in (round(x/page.rect.width*scale),round(y/page.rect.height*scale))])
target.write_text(json.dumps({"pdfSha256":expected,"scale":scale,"polygons":polys},separators=(',',':')))
print("Extracted",len(polys),"closed candidates;",target.stat().st_size,"bytes")
