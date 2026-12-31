from PIL import Image
import os, glob, sys
label = sys.argv[1]
root=os.environ.get('DEV_ARTIFACT_DIR', '.shots')
d = f'{root}/{label}_small'
os.makedirs(d, exist_ok=True)
for f in glob.glob(f'{root}/{label}_[0-9][0-9]_*.png'):
    im = Image.open(f).convert('RGB').resize((390, 844), Image.LANCZOS)
    out = os.path.join(d, os.path.basename(f)[:-4] + '.jpg')
    im.save(out, quality=84, optimize=True)
print(len(os.listdir(d)), 'smalls', sum(os.path.getsize(os.path.join(d,x)) for x in os.listdir(d))//1024, 'KB')
