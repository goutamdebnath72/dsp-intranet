import cv2, numpy as np, os, sys, json, glob
H=os.environ['HOME']; DIR=H+'/Desktop/MDs of DSP/'
files=sorted(glob.glob(DIR+'*.jpg'))
# [id, wall index (1-based), x0,y0,w] in 600x800 space (x5 in the 3000x4000 original), plus optional tilt degrees (counter-clockwise +)
WALL=[('sen',8,40,0,420),('neogi',1,85,14,430),('bell',2,130,0,420),('chatterjee',3,110,0,430),('banerjee',4,110,0,420),('wadhera',5,90,0,440),('tulpule',6,70,0,440),('paul',7,90,0,420),
('mitra',9,70,8,430),('mukherjee',10,80,36,430),('bhatia',11,85,30,420),('agrawal',12,115,28,420),('sharma',13,115,30,410),('sbsingh',14,90,26,440),('pandey',15,80,25,420),('bhattacharyya',16,105,32,430),
('roongta',17,100,35,430),('shyamsundar',18,100,35,430),('bajaj',19,85,38,420),('somdevdas',21,70,64,420),('dasgupta1',23,85,30,410),('prakash',25,90,48,410),('bpsingh',26,80,32,410),('dasgupta2',27,75,40,410),('verma',28,100,58,400),('kamlakar',24,100,40,420)]
REG=json.load(open('regions.json')) if os.path.exists('regions.json') else {}
TILT=json.load(open('tilt.json')) if os.path.exists('tilt.json') else {}
OW,OH=900,1200

def masked_blur(img, mask, sigma):
    m=mask.astype(np.float32)
    num=cv2.GaussianBlur(img*m[...,None],(0,0),sigma); den=cv2.GaussianBlur(m,(0,0),sigma)[...,None]
    return num/np.maximum(den,1e-3), den[...,0]

def face_box(bgr):
    return (225,255,150,180)   # the head is always in the middle of the 3:4 crops: a fixed, generous person area

