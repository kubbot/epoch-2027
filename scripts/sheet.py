import sys, os, glob
from PIL import Image, ImageDraw
label = sys.argv[1]
pattern = sys.argv[2] if len(sys.argv) > 2 else None
files = sorted(glob.glob(f'/Users/cubxxw/data/ember-2027/.shots/{label}_*.png'), key=lambda p: float(os.path.basename(p).rsplit('_',1)[1][:-4]))
cols = 5
w, h = 234, 507
rows = (len(files)+cols-1)//cols
sheet = Image.new('RGB', (cols*w, rows*(h+22)), (8,8,8))
d = ImageDraw.Draw(sheet)
for i,f in enumerate(files):
    im = Image.open(f).convert('RGB').resize((w,h), Image.LANCZOS)
    x = (i%cols)*w; y = (i//cols)*(h+22)
    sheet.paste(im, (x,y+22))
    d.text((x+8,y+4), os.path.basename(f).rsplit('_',1)[1][:-4], fill=(230,210,170))
out = f'/Users/cubxxw/data/ember-2027/.shots/sheet_{label}.jpg'
sheet.save(out, quality=88)
print(out, len(files))
