"""Regenerate the tiny test images. Needs only macOS `sips` and the Python stdlib.
Run from this folder: python3 make_fixtures.py"""
import struct, subprocess, os

def bmp(path, w, h, rgb):
    row = bytes(rgb[::-1]) * w
    row += b"\0" * ((4 - len(row) % 4) % 4)
    data = row * h
    hdr = b"BM" + struct.pack("<IHHI", 54 + len(data), 0, 0, 54)
    dib = struct.pack("<IiiHHIIiiII", 40, w, h, 1, 24, 0, len(data), 2835, 2835, 0, 0)
    open(path, "wb").write(hdr + dib + data)

def tiff(make, model, date, lens):
    """Little-endian TIFF: IFD0 (Make, Model, ExifIFD) + Exif IFD (DateTimeOriginal, LensModel)."""
    def ifd(entries, start):  # entries: [(tag, ascii)], returns bytes laid out at `start`
        n = len(entries)
        extra_at = start + 2 + n * 12 + 4
        head, extra = struct.pack("<H", n), b""
        for tag, val in entries:
            if isinstance(val, int):
                head += struct.pack("<HHII", tag, 4, 1, val)
            else:
                b = val.encode() + b"\0"
                head += struct.pack("<HHII", tag, 2, len(b), extra_at + len(extra))
                extra += b + (b"\0" if len(b) % 2 else b"")
        return head + struct.pack("<I", 0) + extra
    ifd0_len = len(ifd([(0x010F, make), (0x0110, model), (0x8769, 0)], 8))
    exif = ifd([(0x9003, date), (0xA434, lens)], 8 + ifd0_len)
    ifd0 = ifd([(0x010F, make), (0x0110, model), (0x8769, 8 + ifd0_len)], 8)
    return b"II*\0" + struct.pack("<I", 8) + ifd0 + exif

def jpeg(name, w, h, rgb, exif=None):
    bmp("tmp.bmp", w, h, rgb)
    subprocess.run(["sips", "-s", "format", "jpeg", "tmp.bmp", "--out", name], check=True, capture_output=True)
    os.remove("tmp.bmp")
    if exif:
        body = b"Exif\0\0" + tiff(*exif)
        j = open(name, "rb").read()
        open(name, "wb").write(j[:2] + b"\xff\xe1" + struct.pack(">H", len(body) + 2) + body + j[2:])

os.makedirs("source/roll", exist_ok=True)
jpeg("source/a.jpg", 64, 48, (163, 184, 108), ("FUJIFILM", "X100V", "2026:10:19 20:12:00", "23mm F2"))
jpeg("source/b.jpg", 48, 64, (90, 60, 50), ("Canon", "Canon EOS R6", "2026:10:18 09:00:00", "RF35mm F1.8"))
jpeg("source/roll/c.jpg", 32, 32, (40, 40, 60))
open("source/a-copy.jpg", "wb").write(open("source/a.jpg", "rb").read())
open("source/clip.mov", "wb").write(b"not really a video")
open("source/notes.txt", "w").write("lab notes\n")

# A made-up lab delivery: order-number folder, frame-numbered scans dated by the scanner.
os.makedirs("lab/00022673", exist_ok=True)
for i, rgb in enumerate([(200, 150, 120), (120, 150, 200), (150, 200, 120)], 1):
    jpeg(f"lab/00022673/00022673{i:04}.jpg", 48, 32, rgb, ("Test", "Lab Scanner", f"2026:12:0{i + 1} 10:00:00", ""))

# A made-up Labyrinth-style delivery: <name>_<DDMMYY>-35/, one numbered folder per roll (or the
# scans directly inside for a single roll), each with a Noritsu Info_HD.txt giving the scan date.
def info_hd(folder, date, order, files):
    imgs = "".join(f"IMG{i:02}={f},3130,2075,0,135F,0,0,0/0/0,{i - 1}\n" for i, f in enumerate(files, 1))
    open(f"{folder}/Info_HD.txt", "w").write(
        f"[CDINFO]\nMACHINE_NAME=Made up for tests\nDATE={date}\nNUMBER_OF_IMAGES={len(files)}\n\n"
        f"[ORDER01]\nORDER_NUMBER={order}\nIMG_CNT={len(files)}\n{imgs}")

for folder, date, order, n in [("labyrinth/Test_010126-35/00000001", "20260101", 1, 2),
                               ("labyrinth/Test_020126-35", "20260102", 3, 1)]:
    os.makedirs(folder, exist_ok=True)
    files = [f"{date[2:]}{order:08}{i:04}.jpg" for i in range(1, n + 1)]
    for i, f in enumerate(files):
        jpeg(f"{folder}/{f}", 48, 32, (90 + 40 * i, 120, 160 - order * 10), ("Test", "Lab Scanner", "2026:12:02 10:00:00", ""))
    info_hd(folder, date, order, files)
