"""Bakes site/assets/dragon.webp and dragon-map.webp from the Jade Orbit artwork.
python dragon-map.py <dragon.png>   (needs numpy, scipy, pillow)
Map channels: R position along the body (0 head, 1 tail), G depth, B matte."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.interpolate import splprep, splev
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree
# x, y, radius in artwork pixels, then depth: negative passes behind the phone.
spine = np.array([
 (610,225,60,.55),(500,190,110,.55),(400,180,120,.5),(310,220,110,.4),(225,290,78,.3),(200,370,78,.2),(250,440,72,.05),(340,490,58,-.1),
 (440,508,45,-.3),(540,490,60,-.45),(700,438,68,-.72),(870,412,62,-.8),(1000,425,66,-.65),(1090,490,66,-.4),(1125,580,62,-.1),(1100,670,75,.2),
 (1040,735,82,.35),(950,790,82,.5),(820,850,82,.65),(650,910,78,.75),(520,945,58,.75),(400,945,58,.7),(290,915,62,.6),(200,860,62,.45),
 (150,780,58,.25),(155,700,62,.05),(220,620,68,-.15),(320,560,66,-.25),(420,520,52,-.3)], float)
art = Image.open(sys.argv[1]).convert('RGB'); n = art.width; rgb = np.asarray(art) / 255.
tck, _ = splprep(spine.T * np.array([[1], [1], [1], [300]]), s=0)
px, py, pr, pz = splev(np.linspace(0, 1, 1600), tck)
along = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(py)))]; along /= along[-1]
yy, xx = np.mgrid[:n, :n]
d, i = cKDTree(np.c_[px, py]).query(np.c_[xx.ravel(), yy.ravel()], k=1)
d = d.reshape(n, n); i = i.reshape(n, n)
keep = np.clip(1 - (d - pr[i]) / 40, 0, 1); keep = keep * keep * (3 - 2 * keep)
keep = keep * np.clip((1006 - yy) / 12, 0, 1)  # the scene has its own floor
light = rgb.max(2)
# Close the dark glass between the two lit rims, but leave the open jaw alone.
lit = (light > .12) & (d < pr[i] + 6)
closed = distance_transform_edt(distance_transform_edt(~lit) <= 60) > 60
solid = gaussian_filter((lit | (closed & (d < pr[i]) & (yy > 330))).astype(float), 2.5)
matte = np.clip(np.maximum(solid * .78, light * 1.1), 0, 1) * keep
depth = gaussian_filter(pz[i] / 300, 26)
out = Path(__file__).parent / '../site/assets'
Image.fromarray((np.clip(rgb - .012, 0, 1) * keep[..., None] * 255).round().astype('uint8')).save(out / 'dragon.webp', quality=93, method=6)
m = np.stack([along[i], depth * .5 + .5, matte], 2)
Image.fromarray((np.clip(m, 0, 1) * 255).round().astype('uint8')).resize((627, 627), Image.BILINEAR).save(out / 'dragon-map.webp', lossless=True, method=6)
