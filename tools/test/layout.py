"""Draws saved page states at a phone size without a browser (WeasyPrint). An approximation for spotting overlaps and cut-off text.  layout.py folder W H out.png [names]"""
import re,sys,os,math
from weasyprint import HTML
import pypdfium2 as pdfium
from PIL import Image
D,W,H,OUT=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]; names=sys.argv[5:] or sorted(f[:-5] for f in os.listdir(D) if f.endswith('.html')); R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
css=open(R+'/css/style.css').read()
def media(css):
    out='';i=0
    while True:
        k=css.find('@media',i)
        if k<0: return out+css[i:]
        out+=css[i:k]; b=css.index('{',k); q=css[k+6:b]; d=1;j=b+1
        while d: d+={'{':1,'}':-1}.get(css[j],0); j+=1
        ok=True
        for a,v in re.findall(r'\((max-width|min-width|max-height|min-height|orientation|prefers-reduced-motion)\s*:\s*([^)]+)\)',q):
            if a=='orientation': ok&=(v=='portrait')==(H>W)
            elif a.startswith('prefers'): ok=False
            else: n=float(v.replace('px','')); x=W if 'width' in a else H; ok&=(x<=n) if a.startswith('max') else (x>=n)
        if ok: out+=css[b+1:j-1]
        i=j
css=media(css); css=re.sub(r'env\([^,()]*,\s*([^()]*)\)',r'\1',css); V=dict(re.findall(r'(--[\w-]+):((?:[^;{}()]|\([^)]*\))+)[;}]',css[css.index(':root'):css.index('}',css.index(':root'))+1]))
for _ in range(3): css=re.sub(r'var\((--(?!c\b|a\b)[\w-]+)\)',lambda m:V.get(m[1],m[0]),css)
css=re.sub(r'(-?[\d.]+)(vmin|vw|vh)\b',lambda m:f"{float(m[1])*{'vw':W,'vh':H,'vmin':min(W,H)}[m[2]]/100:.2f}px",css); css=css.replace('0px)','0px)')
def fold(s):
    pat=re.compile(r'(calc|min|max|clamp)\(([^()%]*)\)')
    def f(m):
        e=m[2].replace('px','')
        try: v=eval(e if m[1]=='calc' else (f"sorted([{e}])[1]" if m[1]=='clamp' else f"{m[1]}({e})"),{}); return f"{v:.2f}px"
        except Exception: return '@@'+m[1]+'<<'+m[2]+'>>'
    p=None
    while p!=s: p=s; s=pat.sub(f,s)
    return s.replace('@@','').replace('<<','(').replace('>>',')')
css=fold(css); css=css.replace('position:fixed','position:absolute').replace('100%;height:100%;display:block',f'{W}px;height:{H}px;display:block'); css=re.sub(r'min\(([\d.]+)px, ?100%\)|min\(([\d.]+)px,100%\)',lambda m:f"{min(float(m[1] or m[2]),W-36)}px",css); css=css.replace('url(../','url('+'file://'+R+'/')
extra=f'@page{{size:{W}px {H}px;margin:0}} html,body{{width:{W}px;height:{H}px;overflow:hidden}} body{{position:relative}} .screen,#hud{{width:{W}px;height:{H}px;overflow:hidden}} button{{text-align:center;white-space:normal}} .veh,.mc,#objBtn{{text-align:left}} input[type=range]{{background:#ffc428;height:6px!important;border-radius:3px}} button{{display:block}} .ic,.act.x{{display:grid}} #bSend{{display:grid}} .veh{{display:grid}} .mc{{display:flex}} #objBtn{{display:flex}} .btn,.act,#hintX{{display:flex;align-items:center;justify-content:center}}'
ims=[]
for n in names:
    h=open(f'{D}/{n}.html').read(); h=re.sub(r'<script.*?</script>|<link[^>]*>|<canvas.*?</canvas>','',h,flags=re.S); h=re.sub(r'<(/?)button',r'<\1div data-b=1',h); h=h.replace('<div data-b=1','<div data-b=1',)
    h=re.sub(r'</div data-b=1>','</div>',h); c=re.sub(r'(?<![\w#.-])button(?=[ :{,.])','[data-b]',css+extra); shown=re.findall(r'id="(\w+)" class="screen[^"]*show',h)
    for s in re.findall(r'id="(\w+)" class="screen',h):
        if s not in shown: h=re.sub(rf'id="{s}" class="screen',f'hidden id="{s}" class="screen',h)
    h=h.replace('</head>',f'<style>{c}</style></head>').replace('<body','<body style="background:url(file://'+os.path.abspath(f'{D}/{n}.jpg')+f') 0 0/{W}px {H}px no-repeat"')
    pdf=HTML(string=h,base_url='file://'+R+'/').write_pdf(); p=pdfium.PdfDocument(pdf); ims.append(p[0].render(scale=96/72*float(os.environ.get('Z','1'))).to_pil()); print(n,len(p),'page(s)')
cols=max(1,int(os.environ.get('COLS',2 if W>H else 4))); w,hh=ims[0].size; S=Image.new('RGB',(cols*(w+12),((len(ims)+cols-1)//cols)*(hh+12)),(255,0,255))
for i,m in enumerate(ims): S.paste(m,(i%cols*(w+12),i//cols*(hh+12)))
S.save(OUT)
