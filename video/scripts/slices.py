"""Axial slices of the bundled sample (UPENN-GBM, CC BY 4.0) for the drawn film sheets and monitor."""
import gzip, os, struct, sys, urllib.request, numpy as np
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "capture", "slices"); os.makedirs(R, exist_ok=True)
u = os.environ.get("APP_URL", "https://faradex-tawny.vercel.app/") + "samples/UPENN-GBM-00001_11_T1GD.nii.gz"
b = gzip.decompress(urllib.request.urlopen(u, timeout=40).read()); nx, ny, nz = struct.unpack_from("<8h", b, 40)[1:4]; dt = struct.unpack_from("<h", b, 70)[0]; off = int(struct.unpack_from("<f", b, 108)[0])
v = np.frombuffer(b, dtype={4: "<i2", 8: "<i4", 16: "<f4", 512: "<u2"}[dt], count=nx*ny*nz, offset=off).reshape(nz, ny, nx).astype(np.float32)
hi = np.percentile(v[v > 0], 99.6); sy = struct.unpack_from("<4f", b, 296)[1]
for i, z in enumerate(range(12, 146)):
    s = np.clip(v[z] / hi, 0, 1) ** .85 * 255; s = s[::-1] if sy > 0 else s
    Image.fromarray(s.astype(np.uint8)).resize((360, 360), Image.BICUBIC).save(f"{R}/{i:03d}.jpg", quality=88)
print("slices", i + 1, "dtype", dt, "srow_y", sy)
