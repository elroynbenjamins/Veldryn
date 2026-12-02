#!/usr/bin/env python3
"""Offline review candidate only: local pose deformation of Aetherion' original art.
Requires Pillow. Writes a separate atlas and comparison; never replaces live assets.
Run from repo root: python tools/review-aetherion-motion.py --out /tmp/aetherion-review
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageOps

W,H,N,COLS=112,159,48,8
SOURCE=Path("apps/mobile/assets/ascendant/celestial/aetherion_smooth_pose_atlas.webp")
PAD=3

def smooth(x):
    x=max(0.0,min(1.0,x))
    return x*x*(3-2*x)

def bell(t,a,b,c):
    if not a<t<c:
        return 0.0
    return smooth((t-a)/(b-a)) if t<b else smooth((c-t)/(c-b))

def mask(x,y,cx,cy,rx,ry):
    return smooth(1-((x-cx)/rx)**2-((y-cy)/ry)**2)

def pose(t):
    # Stag attention, antler follow-through, mane and tail sweep.
    return (bell(t,.02,.23,.70),bell(t,.06,.33,.79),
            bell(t,.10,.41,.83),bell(t,.16,.46,.91))

def displacement(x,y,p):
    head,antler,mane,tail=p
    # Coordinates calibrated to the original left-facing stag's padded cell.
    # The legs, hooves and platform at y>=108 remain exactly stationary.
    upper=1-smooth((y-86)/22)
    neck=mask(x,y,30,57,33,43)*upper
    crown=mask(x,y,34,21,34,38)*upper
    mane_mask=mask(x,y,29,76,23,31)*upper
    tail_mask=mask(x,y,89,82,30,24)*upper
    # Head nod and small pivot toward the viewer; crown follows the head.
    angle=.13*head
    vx,vy=x-37,y-76
    dx=neck*((math.cos(angle)-1)*vx-math.sin(angle)*vy+2.0*head)
    dy=neck*(math.sin(angle)*vx+(math.cos(angle)-1)*vy+2.0*head)
    dx+=crown*(5.2*head+1.6*antler)
    dy+=crown*(3.0*head+1.8*antler)
    dx+=mane_mask*(-2.2*mane)-tail_mask*3.4*tail
    dy+=mane_mask*2.7*mane-tail_mask*5.7*tail
    return dx,dy

def check_field():
    minimum=1.0
    for i in range(N):
        p=pose(i/N)
        for y in range(0,H,4):
            for x in range(0,W,4):
                dx,dy=displacement(x,y,p)
                if y>=108 and (abs(dx)>1e-8 or abs(dy)>1e-8):
                    raise ValueError("Ground anchor moved")
                ax,ay=displacement(x+.1,y,p)
                bx,by=displacement(x,y+.1,p)
                jac=(1+(ax-dx)/.1)*(1+(by-dy)/.1)-(bx-dx)*(ay-dy)/.01
                minimum=min(minimum,jac)
    if minimum<=.15:
        raise ValueError(f"Unsafe deformation field: {minimum}")
    return minimum

def source_xy(x,y,p):
    sx,sy=x,y
    for _ in range(16):
        dx,dy=displacement(sx,sy,p)
        sx,sy=x-dx,y-dy
    return sx,sy

def warp(base,p):
    mesh=[]
    for y in range(0,H,4):
        for x in range(0,W,4):
            x1,y1=min(W,x+4),min(H,y+4)
            quad=tuple(q for pt in [(x,y),(x,y1),(x1,y1),(x1,y)] for q in source_xy(*pt,p))
            mesh.append(((x,y,x1,y1),quad))
    return base.transform((W,H),Image.Transform.MESH,mesh,resample=Image.Resampling.BICUBIC)

def base_pose(source):
    raw=source.crop((0,0,W,H)).convert("RGBA")
    crop=raw.crop(raw.getchannel("A").getbbox())
    crop.thumbnail((104,149),Image.Resampling.LANCZOS)
    base=Image.new("RGBA",(W,H))
    base.alpha_composite(crop,((W-crop.width)//2,154-crop.height))
    return base

def visible(frame):
    # Actual Celestial matching-pet design box, 70 x 99.
    fit=ImageOps.contain(frame,(70,99),Image.Resampling.LANCZOS)
    card=Image.new("RGBA",(70,99),(20,18,35,255))
    card.alpha_composite(fit,((70-fit.width)//2,(99-fit.height)//2))
    return card.convert("RGB")

def alpha_distance(a,b):
    aa=a.getchannel("A").point(lambda x:255 if x>=128 else 0)
    bb=b.getchannel("A").point(lambda x:255 if x>=128 else 0)
    return ImageChops.difference(aa,bb).histogram()[255]

def native_distance(a,b):
    diff=ImageChops.difference(visible(a),visible(b)).convert("L")
    return sum(diff.histogram()[24:])

def assemble(frames):
    atlas=Image.new("RGBA",(W*COLS,H*(N//COLS)))
    for i,frame in enumerate(frames):
        atlas.paste(frame,((i%COLS)*W,(i//COLS)*H))
    return atlas

def validate_frames(frames):
    bounds=[]
    for i,frame in enumerate(frames):
        bound=frame.getchannel("A").getbbox()
        if not bound or not (bound[0]>=PAD and bound[1]>=PAD and bound[2]<=W-PAD and bound[3]<=H-PAD):
            raise ValueError(f"Frame {i}: alpha outside safe cell: {bound}")
        bounds.append(bound)
    return bounds

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--source",type=Path,default=SOURCE)
    parser.add_argument("--out",type=Path,required=True)
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    source=Image.open(args.source).convert("RGBA")
    if source.size!=(W*COLS,H*(N//COLS)):
        raise ValueError(f"Unexpected original atlas dimensions {source.size}")
    original=[source.crop(((i%COLS)*W,(i//COLS)*H,(i%COLS+1)*W,(i//COLS+1)*H)) for i in range(N)]
    minimum_jacobian=check_field()
    base=base_pose(source)
    frames=[warp(base,pose(i/N)) for i in range(N)]
    # Pillow's RGBA interpolation can round even identity-mapped pixels.
    # Copy the stationary zone from the source rather than resampling it.
    for frame in frames:
        frame.paste(base.crop((0,112,W,H)),(0,112))
    bounds=validate_frames(frames)
    fixed=base.crop((0,112,W,H)).tobytes()
    if any(f.crop((0,112,W,H)).tobytes()!=fixed for f in frames):
        raise ValueError("Platform/foot zone changed before encoding")
    atlas=assemble(frames)
    target=args.out/"aetherion_pose_candidate.webp"
    budget=math.ceil(args.source.stat().st_size*1.10)
    for quality in (94,92,90,88):
        atlas.save(target,format="WEBP",quality=quality,method=6,alpha_quality=100)
        if target.stat().st_size<=budget:
            break
    decoded=Image.open(target).convert("RGBA")
    decoded_frames=[decoded.crop(((i%COLS)*W,(i//COLS)*H,(i%COLS+1)*W,(i//COLS+1)*H)) for i in range(N)]
    decoded_bounds=validate_frames(decoded_frames)
    unique=len({hashlib.sha256(f.tobytes()).hexdigest() for f in decoded_frames})
    candidate_motion=[native_distance(decoded_frames[0],f) for f in decoded_frames]
    original_motion=[native_distance(original[0],f) for f in original]
    seam=native_distance(decoded_frames[-1],decoded_frames[0])
    peak=max(candidate_motion)
    # Side-by-side native-scale comparison: never count base rescaling as motion.
    comparison=[]
    for old,new in zip(original,decoded_frames):
        panel=Image.new("RGB",(148,119),(20,13,22))
        panel.paste(visible(old),(2,17));panel.paste(visible(new),(76,17))
        draw=ImageDraw.Draw(panel);draw.text((3,2),"CURRENT",fill="white");draw.text((77,2),"CANDIDATE",fill="white")
        comparison.append(panel.resize((444,357),Image.Resampling.NEAREST))
    comparison[0].save(args.out/"aetherion_comparison.webp",save_all=True,append_images=comparison[1:],duration=83,loop=0,lossless=True)
    keyframes=Image.new("RGB",(444,357*4),(20,13,22))
    for j,i in enumerate((0,11,16,22)):
        keyframes.paste(comparison[i],(0,j*357))
    keyframes.save(args.out/"aetherion_keyframes.png")
    report={"original_bytes":args.source.stat().st_size,"candidate_bytes":target.stat().st_size,
      "budget_bytes":budget,"webp_quality":quality,"frames":N,"fps":12,"width":decoded.width,"height":decoded.height,
      "unique_decoded_frames":unique,"decoded_alpha_bounds":decoded_bounds,"max_native_changed_pixels":peak,
      "original_max_native_changed_pixels":max(original_motion),"loop_seam_changed_pixels":seam,
      "max_silhouette_changed_pixels":max(alpha_distance(decoded_frames[0],f) for f in decoded_frames),
      "sha256":hashlib.sha256(target.read_bytes()).hexdigest(),"minimum_sampled_jacobian":minimum_jacobian,"review_only":True}
    (args.out/"aetherion_report.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))
    if target.stat().st_size>budget or unique<32 or peak<max(35,max(original_motion)*1.25) or seam>max(12,peak*.25):
        raise SystemExit("Candidate did not meet preliminary asset budget, motion or seam gate; review artifacts before revising.")
    print("Preliminary technical gate passed; visual approval and device QA still required.")

if __name__=="__main__":
    main()
