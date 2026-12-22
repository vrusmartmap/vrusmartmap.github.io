"""ปั้นอาคารสัญลักษณ์ใน Blender แบบไม่เปิดหน้าต่าง → public/models/<รหัส>.glb
รัน:  blender -b --factory-startup -P model-src/blender/landmarks.py -- [B36 B39 ...] [--preview โฟลเดอร์]
อ้างอิงรูปทรงและสีจากรูปอาคารบน map.vru.ac.th + ภาพถ่ายทางอากาศ (ดูอ้างอิงเท่านั้น ไม่ได้นำรูปมาใช้)
หน่วยเมตร · x = ขวาของแผนผัง (ทิศใต้), y = บนของแผนผัง (ถนนพหลโยธิน ทิศตะวันออก), z = ขึ้น (ส่งออกแล้ว +Z ของ glTF = ล่างของแผนผัง)"""
import bpy, bmesh, math, os, sys
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'models'))
PT = 0.77  # 1 pt ของแผนผัง = 0.77 ม.
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
WANT = [a for a in argv if a[0] in 'BU' and len(a) <= 3]

class Model:
    def __init__(s, colors, floors, fh):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s.bm = {k: bmesh.new() for k in colors}; s.colors = colors
        bpy.context.scene['floors'] = floors; bpy.context.scene['floorHeight'] = fh
    def poly(s, m, faces, verts, M=None):
        vs = [s.bm[m].verts.new((M @ Vector(v)) if M else v) for v in verts]
        for f in faces:
            try: s.bm[m].faces.new([vs[i] for i in f])
            except ValueError: pass
    def box(s, m, cx, cy, z0, w, d, h, rot=0, taper=1.0):
        M = Matrix.Translation((cx, cy, z0)) @ Matrix.Rotation(rot, 4, 'Z'); a, b = w / 2, d / 2; t = taper
        s.poly(m, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
               [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0), (-a * t, -b * t, h), (a * t, -b * t, h), (a * t, b * t, h), (-a * t, b * t, h)], M)
    def cyl(s, m, cx, cy, z0, r, h, n=12, r2=None):
        r2 = r if r2 is None else r2; A = [2 * math.pi * i / n for i in range(n)]
        v = [(cx + r * math.cos(a), cy + r * math.sin(a), z0) for a in A] + [(cx + r2 * math.cos(a), cy + r2 * math.sin(a), z0 + h) for a in A]
        s.poly(m, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], v)
    def prism(s, m, prof, y0, y1, M):
        """หน้าตัด (x,z) ยืดตามแกน y"""
        n = len(prof); s.poly(m, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [((i + 1) % n, i, n + i, n + (i + 1) % n) for i in range(n)], [(x, y0, z) for x, z in prof] + [(x, y1, z) for x, z in prof], M)
    def hip(s, m, cx, cy, z, w, d, h, o=0.8, rot=0):
        a, b = w / 2 + o, d / 2 + o; k = min(a, b); M = Matrix.Translation((cx, cy, z)) @ Matrix.Rotation(rot, 4, 'Z')
        r = [(-(a - k), 0, h), (a - k, 0, h)] if a > b else [(0, -(b - k), h), (0, b - k, h)]
        v = [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0)] + r
        s.poly(m, [(3, 2, 1, 0)] + ([(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)] if a > b else [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (3, 0, 4, 5)]), v, M)
        s.box('trim', cx, cy, z - .3, 2 * a, 2 * b, .3, rot)
    def gable(s, m, cx, cy, z, w, d, h, rot=0, o=0.7, wall='wall'):
        M = Matrix.Translation((cx, cy, z)) @ Matrix.Rotation(rot, 4, 'Z'); a = w / 2 + o; t = .28; y = d / 2 + o; e = -o * h / (w / 2)
        s.prism(wall, [(-w / 2, 0), (w / 2, 0), (0, h)], -d / 2, d / 2, M)
        for q in (-1, 1): s.prism(m, [(0, h + t), (q * a, e + t), (q * a, e), (0, h)][::q], -y, y, M)
    def windows(s, m, x0, y0, x1, y1, z, h, n, gap=.28, depth=.12, frame='trim'):
        """แถวหน้าต่างบนผนังจาก (x0,y0) ไป (x1,y1) ด้านนอก = ขวามือของทิศเดิน"""
        L = math.hypot(x1 - x0, y1 - y0); a = math.atan2(y1 - y0, x1 - x0); p = L / n; nx, ny = math.sin(a), -math.cos(a)
        for i in range(n):
            t = (i + .5) * p; cx, cy = x0 + math.cos(a) * t, y0 + math.sin(a) * t; w = p * (1 - gap)
            if frame: s.box(frame, cx + nx * depth * .3, cy + ny * depth * .3, z - .1, w + .24, depth, h + .2, a)
            s.box(m, cx + nx * depth * .7, cy + ny * depth * .7, z, w, depth, h, a)
    def export(s, code):
        mats = []
        for k, c in s.colors.items():
            mt = bpy.data.materials.new(k); mt.use_nodes = True; p = next(n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            col, rough, metal = c if isinstance(c, tuple) else (c, .8, 0)
            rgb = [int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)]; p.inputs['Base Color'].default_value = [*(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb), 1]
            p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; mt.diffuse_color = p.inputs['Base Color'].default_value
            bm = s.bm[k]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(k); bm.to_mesh(me); bm.free(); me.materials.append(mt)
            bpy.context.collection.objects.link(bpy.data.objects.new(k, me)); mats.append(me)
        # origin = กลาง footprint
        pts = [v.co for m in mats for v in m.vertices]; cx = (min(p.x for p in pts) + max(p.x for p in pts)) / 2; cy = (min(p.y for p in pts) + max(p.y for p in pts)) / 2; z0 = min(p.z for p in pts)
        for m in mats: m.transform(Matrix.Translation((-cx, -cy, -z0)))
        f = os.path.join(OUT, code + '.glb')
        bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_yup=True, export_extras=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_animations=False)
        print('OUT', code, round(os.path.getsize(f) / 1024), 'KB', sum(len(p.vertices) - 2 for m in mats for p in m.polygons), 'tris', [round(max(getattr(p, a) for p in pts) - min(getattr(p, a) for p in pts), 1) for a in 'xyz'])
        if PREVIEW: s.preview(code)
    def preview(s, code):
        sc = bpy.context.scene; obs = [o for o in sc.objects if o.type == 'MESH']; R = max(max(o.dimensions) for o in obs)
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.6, .75, .9, 1); bg.inputs[1].default_value = .8
        l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 3.5; l.rotation_euler = (.8, .2, SUNZ.get(code, 0)); sc.collection.objects.link(l)
        c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; v = Vector(VIEW.get(code, (.7, 1, .55))).normalized(); c.location = v * R * 1.75 + Vector((0, 0, R * .12)); c.data.clip_end = 5000
        c.rotation_euler = (Vector((0, 0, R * .1)) - c.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = 640, 400; sc.render.filepath = os.path.join(PREVIEW, code + '.png'); bpy.ops.render.render(write_still=True)

VIEW = {'B36': (.45, 1, .42), 'B39': (-1, -.45, .5), 'B24': (1, -.55, .42), 'B01': (.55, 1, .42)}
SUNZ = {'B36': 2.6, 'B39': -1.2, 'B24': .9, 'B01': 2.6}

def thai_gable(s, cx, cy, z, w, d, h):
    """จั่วไทยทรงสูงอ่อนโค้ง: ผนังไม้หน้าจั่ว + ผืนหลังคา + ปั้นลมปลายเหงา · สันแนวเหนือ–ใต้"""
    N = 7; pr = [(w / 2 * (1 - i / N), h * (i / N) ** 1.0 * (1 - .32 * math.sin(math.pi * i / N))) for i in range(N + 1)]
    s.prism('wall', [(-x, zz) for x, zz in pr[:-1]] + [(0, h)] + [(x, zz) for x, zz in reversed(pr[:-1])], -d / 2, d / 2, Matrix.Translation((cx, cy, z)))
    for q in (-1, 1):
        ex = [(w / 2 + .9, -.55)] + pr
        for i in range(len(ex) - 1):
            (x0, z0), (x1, z1) = ex[i], ex[i + 1]
            s.prism('roof', [(q * x0, z0 + .22), (q * x1, z1 + .22), (q * x1, z1), (q * x0, z0)], cy * 0 - d / 2 - .8, d / 2 + .8, Matrix.Translation((cx, cy, z)))
            for e in (-1, 1): # ปั้นลม
                y = e * (d / 2 + .85); s.prism('trim', [(q * x0, z0 + .5), (q * x1, z1 + .5), (q * x1, z1 - .12), (q * x0, z0 - .12)], y - .12, y + .12, Matrix.Translation((cx, cy, z)))
        for e in (-1, 1):
            y = cy + e * (d / 2 + .85); s.box('trim', cx + q * (w / 2 + 1.05), y, z - .6, .3, .24, 1.0, taper=.25) # เหงา
    for e in (-1, 1): s.box('trim', cx, cy + e * (d / 2 + .85), z + h, .26, .24, 1.9, taper=.1) # ยอดจั่ว

def B36():
    s = Model({'wall': ('#8a3f24', .75, 0), 'roof': ('#c8693f', .8, 0), 'glass': ('#3a2a22', .5, 0), 'trim': ('#5d2414', .7, 0), 'accent': ('#e9e6de', .85, 0)}, 1, 4.2)
    W, D = 37 * PT, 30 * PT
    s.box('accent', 0, 0, 0, W, D, .9) # ฐานคอนกรีตขาว
    s.box('trim', 0, 0, .9, W - .3, D - .3, .15)
    def rail(x0, y0, x1, y1, z):
        L = math.hypot(x1 - x0, y1 - y0); a = math.atan2(y1 - y0, x1 - x0); s.box('trim', (x0 + x1) / 2, (y0 + y1) / 2, z + .8, L, .1, .1, a)
        n = max(2, int(L / 1.1))
        for i in range(n + 1): s.box('trim', x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, z, .09, .09, .85, a)
    e, f = W / 2 - .4, D / 2 - .4
    for a in [(-e, f, -2, f), (2, f, e, f), (-e, -f, -e, f), (e, -f, e, f), (-e, -f, e, -f)]: rail(*a, 1.05)
    z1 = 3.0 # ใต้ถุน
    for x in (-W * .33, 0, W * .33):
        w, d = (W * .25, D * .36) if x else (W * .26, D * .42); cy = D * .2 if x else D * .17
        for i in (-1, 0, 1):
            for j in (-1, 1): s.cyl('trim', x + i * w * .42, cy + j * d * .42, 1, .16, z1 - 1, 8)
        s.box('trim', x, cy, z1 - .2, w + .8, d + .8, .25); s.box('wall', x, cy, z1, w, d, 3.1)
        for j in (-1, 1): s.windows('glass', x - j * w * .42, cy - j * d / 2, x + j * w * .42, cy - j * d / 2, z1 + .9, 1.3, 3, .45)
        for j in (-1, 1): s.windows('glass', x + j * w / 2, cy - j * d * .42, x + j * w / 2, cy + j * d * .42, z1 + .9, 1.3, 3, .45)
        thai_gable(s, x, cy, z1 + 3.1, w, d, 5.6 if x else 6.2)
        s.box('wall', x, -D * .22, z1, w, D * .3, 2.8); thai_gable(s, x, -D * .22, z1 + 2.8, w, D * .3, 4.4)
    for x in (-W * .165, W * .165): # ชานเชื่อมระหว่างเรือน
        s.box('trim', x, 0, z1 - .2, W * .12, D * .55, .25); s.box('wall', x, -D * .02, z1, W * .1, D * .3, 2.4); s.gable('roof', x, -D * .02, z1 + 2.4, D * .3, W * .1, 1.8, math.pi / 2, .5)
        rail(x - W * .05, D * .27, x + W * .05, D * .27, z1)
    for i in range(7): s.box('trim', 0, f - .2 - i * .42, 1.05 + i * .28, 2.2, .42, .28) # บันไดหน้า
    s.export('B36')

def slab_floors(s, x0, y0, x1, y1, n, fh, bay=3.6, z=0, balcony=()):
    """ตึกหลายชั้น: ผนังขาว แถบกันสาดทุกชั้น หน้าต่าง 4 ด้าน"""
    w, d, cx, cy = x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2
    s.box('wall', cx, cy, z, w, d, n * fh)
    for i in range(n):
        zz = z + i * fh; s.box('trim', cx, cy, zz + fh - .45, w + .9, d + .9, .32)
        for a in [(x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)]:
            L = math.hypot(a[2] - a[0], a[3] - a[1]); s.windows('glass', *a, zz + .95, 1.75, max(1, round(L / bay)), .22, frame=None)

def B39():
    s = Model({'wall': ('#f1f0ec', .8, 0), 'roof': ('#8e3b34', .75, 0), 'glass': ('#4c7390', .25, .2), 'trim': ('#ffffff', .8, 0), 'accent': ('#2f7a4c', .6, 0)}, 5, 3.6)
    ox, oy = 306.7, 1322.5
    def R(x, y, w, h, n, roof):
        x0, x1, y1, y0 = (x - ox) * PT, (x + w - ox) * PT, -(y - oy) * PT, -(y + h - oy) * PT; slab_floors(s, x0, y0, x1, y1, n, 3.6)
        cx, cy, W, D = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
        if roof: s.hip('roof', cx, cy, n * 3.6, W, D, 3.4)
        else:
            for q in (-1, 1): s.box('trim', cx, cy + q * D / 2, n * 3.6, W + .4, .3, 1); s.box('trim', cx + q * W / 2, cy, n * 3.6, .3, D + .4, 1)
    R(301, 1284, 19.5, 30, 5, 1); R(290, 1284, 11, 20, 4, 0); R(301, 1331, 19.5, 30, 5, 1); R(290, 1342, 11, 19, 4, 0); R(296, 1314, 28.3, 17, 5, 1)
    # หอกลางด้านหน้า (ตะวันตก): ระแนงขาว + โดม
    tx, ty, H = (292.5 - ox) * PT, 0, 24
    s.box('wall', tx, ty, 0, 7, 10, H); s.box('glass', tx - 3.45, ty, 4, .3, 7.4, H - 6)
    for i in range(18): s.box('trim', tx - 3.75, ty, 4.4 + i * 1.0, .5, 7.8, .38)
    s.box('trim', tx, ty, H, 7.8, 10.8, .7); s.cyl('wall', tx, ty, H + .7, 3.4, 1, 24)
    prev = (3.4, H + 1.7)
    for i in range(1, 7): a = i / 6 * math.pi / 2; r, z = max(.05, 3.4 * math.cos(a)), H + 1.7 + 3.0 * math.sin(a); s.cyl('wall', tx, ty, prev[1], prev[0], z - prev[1], 24, r); prev = (r, z)
    # หลังคาทางเข้าสีเขียว
    s.box('accent', tx - 5.2, ty, 4.2, 5.4, 15, .5)
    for q in (-1, 1):
        for r in (-1, 1): s.cyl('accent', tx - 5.2 + r * 2.2, ty + q * 6.6, 0, .22, 4.2, 8)
    s.export('B39')

def B24():
    s = Model({'wall': ('#f6f4ee', .85, 0), 'roof': ('#5d6167', .8, 0), 'glass': ('#d5dce2', .6, 0), 'trim': ('#ffffff', .8, 0), 'accent': ('#3f4347', .8, 0)}, 2, 4.2)
    W, D, H = 26, 24, 8.4
    def baluster(x0, y0, x1, y1, z):
        L = math.hypot(x1 - x0, y1 - y0); a = math.atan2(y1 - y0, x1 - x0); s.box('trim', (x0 + x1) / 2, (y0 + y1) / 2, z + .85, L, .3, .16, a); s.box('trim', (x0 + x1) / 2, (y0 + y1) / 2, z, L, .3, .14, a)
        for i in range(max(2, int(L / .55)) + 1): t = i / max(2, int(L / .55)); s.cyl('trim', x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z + .14, .1, .72, 6)
    def shutters(x0, y0, x1, y1, n, z):
        s.windows('glass', x0, y0, x1, y1, z + 1.1, 2.1, n, .34, .16); L = math.hypot(x1 - x0, y1 - y0); a = math.atan2(y1 - y0, x1 - x0); s.box('trim', (x0 + x1) / 2 + math.sin(a) * .15, (y0 + y1) / 2 - math.cos(a) * .15, z + 3.4, L * .95, .35, .16, a)
    # ตัวบ้าน + มุขหน้า (หันตะวันออก) + ปีกดาดฟ้าสองข้าง
    s.box('wall', -3, 0, 0, W - 8, D - 7, H); s.gable('roof', -3, 0, H, D - 7, W - 8, 5.2, math.pi / 2, 1.1)
    s.box('wall', W / 2 - 5, 0, 0, 7, 8.6, H + 1.2); s.gable('roof', W / 2 - 6.5, 0, H + 1.2, 8.6, 10, 4.4, math.pi / 2, 1.2)
    for q in (-1, 1):
        cy = q * (D / 2 - 3.2); s.box('wall', 2.5, cy, 0, 12, 6.4, H); s.box('trim', 2.5, cy, H, 12.5, 6.9, .3)
        baluster(8.5, cy - 3.1, 8.5, cy + 3.1, H + .3); baluster(-3.5, cy + q * 3.1, 8.5, cy + q * 3.1, H + .3)
        for f in (0, 1): shutters(8.5, cy - 2.6, 8.5, cy + 2.6, 3, f * 4.2); shutters(*((-3, cy - 3.2, 8, cy - 3.2) if q < 0 else (8, cy + 3.2, -3, cy + 3.2)), 5, f * 4.2)
    for f in (0, 1): shutters(-12, 8, -12, -8, 6, f * 4.2)
    shutters(W / 2 - 1.5, -3.2, W / 2 - 1.5, 3.2, 3, 4.6)
    # มุขทางเข้า: เสาคู่ + ซุ้มโค้ง
    px = W / 2 - .2; s.box('accent', W / 2 - 1.45, 0, 0, .2, 3, 3.2)
    for q in (-1, 1):
        for k in (3.0, 4.0): s.box('trim', px + 1, q * k, 0, .55, .55, 3.4)
    n = 10; arc = [(-3, 3.3)] + [(-3 * math.cos(math.pi * i / n), 3.3 + .75 * math.sin(math.pi * i / n)) for i in range(1, n)] + [(3, 3.3), (4.4, 3.3), (4.4, 4.5), (-4.4, 4.5), (-4.4, 3.3)]
    s.prism('wall', arc, -.35, .35, Matrix.Translation((px + 1, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')); s.box('trim', px - .1, 0, 4.4, 3, 9.2, .22)
    for i in range(3): s.box('trim', px + 1 + i * .4, 0, 0, 2.6 - i * .2, 6 , .45 - i * .15)
    s.export('B24')

def B01():
    """หอประชุม 80 ปี: ผังขั้นบันไดตามภาพดาวเทียม 5 มี.ค. 2569 (ตัวหลัก 160×108, หลัง 133×51, มุขหน้า 62×29 pt) · หน้าตาตามภาพออกแบบ"""
    s = Model({'wall': ('#e9e6df', .8, 0), 'roof': ('#dfe3e2', .6, .1), 'glass': ('#c79a45', .3, .25), 'trim': ('#ffffff', .75, 0), 'accent': ('#3d4b57', .3, .3)}, 3, 7)
    def R(x, y, w, h): return (x + w / 2 - 395) * PT, -(y + h / 2 - 394) * PT, w * PT, h * PT
    MX, MY, MW, MD = R(315, 329, 160, 108); BX, BY, BW, BD = R(332, 437, 133, 51); FX, FY, FW, FD = R(363, 300, 62, 29)
    H, base = 19, 1.6
    for x, y, w, d in ((MX, MY, MW, MD), (BX, BY, BW, BD), (FX, FY, FW, FD)): s.box('wall', x, y, 0, w - 1, d - 1, base)
    s.box('accent', MX, MY, base, MW - 20, MD - 18, H - 3); s.box('wall', BX, BY + 3, base, BW - 8, BD - 4, 14.5) # ตัวอาคารกระจกเข้มหลังแนวเสา + ปีกหลังทึบ
    # เสาร่มคอนกรีตขาว: โคนเล็ก บานออกรับหลังคา
    def tree(x, y, h=H, r=6.2):
        s.cyl('trim', x, y, base, .95, h * .52, 12); z = base + h * .52; pr = [(.95, 0), (1.2, .1), (1.9, .22), (3.3, .32), (r, .42)]
        for (r0, a), (r1, b) in zip(pr, pr[1:]): s.cyl('trim', x, y, z + a * h, r0, (b - a) * h, 12, r1)
    ztop = base + H * .94; ey = MD / 2 - 7; ex = MW / 2 - 7
    for i in range(9):
        x = MX - ex + i * 2 * ex / 8
        if abs(x - FX) > FW / 2: tree(x, MY + ey)
        if i in (0, 8): tree(x, MY - ey)
    for j in range(1, 5):
        for q in (-1, 1): tree(MX + q * ex, MY - ey + j * 2 * ey / 5)
    for q in (-1, 1): tree(FX + q * (FW / 2 - 5), FY + FD / 2 - 5)
    # หลังคาหลัก: ปั้นหยาลาดต่ำ สันยาวตามแนวกว้าง
    a, b, rise = MW / 2, MD / 2, 7.5; e = ztop + 1.5
    s.box('trim', MX, MY, ztop, MW, MD, 1.5); s.hip('roof', MX, MY, e, MW, MD, rise, 0)
    def rib(p, q, dx, dy): s.poly('trim', [(0, 1, 2, 3)], [(p[0] - dx, p[1] - dy, p[2] + .28), (p[0] + dx, p[1] + dy, p[2] + .28), (q[0] + dx, q[1] + dy, q[2] + .28), (q[0] - dx, q[1] - dy, q[2] + .28)])
    for i in range(1, 24):
        x = -a + i * MW / 24; u = min(1, (a - abs(x)) / b)
        for q in (-1, 1): rib((MX + x, MY + q * b, e), (MX + x, MY + q * b * (1 - u), e + rise * u), -.2 * q, 0)
    for i in range(1, 16):
        y = -b + i * MD / 16; u = 1 - abs(y) / b
        for q in (-1, 1): rib((MX + q * a, MY + y, e), (MX + q * (a - b * u), MY + y, e + rise * u), 0, .2 * q)
    # ปีกหลัง: ดาดฟ้าขอบขาวต่ำกว่าหลังคาหลัก
    s.box('roof', BX, BY, base + 14.5, BW, BD, .8)
    for q in (-1, 1): s.box('trim', BX, BY + q * (BD / 2 - .4), base + 14.5, BW, .8, 1.8); s.box('trim', BX + q * (BW / 2 - .4), BY, base + 14.5, .8, BD, 1.8)
    s.windows('accent', BX - BW / 2 + 6, BY - BD / 2 + 1, BX + BW / 2 - 6, BY - BD / 2 + 1, base + 3, 8, 14, .3)
    # มุขหน้า: ซุ้มโค้งกระจกทอง 3 ช่อง ใต้หลังคายื่น
    fy = FY + FD / 2 - 9; s.box('wall', FX, (fy + MY + MD / 2) / 2 - 4, base, FW - 6, fy - MY - MD / 2 + 8, 15.5)
    for x, w, h in [(-13.5, 9.5, 9.5), (0, 11.5, 12), (13.5, 9.5, 9.5)]:
        n = 14; pr = [(-w / 2, 0), (w / 2, 0)] + [(w / 2 * math.cos(math.pi * i / n), h - w / 2 + w / 2 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        s.prism('glass', pr, 0, .5, Matrix.Translation((FX + x, fy, base)))
        for k in range(-2, 3): s.box('trim', FX + x + k * w / 5, fy + .6, base, .22, .2, h * .72)
        s.box('trim', FX + x, fy + .6, base + h * .5, w, .2, .22)
    s.box('trim', FX, FY + 1, ztop - .4, FW + 2, FD + 2, 1.7); s.box('roof', FX, FY + 1, ztop + 1.3, FW, FD, .5)
    for i in range(6): s.box('trim', FX, FY + FD / 2 - .6 - i * .1, 0, FW - 14, .8 + i * .7, 1.6 - i * .26)
    s.export('B01')

os.makedirs(PREVIEW, exist_ok=True) if PREVIEW else None
for code in WANT or ['B36', 'B39', 'B24', 'B01']: globals()[code]()