def retouch(bgr, regions=(), name=''):
    h,w=bgr.shape[:2]
    bgr=cv2.fastNlMeansDenoisingColored(bgr,None,2,2,5,15)             # grain, moire, sensor noise
    lab=cv2.cvtColor(bgr,cv2.COLOR_BGR2LAB).astype(np.float32)
    sx=w/450.0
    # ---- what is the person: a face ellipse (generous) and skin colour; neither is ever touched by the backdrop clean-up
    fx,fy,fw,fh=face_box(bgr)
    person=np.zeros((h,w),np.uint8); cv2.ellipse(person,(int(fx*sx),int(fy*sx)),(int(fw*sx*1.25),int(fh*sx*1.55)),0,0,360,1,-1)
    hsv=cv2.cvtColor(bgr,cv2.COLOR_BGR2HSV)
    skin=((hsv[...,0]>=6)&(hsv[...,0]<=24)&(hsv[...,1]>30)&(hsv[...,1]<175)&(hsv[...,2]>70)).astype(np.uint8)
    skin=cv2.morphologyEx(skin,cv2.MORPH_OPEN,np.ones((7,7),np.uint8))
    person=cv2.dilate(person|skin,np.ones((31,31),np.uint8))
    # ---- the backdrop: pixels of the backdrop's own colour that are joined to the picture's border; its glare, stains and creases are smoothed away
    strips=np.concatenate([lab[:int(h*0.06),:int(w*0.14)].reshape(-1,3),lab[:int(h*0.06),-int(w*0.14):].reshape(-1,3),lab[int(h*0.3):int(h*0.55),:int(w*0.05)].reshape(-1,3),lab[int(h*0.3):int(h*0.55),-int(w*0.05):].reshape(-1,3)])
    med=np.median(strips,axis=0)
    dab=np.hypot(lab[...,1]-med[1],lab[...,2]-med[2]); dl=lab[...,0]-med[0]
    cand=((dab<24)&(dl>-32)&(dl<70)&(person==0)).astype(np.uint8)
    cand=cv2.morphologyEx(cand,cv2.MORPH_OPEN,np.ones((7,7),np.uint8))
    n,lbl,st,_=cv2.connectedComponentsWithStats(cand)
    bgm=np.zeros_like(cand)
    for i in range(1,n):
        x0,y0,ww,hh,a=st[i]
        touches= x0==0 or y0==0 or x0+ww>=w or y0+hh>=h
        if touches and a>h*w*0.01: bgm[lbl==i]=1
    core=cv2.erode(bgm,np.ones((25,25),np.uint8))
    smooth,den=masked_blur(lab,core,35)
    alpha=(cv2.GaussianBlur(core.astype(np.float32),(0,0),7)*np.clip(den,0,1))[...,None]
    lab=lab*(1-alpha)+smooth*alpha
    # ---- glare, stains and creases on clothes or backdrop that the rules cannot tell from the picture: pointed out by eye per photo (ellipses in a 450 x 600 frame), filled from what surrounds them
    for reg in regions:
        cx,cy,rx,ry=reg[:4]; kind=reg[4] if len(reg)>4 else 't'
        m=np.zeros((h,w),np.uint8); cv2.ellipse(m,(int(cx*sx),int(cy*sx)),(int(rx*sx),int(ry*sx)),0,0,360,1,-1)
        if kind=='s':
            tmp=cv2.cvtColor(np.clip(lab,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR); L=cv2.cvtColor(tmp,cv2.COLOR_BGR2LAB)[...,0]
            d=cv2.absdiff(L,cv2.medianBlur(L,int(15*sx)|1)); sp=((d>10)&(m>0)).astype(np.uint8); sp=cv2.dilate(sp,np.ones((int(5*sx),int(5*sx)),np.uint8))*255
            tmp=cv2.inpaint(tmp,sp,4,cv2.INPAINT_TELEA); lab=cv2.cvtColor(tmp,cv2.COLOR_BGR2LAB).astype(np.float32); continue
        hole=cv2.dilate(m,np.ones((int(9*sx),int(9*sx)),np.uint8))
        outside=(1-hole).astype(np.uint8)*(1-(cv2.dilate(person,np.ones((3,3),np.uint8))*0)).astype(np.uint8)
        fill,d2=masked_blur(lab,outside,26*sx)
        low=cv2.GaussianBlur(lab,(0,0),6*sx)                           # keep the fine detail (weave, edges), replace only the broad wash of light
        tone=lab-low+fill
        tone[...,1:]=lab[...,1:]*0.7+tone[...,1:]*0.3
        a2=np.clip(cv2.GaussianBlur(m.astype(np.float32),(0,0),12*sx)*1.8,0,1)[...,None]
        lab=lab*(1-a2)+tone*a2
        lab=np.clip(lab,0,255)
    out=cv2.cvtColor(np.clip(lab,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR)
    # ---- light and sharpness: lift the shadows a little, keep the face's own modelling
    lab=cv2.cvtColor(out,cv2.COLOR_BGR2LAB)
    cl=cv2.createCLAHE(clipLimit=1.1,tileGridSize=(4,4)); lab[...,0]=cl.apply(lab[...,0])
    out=cv2.cvtColor(lab,cv2.COLOR_LAB2BGR)
    blur=cv2.GaussianBlur(out,(0,0),1.4); out=cv2.addWeighted(out,1.7,blur,-0.7,0)
    return out, bgm*255, core*255

if __name__=='__main__':
    only=sys.argv[1:] 
    for (i,idx,x,y,w) in WALL:
        if only and i not in only: continue
        img=cv2.imread(files[idx-1]); 
        h=round(w*4/3)
        ang=TILT.get(i,0)
        if ang:
            M=cv2.getRotationMatrix2D((x*5+w*5/2+0, y*5+h*5/2),-ang,1.0); img=cv2.warpAffine(img,M,(img.shape[1],img.shape[0]),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
        crop=img[y*5:(y+h)*5, x*5:(x+w)*5]
        crop=cv2.resize(crop,(OW,OH),interpolation=cv2.INTER_AREA)
        out,bg,spk=retouch(crop,REG.get(i,()),i)
        cv2.imwrite(f'ret/{i}.png',out); cv2.imwrite(f'ret/{i}_before.jpg',crop)
        cv2.imwrite(f'ret/{i}_mask.png',np.hstack([bg,spk]))
        print(i, int(bg.sum()/255/1000))
