#!/usr/bin/env python3
"""Offline review candidate only: local pose deformation of Nhal'Zuun' original art.
Requires Pillow. Writes a separate atlas and comparison; never replaces live assets.
Run from repo root: python tools/review-nhalzuun-motion.py --out /tmp/nhalzuun-review
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageOps

W,H,N,COLS=112,128,36,6
SOURCE=Path("apps/mobile/assets/ascendant/abyssal/nhalzuun_idle_atlas.webp")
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
    return (bell(t,.01,.23,.62),bell(t,.06,.33,.72),
            bell(t,.12,.43,.84),bell(t,.19,.53,.94))

def displacement(x,y,p):
    # Serpentine water motion: left-facing head, right dorsal fins and lower tail.
    head,fin,coil,tail=p
    hm=mask(x,y,29,34,25,26)
    fm=mask(x,y,83,43,29,32)
    cm=mask(x,y,46,74,31,30)
    tm=mask(x,y,66,100,35,25)
    dx=-3.5*head*hm+6.2*fin*fm+3.1*coil*cm-6.7*tail*tm
    dy=-3.1*head*hm-5.8*fin*fm+2.3*coil*cm+4.0*tail*tm
    return dx,dy

def check_field():
    minimum=1.0
    for i in range(N):
        p=pose(i/N)
        for y in range(0,H,4):
            for x in range(0,W,4):
                dx,dy=displacement(x,y,p)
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
    crop.thumbnail((98,112),Image.Resampling.LANCZOS)
    base=Image.new("RGBA",(W,H))
    base.alpha_composite(crop,((W-crop.width)//2,(H-crop.height)//2))
    return base

def visible(frame):
    # Actual matching-pet design box, 76 x 86.
    fit=ImageOps.contain(frame,(76,86),Image.Resampling.LANCZOS)
    card=Image.new("RGBA",(76,86),(20,18,35,255))
    card.alpha_composite(fit,((76-fit.width)//2,(86-fit.height)//2))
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
    bounds=validate_frames(frames)
    atlas=assemble(frames)
    target=args.out/"nhalzuun_pose_candidate.webp"
    budget=math.ceil(args.source.stat().st_size*1.10)
    for quality in (94,92,90,88,86,84,82,80):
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
        panel=Image.new("RGB",(160,105),(20,13,22))
        panel.paste(visible(old),(2,17));panel.paste(visible(new),(82,17))
        draw=ImageDraw.Draw(panel);draw.text((3,2),"CURRENT",fill="white");draw.text((83,2),"CANDIDATE",fill="white")
        comparison.append(panel.resize((480,315),Image.Resampling.NEAREST))
    comparison[0].save(args.out/"nhalzuun_comparison.webp",save_all=True,append_images=comparison[1:],duration=83,loop=0,lossless=True)
    keyframes=Image.new("RGB",(480,315*4),(20,13,22))
    for j,i in enumerate((0,9,15,20)):
        keyframes.paste(comparison[i],(0,j*315))
    keyframes.save(args.out/"nhalzuun_keyframes.png")
    report={"original_bytes":args.source.stat().st_size,"candidate_bytes":target.stat().st_size,
      "budget_bytes":budget,"webp_quality":quality,"frames":N,"fps":12,"width":decoded.width,"height":decoded.height,
      "unique_decoded_frames":unique,"decoded_alpha_bounds":decoded_bounds,"max_native_changed_pixels":peak,
      "original_max_native_changed_pixels":max(original_motion),"loop_seam_changed_pixels":seam,
      "max_silhouette_changed_pixels":max(alpha_distance(decoded_frames[0],f) for f in decoded_frames),
      "sha256":hashlib.sha256(target.read_bytes()).hexdigest(),"minimum_sampled_jacobian":minimum_jacobian,"review_only":True}
    (args.out/"nhalzuun_report.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))
    if target.stat().st_size>budget or unique<24 or peak<max(35,max(original_motion)*1.25) or seam>max(12,peak*.25):
        raise SystemExit("Candidate did not meet preliminary asset budget, motion or seam gate; review artifacts before revising.")
    print("Preliminary technical gate passed; visual approval and device QA still required.")

if __name__=="__main__":
    main()
