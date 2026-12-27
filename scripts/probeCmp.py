# Compares the pictures of two passBench folders.
import sys, os, numpy as np
from PIL import Image
a, b = sys.argv[1:3]
for n in sorted(os.listdir(a)):
    x, y = (np.asarray(Image.open(os.path.join(d, n)).convert('RGB')).astype(int) for d in (a, b))
    d = np.abs(x - y).max(2)
    print('PIC', n, 'same' if d.max() == 0 else f'mean {np.abs(x-y).mean():.4f} max {d.max()} differing {100*(d>0).mean():.2f}% over8 {100*(d>8).mean():.2f}%', f'level {x.mean():.2f} {y.mean():.2f}')
