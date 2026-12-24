"""เตรียมรูปอาคารขึ้นเว็บ: เบลอคน/ป้ายทะเบียน ตัดขอบ ลบ EXIF ย่อเป็น webp แล้วเขียน src/data/photos.json
ใช้: python scripts/prepare-photos.py <โฟลเดอร์รูปทางการ B01.png…> <โฟลเดอร์รูปทีม>
- รูปทางการจาก map.vru.ac.th: เจ้าของโครงการแจ้งว่าขออนุญาตแล้ว (25 ธ.ค. 2569) ต้องแสดงเครดิตทุกใบ
- รูปต้นฉบับห้าม commit · ห้องที่ยังไม่รู้ว่าเปิดเผยได้หรือไม่ ไม่ใส่ในรายการนี้
"""
import glob, json, os, sys
from PIL import Image, ImageFilter, ImageOps

off, team = sys.argv[1:3]
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(here, 'public', 'photos')
B = {  # กรอบที่ต้องเบลอ [x0,y0,x1,y1] บนรูปต้นฉบับกว้าง 680
    'B02': [[212, 356, 242, 376], [285, 353, 314, 372], [588, 340, 628, 362], [518, 343, 546, 360], [462, 348, 502, 376]],
    'B05': [[6, 336, 32, 362], [64, 336, 88, 362], [120, 334, 144, 360], [184, 332, 208, 358], [422, 328, 448, 354], [476, 330, 502, 356], [546, 326, 572, 352], [606, 328, 632, 354]],
    'B07': [[652, 362, 680, 382]], 'B08': [[452, 356, 482, 378]],
    'B19': [[212, 272, 244, 292], [533, 294, 562, 316], [0, 248, 60, 276]],
    'B21': [[14, 296, 46, 320], [396, 310, 422, 336], [454, 310, 476, 336], [481, 304, 504, 330], [518, 306, 542, 332], [564, 306, 588, 332], [600, 304, 624, 330], [634, 304, 658, 328]],
    'B22': [[193, 276, 217, 300], [231, 276, 255, 300], [538, 248, 562, 270], [638, 248, 658, 270]],
    'B25': [[586, 334, 658, 374]], 'B27': [[192, 358, 222, 382], [513, 344, 544, 370]],
    'B28': [[260, 354, 304, 398], [652, 372, 680, 402]], 'B31': [[126, 316, 158, 354], [396, 360, 432, 382], [648, 343, 680, 367]],
    'B37': [[132, 268, 166, 290], [626, 234, 680, 266], [396, 248, 422, 268]],
    'B40': [[0, 322, 40, 352], [238, 326, 268, 352], [418, 344, 444, 372], [462, 344, 488, 372], [506, 344, 530, 372], [554, 344, 580, 372], [596, 346, 622, 374], [638, 348, 664, 378]],
    'B42': [[428, 298, 458, 320]],
}
CAP = {'B01': 'ภายนอกอาคาร ระหว่างก่อสร้าง', 'B04': 'ภายนอกอาคาร ระหว่างก่อสร้าง', 'B06': 'ภายนอกอาคาร (แผนที่ทางการใช้ภาพเดียวกับอาคาร 26 รอตรวจสอบ)', 'B26': 'ภายนอกอาคาร (แผนที่ทางการใช้ภาพเดียวกับอาคาร 06 รอตรวจสอบ)', 'B57': 'ลู่วิ่งและอัฒจันทร์', 'B34': 'หน้าสำนักงาน', 'B37': 'โรงจอดรถ', 'B15': 'ป้ายและสวนหน้าคณะ', 'B32': 'ลานน้ำพุและอาคาร'}
SKIP = {'B38', 'B41'}  # B38 = ภาพเดียวกับ B39 และเป็นอาคาร 39 · B41 (เพทาย) ป้ายในภาพเป็นหอทับทิม
# รูปทีม: รหัส, ไฟล์, คำบรรยาย, ตัดขอบ (สัดส่วน), กรอบเบลอ (บนรูปด้านยาว 1000)
TEAM = [
    ('B12', 'IMG_20261125_140207', 'หน้าอาคาร ทางเข้าหลัก', (0, .1, 1, .82), []),
    ('B12', 'IMG_20261125_140203', 'ป้ายสาขาวิชาบนผนังอาคาร', None, []),
    ('B13', 'IMG_20261125_140159', 'ด้านข้างอาคาร', (0, .24, 1, .78), [[36, 700, 74, 728], [0, 730, 42, 764]]),
    ('B29', 'IMG_20261125_140439', 'ป้ายชื่ออาคาร', None, []),
    ('B29', 'IMG_20261125_140443', 'ภายนอกอาคาร ด้านทางเข้า', None, []),
    ('B29', 'IMG_20261125_140445', 'ทางเข้าและที่จอดรถ', None, [[531, 366, 600, 406], [680, 302, 720, 330], [776, 286, 812, 311], [870, 253, 902, 276]]),
    ('B29', '20261125_122346', 'ทางเดินภายในอาคาร ชั้น 4', None, []),
]

def blur(im, boxes, k):
    for b in boxes:
        q = [max(0, int(v * k)) for v in b]; q[2] = min(q[2], im.width); q[3] = min(q[3], im.height)
        c = im.crop(q); w, h = c.size
        c = c.resize((max(1, w // int(9 * k + 1)), max(1, h // int(9 * k + 1)))).resize((w, h), Image.BILINEAR).filter(ImageFilter.GaussianBlur(2 * k))
        im.paste(c, q[:2])

def save(im, name, width):
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    clean = Image.new('RGB', im.size); clean.paste(im); clean.save(os.path.join(out, name), 'WEBP', quality=80, method=6)  # สร้างภาพใหม่ = ไม่มี EXIF

data = {}
for f in sorted(glob.glob(os.path.join(off, 'B*.*'))):
    c = os.path.basename(f)[:3]
    if c in SKIP: continue
    im = Image.open(f).convert('RGB')
    if c == 'B32': im = im.crop((0, int(im.height * .12), im.width, int(im.height * .87)))
    blur(im, B.get(c, []), im.width / 680); save(im, f'{c}_ทางการ.webp', 960)
    data.setdefault(c, []).append({'src': f'photos/{c}_ทางการ.webp', 'caption': CAP.get(c, 'ภายนอกอาคาร'), 'by': 'vru'})
find = {os.path.splitext(n)[0]: os.path.join(d, n) for d, _, ns in os.walk(team) for n in ns}
cnt = {}
for c, f, cap, crop, boxes in TEAM:
    im = ImageOps.exif_transpose(Image.open(find[f])).convert('RGB'); im.thumbnail((2000, 2000)); blur(im, boxes, max(im.size) / 1000)
    if crop: im = im.crop(tuple(int(v * (im.width, im.height)[i % 2]) for i, v in enumerate(crop)))
    cnt[c] = cnt.get(c, 0) + 1; n = f'{c}_ภายนอก_{cnt[c]}.webp'; save(im, n, 960)
    data.setdefault(c, []).append({'src': f'photos/{n}', 'caption': cap, 'by': 'team'})
json.dump(data, open(os.path.join(here, 'src', 'data', 'photos.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
print(sum(map(len, data.values())), 'photos', len(data), 'buildings')
