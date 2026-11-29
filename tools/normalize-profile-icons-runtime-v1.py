#!/usr/bin/env python3
"""One-time, deterministic profile-art migration. Preserve every registry ID.
Original artwork is retained; no shared source image is overwritten.
"""
import hashlib
import importlib.util
import json
import re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MOBILE = ROOT / "apps/mobile"
OUT = MOBILE / "assets/profile-icons-normalized-v1"
REPORT = ROOT / "docs/profile-icon-normalization-v1.json"
SPEC = importlib.util.spec_from_file_location("review", ROOT / "tools/review-profile-icon-catalogue.py")
review = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(review)
CANVAS, SPAN = 512, 470

def bounds(image):
    return image.getchannel("A").point(lambda x: 255 if x >= 16 else 0).getbbox()

def fit(original):
    b = bounds(original)
    if not b:
        raise ValueError("Empty profile artwork")
    l,t,r,d = b
    scale = SPAN / max(r-l,d-t)
    fringe = min(2, int(18 / scale))
    crop = original.crop((max(0,l-fringe),max(0,t-fringe),
                          min(original.width,r+fringe),min(original.height,d+fringe)))
    size = tuple(max(1, round(n*scale)) for n in crop.size)
    if max(size) > CANVAS:
        raise ValueError("Artwork exceeds safe canvas")
    im = crop.resize(size,Image.Resampling.NEAREST if scale >= 1 else Image.Resampling.LANCZOS)
    candidate = Image.new("RGBA",(CANVAS,CANVAS))
    candidate.paste(im,((CANVAS-size[0])//2,(CANVAS-size[1])//2))
    q = bounds(candidate)
    if not q or not 455 <= max(q[2]-q[0],q[3]-q[1]) <= 480:
        raise ValueError(f"Unexpected normalized silhouette: {q}")
    if min(q[0],q[1],CANVAS-q[2],CANVAS-q[3]) < 12:
        raise ValueError(f"Unsafe visible edge: {q}")
    return candidate,b,q

def save(image,path):
    image.save(path,"WEBP",lossless=True,method=6,exact=True)
    with Image.open(path) as check:
        if check.convert("RGBA").tobytes() != image.tobytes():
            raise ValueError(f"Lossless verification failed: {path}")

def main():
    if OUT.exists() or REPORT.exists():
        raise ValueError("Migration already applied; do not normalize twice")
    rows=review.inventory()
    if len(rows) < 49:
        raise ValueError("Incomplete icon registry")
    results=[]
    atlas=Image.new("RGBA",(4*CANVAS,2*CANVAS))
    cells=set()
    replacements={}
    names=set()
    for icon_id,path,cell in rows:
        original=review.open_source(path,cell)
        candidate,b,q=fit(original)
        if cell is not None:
            if cell in cells:
                raise ValueError("Duplicate atlas cell")
            cells.add(cell)
            atlas.paste(candidate,(cell[0]*CANVAS,cell[1]*CANVAS))
            name="standard-set-portraits-atlas.webp"
        else:
            name=re.sub(r"[^a-zA-Z0-9_-]+","__",icon_id)+".webp"
            if name in names:
                raise ValueError("Duplicate filename")
            names.add(name)
        relative="../../assets/"+path.relative_to(MOBILE/"assets").as_posix()
        replacement="../../assets/profile-icons-normalized-v1/"+name
        if relative in replacements and replacements[relative] != replacement:
            raise ValueError("Source shared by different identities")
        replacements[relative]=replacement
        results.append((icon_id,path,cell,original,candidate,b,q,name))
    if cells != {(x,y) for x in range(4) for y in range(2)}:
        raise ValueError("Incomplete standard portrait atlas")
    # Change only exact require strings in the two profile registries.
    registry_changes={}
    found=set()
    for registry in review.REGISTRIES:
        p=MOBILE/registry
        source=p.read_text()
        for old,new in replacements.items():
            token="require('"+old+"')"
            if token in source:
                found.add(old)
                source=source.replace(token,"require('"+new+"')")
        registry_changes[p]=source
    if found != set(replacements):
        raise ValueError("Some profile artwork paths are not wired")
    social=MOBILE/"src/components/SocialIdentity.tsx"
    source=social.read_text()
    start=source.index("// These three starter portraits")
    end=source.index("/** Use the selected public icon",start)
    source=source[:start]+source[end:]
    start=source.index(" const artworkScale=")
    end=source.index("\n}",start)
    source=source[:start]+""" return <View accessibilityLabel={tr('{name} identity icon',{name})} style={[s.avatar,{width:size,height:size,borderRadius:Math.max(radii.sm,Math.round(size*.24))}]}>{atlas?<ProfileIcon id={iconId} classId={classId??'IRONWARDEN'} size={viewportSize}/>:<Image accessible={false} source={source} resizeMode="contain" style={{width:viewportSize,height:viewportSize}}/>}</View>;"""+source[end:]
    OUT.mkdir()
    report=[]
    for icon_id,path,cell,original,candidate,b,q,name in results:
        if cell is None:
            save(candidate,OUT/name)
        report.append({"id":icon_id,"original_source":str(path.relative_to(ROOT)),
                       "original_source_sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
                       "original_pixels":list(original.size),"original_bounds":list(b),
                       "original_visible_span":round(max(b[2]-b[0],b[3]-b[1])/max(original.size),4),
                       "runtime_asset":name,"atlas_cell":cell,"normalized_bounds":list(q),
                       "normalized_visible_span":round(max(q[2]-q[0],q[3]-q[1])/CANVAS,4),
                       "redraw_priority":min(original.size)<256,
                       "native_resolution_below_target":min(original.size)<512})
    save(atlas,OUT/"standard-set-portraits-atlas.webp")
    for p,value in registry_changes.items():
        p.write_text(value)
    social.write_text(source)
    for row in report:
        row["runtime_asset_sha256"]=hashlib.sha256((OUT/row["runtime_asset"]).read_bytes()).hexdigest()
    REPORT.write_text(json.dumps({"count":len(report),"canvas":CANVAS,"target_span":SPAN,
                                  "artwork_redrawn":False,"icons":report},indent=2)+"\n")
    # Re-enumerate the actual runtime registries and independently check every cell.
    runtime=review.inventory()
    assert [r[0] for r in runtime]==[r["id"] for r in report]
    for icon_id,path,cell in runtime:
        assert path.parent==OUT
        im=review.open_source(path,cell)
        assert im.size==(CANVAS,CANVAS)
        q=bounds(im)
        assert q and 455<=max(q[2]-q[0],q[3]-q[1])<=480
        assert min(q[0],q[1],CANVAS-q[2],CANVAS-q[3])>=12
    print(f"Verified {len(runtime)} runtime icons; {len(list(OUT.glob('*.webp')))} assets; "
          f"{sum(x['redraw_priority'] for x in report)} low-resolution redraw priorities")

if __name__=="__main__":
    main()
