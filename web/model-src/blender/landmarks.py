"""ปั้นอาคารสัญลักษณ์ใน Blender แบบไม่เปิดหน้าต่าง → public/models/<รหัส>.glb
รัน:  blender -b --factory-startup -P model-src/blender/landmarks.py -- [B36 B39 ...] [--preview โฟลเดอร์]
อ้างอิงรูปทรงและสีจากรูปอาคารบน map.vru.ac.th + ภาพถ่ายทางอากาศ (ดูอ้างอิงเท่านั้น ไม่ได้นำรูปมาใช้)
หน่วยเมตร · x = ขวาของแผนผัง (ทิศใต้), y = บนของแผนผัง (ถนนพหลโยธิน ทิศตะวันออก), z = ขึ้น (ส่งออกแล้ว +Z ของ glTF = ล่างของแผนผัง)"""
import bpy, bmesh, json, math, os, struct, sys
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'models'))
PT = 0.77  # 1 pt ของแผนผัง = 0.77 ม.
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
WANT = [a for a in argv if a[0] in 'BU' and len(a) <= 3]

class Model:
    def __init__(s, colors, floors, fh):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s.bm = {k: bmesh.new() for k in colors}; s.colors = colors; s.signs = []  # ชื่อวัสดุเติมเลขท้ายได้ เช่น wall2 (ส่งออกเป็น wall)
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
    def hexa(s, m, v): s.poly(m, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], v)
    def extr(s, m, pts, z0, h, caps=True):
        """ผังพื้น (x,y) ยกขึ้นตั้ง"""
        n = len(pts); s.poly(m, ([tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] if caps else []) + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [(x, y, z0) for x, y in pts] + [(x, y, z0 + h) for x, y in pts])
    def sign(s, png, corners):
        """ป้ายข้อความ: มุมล่างซ้าย ล่างขวา บนขวา บนซ้าย (มองจากด้านนอก)"""
        s.signs.append((png, corners))
    def export(s, code):
        mats = []
        for k, c in s.colors.items():
            mt = bpy.data.materials.new(k); mt.use_nodes = True; p = next(n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            col, rough, metal = c if isinstance(c, tuple) else (c, .8, 0)
            rgb = [int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)]; p.inputs['Base Color'].default_value = [*(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb), 1]
            p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; mt.diffuse_color = p.inputs['Base Color'].default_value
            bm = s.bm[k]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(k); bm.to_mesh(me); bm.free(); me.materials.append(mt)
            bpy.context.collection.objects.link(bpy.data.objects.new(k, me)); mats.append(me)
        for i, (png, cs) in enumerate(s.signs):
            mt = bpy.data.materials.new('accent9%d' % i); mt.use_nodes = True; nt = mt.node_tree; p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Roughness'].default_value = .8
            tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.join(HERE, '..', 'signs', png)); nt.links.new(tx.outputs['Color'], p.inputs['Base Color'])
            me = bpy.data.meshes.new('sign%d' % i); me.from_pydata(cs, [], [(0, 1, 2, 3)]); uv = me.uv_layers.new()
            for k, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[k].uv = c
            me.materials.append(mt); bpy.context.collection.objects.link(bpy.data.objects.new('sign%d' % i, me)); mats.append(me)
        # origin = กลาง footprint
        pts = [v.co for m in mats for v in m.vertices]; cx = (min(p.x for p in pts) + max(p.x for p in pts)) / 2; cy = (min(p.y for p in pts) + max(p.y for p in pts)) / 2; z0 = min(p.z for p in pts)
        for m in mats: m.transform(Matrix.Translation((-cx, -cy, -z0)))
        f = os.path.join(OUT, code + '.glb')
        bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_yup=True, export_extras=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_animations=False)
        rename(f)
        print('OUT', code, round(os.path.getsize(f) / 1024), 'KB', sum(len(p.vertices) - 2 for m in mats for p in m.polygons), 'tris', [round(max(getattr(p, a) for p in pts) - min(getattr(p, a) for p in pts), 1) for a in 'xyz'])
        if PREVIEW: s.preview(code)
    def preview(s, code):
        sc = bpy.context.scene; obs = [o for o in sc.objects if o.type == 'MESH']; R = max(max(o.dimensions) for o in obs)
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.6, .75, .9, 1); bg.inputs[1].default_value = .8
        l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 3.5; l.rotation_euler = (.8, .2, SUNZ.get(code, 0)); sc.collection.objects.link(l)
        c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; v = Vector(VIEW.get(code, (.7, 1, .55))).normalized(); c.location = v * R * 1.75 + Vector((0, 0, R * .12)); c.data.clip_end = 5000
        c.rotation_euler = (Vector((0, 0, R * .1)) - c.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = 640, 400; sc.render.filepath = os.path.join(PREVIEW, code + '.png'); bpy.ops.render.render(write_still=True)

def rename(f):
    """ชื่อวัสดุในไฟล์ให้เหลือแค่ wall/roof/glass/trim/accent ตามข้อตกลงโมเดล"""
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); rest = b[20 + n:]
    for m in j.get('materials', []): m['name'] = m['name'].rstrip('0123456789.')
    t = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); t += b' ' * (-len(t) % 4)
    open(f, 'wb').write(b'glTF' + struct.pack('<II', 2, 20 + len(t) + len(rest)) + struct.pack('<I', len(t)) + b'JSON' + t + rest)

class Wall:
    """ผนังจาก (x0,y0) ไป (x1,y1) ด้านนอก = ขวามือของทิศเดิน · u = ระยะตามผนัง, o = ระยะยื่นออก"""
    def __init__(w, s, x0, y0, x1, y1):
        w.s, w.x0, w.y0 = s, x0, y0; w.L = math.hypot(x1 - x0, y1 - y0); w.a = math.atan2(y1 - y0, x1 - x0); w.dx, w.dy = math.cos(w.a), math.sin(w.a); w.nx, w.ny = w.dy, -w.dx
    def at(w, u, o, z=None): p = (w.x0 + w.dx * u + w.nx * o, w.y0 + w.dy * u + w.ny * o); return p if z is None else (*p, z)
    def box(w, m, u0, u1, z0, z1, o0, o1, faces='ftbs'):
        """กล่องติดผนัง ไม่สร้างด้านหลัง · faces: f หน้า, t บน, b ล่าง, s ข้าง"""
        F = {'f': [(0, 1, 5, 4)], 't': [(4, 5, 6, 7)], 'b': [(3, 2, 1, 0)], 's': [(1, 2, 6, 5), (3, 0, 4, 7)]}
        w.s.poly(m, sum((F[c] for c in faces), []), [w.at(u0, o1, z0), w.at(u1, o1, z0), w.at(u1, o0, z0), w.at(u0, o0, z0), w.at(u0, o1, z1), w.at(u1, o1, z1), w.at(u1, o0, z1), w.at(u0, o0, z1)])
    def slab(w, m, u0, u1, z, o0, o1, dz=0, t=.12): # แผ่นเอียง (ปลายนอกสูงต่างจากปลายใน dz)
        w.s.hexa(m, [w.at(u0, o1, z + dz), w.at(u1, o1, z + dz), w.at(u1, o0, z), w.at(u0, o0, z), w.at(u0, o1, z + dz + t), w.at(u1, o1, z + dz + t), w.at(u1, o0, z + t), w.at(u0, o0, z + t)])
    def panes(w, u0, u1, z0, z1, n, o=0, frame='trim', bar=.09, g='glass', mid=None):
        """กระจกแผ่นเดียว + กรอบตั้ง n ช่อง + เส้นนอน"""
        w.box(g, u0, u1, z0, z1, o, o + .06, 'f')
        for i in range(n + 1): u = u0 + (u1 - u0) * i / n; w.box(frame, u - bar / 2, u + bar / 2, z0, z1, o, o + .14, 'fs')
        for z in (z0, z1) + ((mid,) if mid else ()): w.box(frame, u0, u1, z - bar / 2, z + bar / 2, o, o + .14, 'ft')
    def arch(w, m, u0, u1, z0, z1, spring, o0, o1, rise=None, side=.35, seg=8):
        """ผนังมีช่องโค้ง: ขอบข้าง side, เริ่มโค้งที่ spring"""
        a, b = u0 + side, u1 - side; r = (b - a) / 2; rise = rise or r; c = (a + b) / 2
        top = [(c - r * math.cos(math.pi * i / seg), spring + rise * math.sin(math.pi * i / seg)) for i in range(seg + 1)]
        w.box(m, u0, a, z0, spring, o0, o1); w.box(m, b, u1, z0, spring, o0, o1)
        for (p, zp), (q, zq) in zip([(u0, spring)] + top, top + [(u1, spring)]):
            if q - p < 1e-6: continue
            w.s.hexa(m, [w.at(p, o1, zp), w.at(q, o1, zq), w.at(q, o0, zq), w.at(p, o0, zp), w.at(p, o1, z1), w.at(q, o1, z1), w.at(q, o0, z1), w.at(p, o0, z1)])
    def sign(w, png, u0, u1, z0, z1, o): w.s.sign(png, [w.at(u0, o, z0), w.at(u1, o, z0), w.at(u1, o, z1), w.at(u0, o, z1)])

def parapet(s, m, x0, y0, x1, y1, z, h=1.0, t=.3):
    cx, cy, w, d = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    for q in (-1, 1): s.box(m, cx, cy + q * (d - t) / 2, z, w, t, h); s.box(m, cx + q * (w - t) / 2, cy, z, t, d, h)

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
    s = Model({'wall': ('#b05a34', .75, 0), 'roof': ('#e07c45', .75, 0), 'glass': ('#5a3a2a', .5, 0), 'trim': ('#8a3c22', .7, 0), 'accent': ('#e9e6de', .85, 0)}, 1, 4.2)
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
        for wa in (Wall(s, x - w / 2, cy - d / 2, x + w / 2, cy - d / 2), Wall(s, x + w / 2, cy - d / 2, x + w / 2, cy + d / 2), Wall(s, x + w / 2, cy + d / 2, x - w / 2, cy + d / 2), Wall(s, x - w / 2, cy + d / 2, x - w / 2, cy - d / 2)):
            k = round(wa.L / .8) # ฝาปะกน
            for i in range(k + 1): wa.box('trim', i * wa.L / k - .06, i * wa.L / k + .06, z1, z1 + 3.1, 0, .09, 'fs')
            for zz in (.05, .75, 2.5): wa.box('trim', 0, wa.L, z1 + zz, z1 + zz + .12, 0, .1, 'ft')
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
            L = math.hypot(a[2] - a[0], a[3] - a[1]); n2 = max(1, round(L / bay)); w2 = Wall(s, *a); p2 = L / n2
            for j in range(n2): w2.panes(j * p2 + .4, (j + 1) * p2 - .4, zz + .95, zz + 2.75, 3, .02, bar=.08, mid=zz + 2.2)
            w2.box('wall', 0, L, zz - .1, zz + .85, 0, .35); w2.box('trim', 0, L, zz + .85, zz + .95, 0, .42)

def B39():
    s = Model({'wall': ('#f1f0ec', .8, 0), 'roof': ('#8e3b34', .75, 0), 'glass': ('#4c7390', .25, .2), 'trim': ('#ffffff', .8, 0), 'accent': ('#2f7a4c', .6, 0), 'accent2': ('#cf8560', .85, 0)}, 5, 3.6)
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
    for (x, y, w, h, n) in ((301, 1284, 19.5, 30, 5), (301, 1331, 19.5, 30, 5), (290, 1284, 11, 20, 4), (290, 1342, 11, 19, 4)): # แผงอิฐส้มที่มุมปลายปีก
        x0, x1, y1, y0 = (x - ox) * PT, (x + w - ox) * PT, -(y - oy) * PT, -(y + h - oy) * PT; top = y > oy; W0 = Wall(s, x0, y0, x1, y0) if top else Wall(s, x1, y1, x0, y1)
        W0.box('accent2', W0.L * .36, W0.L * .64, .6, n * 3.6 - .5, .35, .5)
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
    for z in (.35, 4.05, 8.0): # คิ้วปูน
        s.box('trim', -3, 0, z, W - 7.7, D - 6.7, .22); s.box('trim', W / 2 - 5, 0, z, 7.3, 8.9, .22)
        for q in (-1, 1): s.box('trim', 2.5, q * (D / 2 - 3.2), z, 12.3, 6.7, .22)
    s.sign('sign_B24.png', [(W / 2 - 1.46, -2.6, 5.05 - .75), (W / 2 - 1.46, 2.6, 5.05 - .75), (W / 2 - 1.46, 2.6, 5.05 + 1.0 - .75 + .5), (W / 2 - 1.46, -2.6, 5.05 + 1.0 - .75 + .5)])
    for q in (-1, 1): s.cyl('trim', 8.5, q * (D / 2 - .1), 9.4, .16, .9, 8, .02)
    s.export('B24')

def B01():
    """หอประชุม 80 ปี: ผังขั้นบันไดตามภาพดาวเทียม 5 มี.ค. 2569 (ตัวหลัก 160×108, หลัง 133×51, มุขหน้า 62×29 pt) · หน้าตาตามภาพออกแบบ"""
    s = Model({'wall': ('#e9e6df', .8, 0), 'roof': ('#dfe3e2', .6, .1), 'glass': ('#c79a45', .3, .25), 'trim': ('#ffffff', .75, 0), 'glass2': ('#465a6b', .3, .2)}, 3, 7)
    def R(x, y, w, h): return (x + w / 2 - 395) * PT, -(y + h / 2 - 394) * PT, w * PT, h * PT
    MX, MY, MW, MD = R(315, 329, 160, 108); BX, BY, BW, BD = R(332, 437, 133, 51); FX, FY, FW, FD = R(363, 300, 62, 29)
    H, base = 19, 1.6
    for x, y, w, d in ((MX, MY, MW, MD), (BX, BY, BW, BD), (FX, FY, FW, FD)): s.box('wall', x, y, 0, w - 1, d - 1, base)
    s.box('glass2', MX, MY, base, MW - 20, MD - 18, H - 3); s.box('wall', BX, BY + 3, base, BW - 8, BD - 4, 14.5) # ตัวอาคารกระจกเข้มหลังแนวเสา + ปีกหลังทึบ
    # เสาร่มคอนกรีตขาว: โคนเล็ก บานออกรับหลังคา
    def tree(x, y, h=H, r=6.2):
        s.cyl('trim', x, y, base, .95, h * .52, 12); z = base + h * .52; pr = [(.95, 0), (1.02, .06), (1.2, .12), (1.55, .18), (2.1, .24), (2.95, .3), (4.1, .355), (5.2, .39), (r, .42)]
        for (r0, a), (r1, b) in zip(pr, pr[1:]): s.cyl('trim', x, y, z + a * h, r0, (b - a) * h, 16, r1)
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
    s.windows('glass2', BX - BW / 2 + 6, BY - BD / 2 + 1, BX + BW / 2 - 6, BY - BD / 2 + 1, base + 3, 8, 14, .3)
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

def B12():
    """อาคาร 75 ปี: ปีกระแนงขาวสองข้าง หอกระจกโค้ง ระเบียงกล่องยื่น หลังคาโค้งทางเข้า (ด้านหน้า = ทิศเหนือ −x)"""
    s = Model({'wall': ('#f6efd4', .85, 0), 'trim': ('#faf8f1', .8, 0), 'glass': ('#36547a', .25, .15), 'accent': ('#9b8a72', .7, .1), 'roof': ('#94aa8c', .85, 0), 'trim2': ('#d9d6c8', .7, 0), 'wall2': ('#cfc39c', .9, 0), 'roof2': ('#cbbfa8', .8, 0)}, 10, 3.4)
    FH, N, L = 3.4, 10, 68.5; H = FH * N; xf, xb = 0, 11.6; ym = L / 2
    s.box('wall', (xf + xb) / 2, 0, 0, xb - xf, L, H)
    F = Wall(s, xf, ym, xf, -ym); BK = Wall(s, xb, -ym, xb, ym)
    def wing(w, u0, u1, signs=None, first=1):
        n = max(1, round((u1 - u0) / 4.3)); p = (u1 - u0) / n
        for f in range(first, N):
            z = f * FH; w.box('trim', u0, u1, z - .55, z + .85, 0, .5) # แถบระแนงขาว
            for k in range(3): w.box('trim2', u0, u1, z - .3 + k * .38, z - .24 + k * .38, .5, .56, 'ft')
            for i in range(n): w.panes(u0 + i * p + .35, u0 + (i + 1) * p - .35, z + .95, z + 2.75, 4, .02, bar=.07, mid=z + 2.2)
        for i in range(n + 1): u = min(max(u0 + i * p, u0 + .22), u1 - .22); w.box('wall', u - .22, u + .22, FH, H, 0, .3)
        w.box('trim', u0, u1, H - .45, H + .5, 0, .6)
    wing(F, .8, 28.2); wing(F, 48.2, L - .8); wing(BK, .8, L - .8)
    def arcade(w, u0, u1):
        n = max(1, round((u1 - u0) / 4.6)); p = (u1 - u0) / n
        for i in range(n): w.panes(u0 + i * p + .4, u0 + (i + 1) * p - .4, .5, 3.1, 4, .02, 'trim2', .07, mid=2.3); w.arch('wall', u0 + i * p, u0 + (i + 1) * p, 0, FH - .3, 2.0, .15, .55, 1.0)
        w.box('wall', u0, u1, FH - .5, FH - .3, 0, .75)
    arcade(F, .8, 28.2); arcade(F, 48.2, L - .8); arcade(BK, .8, L - .8)
    # ระเบียงกล่อง + ช่องกระจกเรียบ + หอโค้ง
    for u in (28.6, 34.0, 37.9, 47.8): F.box('wall', u - .4, u + .4, 0, H + 1.2, 0, .9)
    UC, R, DP = 42.85, 4.6, 2.5; seg = 12; arc = lambda r, d: [F.at(UC - r * math.cos(math.pi * i / seg), .5 + d * math.sin(math.pi * i / seg)) for i in range(seg + 1)]
    for f in range(N):
        z = f * FH
        if f:
            F.box('wall', 28.9, 33.7, z - .25, z + 1.0, 0, 2.3); F.box('wall2', 29.2, 33.4, z + .15, z + 1.01, .1, 2.0) # กล่องระเบียง
            F.panes(34.4, 37.5, z + .95, z + 2.95, 3, .05, mid=z + 2.3); F.box('wall', 34.2, 37.7, z - .3, z + .85, 0, .6)
            F.panes(29.2, 33.4, z + .9, z + 2.6, 4, .03)
        if f >= 1:
            s.extr('glass', arc(R - .25, DP - .25), z + .8, FH - 1.0, False); s.extr('wall', arc(R, DP), z - .3, 1.15)
            for i in range(1, seg): x, y = arc(R - .2, DP - .2)[i]; s.box('trim', x, y, z + .8, .1, .1, FH - 1.0, F.a)
            s.extr('trim', arc(R - .2, DP - .2), z + 2.1, .08)
    s.extr('wall', arc(R + .15, DP + .15), H - .3, 1.7); F.box('wall', 28.2, 48.2, H - .3, H + 1.2, 0, .9)
    F.box('glass', 34.6, 47.4, .2, 3.0, .02, .1)
    for i in range(9): F.box('trim2', 34.6 + i * 1.6 - .05, 34.6 + i * 1.6 + .05, .2, 3.0, .1, .2)
    # หลังคาโค้งโครงเหล็กหน้าทางเข้า
    F.box('wall', 33.4, 48.4, 3.15, 3.95, 0, 3.6)
    for u in (34.2, 41, 47.6): F.box('wall', u - .25, u + .25, 0, 3.2, 3.0, 3.5)
    n = 12; W2, RS = 8.6, 2.5; c0 = [(UC - 1.5 - W2 * math.cos(math.pi * i / n), 4.1 + RS * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for (p, zp), (q, zq) in zip(c0, c0[1:]): s.hexa('accent', [F.at(p, 4.2, zp), F.at(q, 4.2, zq), F.at(q, .4, zq), F.at(p, .4, zp), F.at(p, 4.2, zp + .14), F.at(q, 4.2, zq + .14), F.at(q, .4, zq + .14), F.at(p, .4, zp + .14)])
    for i in range(1, n): F.box('accent', c0[i][0] - .05, c0[i][0] + .05, 4.0, c0[i][1], 4.0, 4.1)
    F.box('accent', c0[0][0], c0[-1][0], 3.98, 4.12, 3.95, 4.15)
    # ด้านสกัด: ช่องบันไดกลาง + หน้าต่างเล็ก
    for w in (Wall(s, xb, ym, xf, ym), Wall(s, xf, -ym, xb, -ym)):
        for f in range(N):
            z = f * FH; w.box('wall', 0, w.L, z - .12, z + .12, 0, .16)
            w.box('wall2', 4.2, 7.4, z + .9, z + 2.9, .0, .04); w.box('trim', 4.0, 7.6, z + .3, z + 1.05, 0, .5); w.panes(9, 10.6, z + 1.1, z + 2.6, 2, .02); w.panes(1, 2.6, z + 1.1, z + 2.6, 2, .02)
        w.box('wall', 0, .5, 0, H, 0, .3); w.box('wall', w.L - .5, w.L, 0, H, 0, .3)
    # ดาดฟ้า
    s.box('roof', (xf + xb) / 2, 0, H, xb - .6, L - .6, .12); parapet(s, 'wall', xf, -ym, xb, ym, H, 1.1)
    s.box('wall', 6.4, -8, H, 8, 12, 3.2); s.box('roof2', 6.4, -8, H + 3.2, 8.8, 12.8, .3); s.gable('roof2', 6.2, 16, H + .1, 9, 22, 1.6, 0, .2); s.box('trim', 7, -24, H, 5, 7, 2.4)
    for y in (-15.5, -17.5): s.cyl('trim2', 8.5, y, H + .6, .8, 1.8, 14)
    F.sign('sign_B12_1.png', 50.5, 63.5, 5 * FH - .42, 5 * FH + .77, .57); F.sign('sign_B12_2.png', 50.5, 63.5, 4 * FH - .42, 4 * FH + .77, .57)
    s.export('B12')

def B02():
    """อาคาร 100 ปี: ระเบียงแถบขาวทุกชั้น คอมเพรสเซอร์เรียงแถว หอทึบสูงด้านตะวันตก (ด้านหน้า = ทิศเหนือ −x)"""
    s = Model({'wall': ('#f3f5f6', .8, 0), 'trim': ('#ffffff', .75, 0), 'glass': ('#4f8792', .3, .15), 'accent': ('#6a767d', .7, .1), 'roof': ('#c9ccca', .85, 0), 'trim2': ('#d3d9db', .7, 0), 'roof2': ('#8b979f', .6, .3), 'accent2': ('#394349', .8, 0)}, 16, 3.3)
    FH, N = 3.3, 16; H = FH * N; x0, x1, y0, y1 = 0, 30.5, -18.0, 30.4; YW = -30.4
    s.box('wall', (x0 + x1) / 2, (y0 + y1) / 2, 0, x1 - x0, y1 - y0, H); s.box('wall', 19.5, (YW + y0) / 2, 0, 22, y0 - YW, H)
    s.box('trim', 5.2, (YW + y0) / 2 + .4, 0, 11.4, y0 - YW + .8, H + 9) # หอทึบ
    parapet(s, 'trim', -.5, YW, 10.9, y0 + .8, H + 9, .9, .35)
    F = Wall(s, x0, y1, x0, y0 + .8); BK = Wall(s, x1, YW, x1, y1); E = Wall(s, x1, y1, x0, y1); WW = Wall(s, 10.9, YW, x1, YW)
    for w in (F, BK):
        n = round(w.L / 4.6); p = w.L / n
        for f in range(1, N):
            z = f * FH; w.box('trim', 0, w.L, z - .35, z + .15, 0, 1.5); w.box('wall', 0, w.L, z + .15, z + .8, 1.32, 1.5); w.box('trim2', 0, w.L, z + .8, z + .86, 1.28, 1.54)
            w.box('glass', .3, w.L - .3, z + .85, z + 2.65, .02, .08)
            for i in range(2 * n + 1):
                u = min(max(i * p / 2, .2), w.L - .2); w.box('trim', u - (.05 if i % 2 else .22), u + (.05 if i % 2 else .22), z + .15, z + 2.95, 0, .14 if i % 2 else .5, 'fs')
                if i < 2 * n: v = (i + .28 + .2 * (i % 3 == 0)) * p / 2; w.box('trim2', v, v + .95, z + .82, z + 1.45, .75, 1.2, 'fts'); w.box('accent2', v + .12, v + .5, z + .92, z + 1.35, 1.2, 1.23, 'f')
        w.box('trim', 0, w.L, H - .5, H + 1.3, 0, 1.6); w.box('accent2', .3, w.L - .3, .2, 2.7, .02, .1)
        for i in range(n + 1): u = min(max(i * p, .35), w.L - .35); w.box('wall', u - .35, u + .35, 0, FH - .3, .6, 1.3)
    for w, us in ((E, (3, 11.5, 20)), (WW, (4, 11.5))):
        for f in range(1, N):
            z = f * FH; w.box('trim', 0, w.L, z - .15, z + .1, 0, .18)
            for u in us: w.panes(u, u + 3.4, z + 1, z + 2.6, 3, .02)
    TW = Wall(s, -.5, y0 + .8, -.5, YW) # หน้าหอทึบ: เส้นแบ่งแผ่นจาง ๆ
    for f in range(2, N + 3, 2): TW.box('trim2', 0, TW.L, f * FH, f * FH + .06, 0, .02)
    # ดาดฟ้า: ห้องเครื่องหลังคาลาด หอผึ่งเย็น เสาสัญญาณ
    s.box('roof', 15.2, 0, H, x1 - .6, 60, .12); parapet(s, 'trim', x0, YW, x1, y1, H, 1.2, .35)
    s.box('wall', 7, -12.5, H, 11, 9, 4.2); s.hip('roof2', 7, -12.5, H + 4.2, 11, 9, 3, .4)
    s.box('accent', 17, -25, H + .1, 11, 8, 2.6)
    for i in range(4):
        for j in (0, 1): s.cyl('trim2', 13 + i * 2.7, -27 + j * 4, H + 2.7, 1.15, .7, 14); s.cyl('accent2', 13 + i * 2.7, -27 + j * 4, H + 3.4, .95, .05, 14)
    s.box('trim', 21, 14, H, 9, 12, 2.6)
    for y in (27, 14, 1):
        for k in range(3): a = k * 2.1; s.box('trim2', 1.2 + math.cos(a) * .5, y + math.sin(a) * .5, H + 1.4, .22, .22, 3.6)
    # อาคารเตี้ยด้านเหนือ + หลังคาเมทัลชีทเหนือทางเข้า
    for ya, yb, h in ((-29.5, -17, 3), (13.5, 30, 3)):
        s.box('wall', -7, (ya + yb) / 2, 0, 11, yb - ya, h * FH + .6); s.box('roof', -7, (ya + yb) / 2, h * FH + .6, 10.4, yb - ya - .6, .1); parapet(s, 'trim', -12.5, ya, -1.5, yb, h * FH + .6, .7)
        for w in (Wall(s, -12.5, yb, -12.5, ya), Wall(s, -1.5, yb, -12.5, yb), Wall(s, -12.5, ya, -1.5, ya)):
            for f in range(h):
                w.box('trim', 0, w.L, f * FH + FH - .2, f * FH + FH + .1, 0, .35); k = max(1, round(w.L / 3.6))
                for i in range(k): w.panes(i * w.L / k + .5, (i + 1) * w.L / k - .5, f * FH + .95, f * FH + 2.6, 3, .02)
    s.hexa('roof2', [(-12, -16.5, 4.6), (-1.6, -16.5, 5.6), (-1.6, 13, 5.6), (-12, 13, 4.6), (-12, -16.5, 4.85), (-1.6, -16.5, 5.85), (-1.6, 13, 5.85), (-12, 13, 4.85)])
    for i in range(24): y = -16 + i * 1.24; s.hexa('trim2', [(-12, y, 4.85), (-1.6, y, 5.85), (-1.6, y + .1, 5.85), (-12, y + .1, 4.85), (-12, y, 4.95), (-1.6, y, 5.95), (-1.6, y + .1, 5.95), (-12, y + .1, 4.95)])
    for i in range(6): s.cyl('trim2', -11.4, -15.6 + i * 5.6, 0, .2, 4.7, 8)
    s.export('B02')

def B29():
    """อาคารเรียนรวมวิทยาศาสตร์: แถบฟ้าอ่อนยื่นทุกชั้น ป้ายชื่อ หลังคาน้ำตาลหน้าทางเข้า กระจกเอียงชั้นล่าง (ด้านหน้า = ทิศใต้ +x)"""
    s = Model({'wall': ('#f3f5f5', .8, 0), 'trim': ('#a7cdd2', .55, .05), 'glass': ('#4b7288', .3, .15), 'accent': ('#a8623c', .55, .1), 'roof': ('#cfc8bb', .9, 0), 'trim2': ('#ffffff', .75, 0), 'roof2': ('#b9d5ea', .6, .1), 'accent2': ('#24292d', .6, .1), 'glass2': ('#2f7fb8', .2, .15), 'trim3': ('#6f9d94', .6, 0)}, 6, 4.0)
    FH, N = 4.0, 6; H = FH * N; xb, xf, L = 0, 28.4, 73.0; ym = L / 2
    s.box('wall', (xb + xf) / 2, 0, 0, xf - xb, L, H)
    F = Wall(s, xf, -ym, xf, ym); BK = Wall(s, xb, ym, xb, -ym)
    def bands(w, u0, u1, fs, col=5.4):
        n = max(1, round((u1 - u0) / col)); p = (u1 - u0) / n
        for f in fs:
            z = f * FH; w.box('trim', u0, u1, z - .35, z + 1.25, 0, 1.3); w.box('trim2', u0, u1, z + 1.25, z + 1.33, 0, 1.36)
            for i in range(n):
                w.panes(u0 + i * p + .5, u0 + (i + 1) * p - .5, z + 1.35, z + 2.9, 6, .02, bar=.07, mid=z + 2.3)
        for i in range(n + 1): u = min(max(u0 + i * p, u0 + .25), u1 - .25); w.box('wall', u - .25, u + .25, fs[0] * FH, (fs[-1] + 1) * FH, 0, .8)
    bands(F, .4, 32.6, range(1, 6)); bands(BK, .4, 34, range(1, 6)); bands(BK, 44, L - .4, range(1, 6))
    for w, u0, u1 in ((F, .4, 32.6), (BK, .4, 34), (BK, 44, L - .4)):
        n = round((u1 - u0) / 5.4)
        for i in range(n): w.panes(u0 + (i + .1) * (u1 - u0) / n, u0 + (i + .9) * (u1 - u0) / n, 1.0, 2.9, 6, .02, bar=.07, mid=2.3)
    F.sign('sign_B29_1.png', 6, 22, 4 * FH - .2, 4 * FH + 1.1, 1.32); F.sign('sign_B29_2.png', 6, 22, 3 * FH - .2, 3 * FH + 1.1, 1.32)
    for i in range(3): F.box('accent2', 2.2 + i * 1.7, 3.0 + i * 1.7, 1.4, 5.4, 1.4, 2.2); F.box('accent2', 2.2 + i * 1.7, 3.0 + i * 1.7, 5.4, 6.2, 1.4, 3.0)
    # ช่องทางเข้า: ผนังขาวทึบ + โถงเปิด + หลังคายื่นน้ำตาล
    F.box('trim2', 32.6, 40.4, 0, H + .8, 0, .5)
    for f in range(1, 4): F.box('accent2', 34.6, 38.6, f * FH + 1.3, f * FH + 3.1, .5, .52); F.box('trim2', 34.4, 38.8, f * FH + .3, f * FH + 1.3, .5, .9)
    F.box('glass', 33.4, 39.6, .6, 3.6, .5, .55); [F.box('trim2', 33.4 + i * 1.24 - .05, 33.4 + i * 1.24 + .05, .6, 3.6, .55, .65, 'fs') for i in range(6)]
    F.s.hexa('accent', [F.at(31.4, 6.3, 4.5), F.at(43.6, 6.3, 4.5), F.at(43.6, 0, 4.1), F.at(31.4, 0, 4.1), F.at(31.4, 6.3, 5.9), F.at(43.6, 6.3, 5.9), F.at(43.6, 0, 5.9), F.at(31.4, 0, 5.9)])
    F.box('trim2', 42, 43.4, 0, 4.2, 3.6, 5)
    for i in range(4): F.box('roof', 33 , 41, 0, .6 - i * .15, 0, 1.6 + i * .5)
    # ปีกตะวันออก: แถบฟ้า 3 ชั้น + ช่องแสงตั้งกรอบเขียว + กระจกเอียง
    bands(F, 41.2, L - .4, range(1, 4)); F.box('trim', 40.6, 41.5, FH - .3, 4 * FH + .6, 0, 1.4); F.box('trim', 40.6, L, 4 * FH - .3, 4 * FH + .7, 0, 1.4); F.box('trim', L - .9, L, FH - .3, 4 * FH + .6, 0, 1.4)
    F.box('trim2', 40.6, L, 4 * FH + .7, H + .8, 0, .8)
    for i in range(8): u = 43.6 + i * 3.75; F.box('trim3', u - .55, u + .55, 4 * FH + 1.6, H - .3, .8, 1.25); F.box('glass', u - .3, u + .3, 4 * FH + 1.9, H - .6, 1.25, 1.28)
    n = 20
    for i in range(n):
        a, b = 43.8 + i * 28.6 / n, 43.8 + (i + 1) * 28.6 / n
        for m, z0, z1, o0, o1 in (('glass', .7, 2.1, .4, .95), ('glass2', 2.1, 3.5, .95, 1.55)): F.s.hexa(m, [F.at(a, o0, z0), F.at(b - .1, o0, z0), F.at(b - .1, 0, z0), F.at(a, 0, z0), F.at(a, o1, z1), F.at(b - .1, o1, z1), F.at(b - .1, 0, z1), F.at(a, 0, z1)])
        F.s.hexa('accent2', [F.at(b - .12, .5, .6), F.at(b, .5, .6), F.at(b, 0, .6), F.at(b - .12, 0, .6), F.at(b - .12, 1.65, 3.6), F.at(b, 1.65, 3.6), F.at(b, 0, 3.6), F.at(b - .12, 0, 3.6)])
    # ด้านหลัง: ช่องบันไดกระจกสูง · ด้านสกัด: แถบฟ้าตั้ง + หน้าต่าง
    BK.box('trim', 34, 44, 0, H + .6, 0, .9); BK.box('glass', 35.4, 42.6, 1, H - .8, .9, .95); [BK.box('trim2', 35.4, 42.6, 1 + k * 2, 1.12 + k * 2, .95, 1.1, 'ft') for k in range(12)]; [BK.box('trim2', u - .06, u + .06, 1, H - .8, .95, 1.1, 'fs') for u in (37.2, 39, 40.8)]
    for w in (Wall(s, xb, -ym, xf, -ym), Wall(s, xf, ym, xb, ym)):
        w.box('trim', 12.5, 15.6, 0, H + .6, 0, .5)
        for f in range(N):
            w.box('trim2', 0, w.L, f * FH + FH - .2, f * FH + FH + .1, 0, .2)
            for u in (2, 7.2, 17.6, 22.8): w.panes(u, u + 3.6, f * FH + 1.1, f * FH + 2.8, 4, .02, bar=.07)
    s.box('roof', (xb + xf) / 2, 0, H, xf - .6, L - .6, .1); parapet(s, 'trim2', xb, -ym, xf, ym, H, 1.2, .35)
    s.box('trim2', 9, 19, H, 16, 26, 3.4); s.box('roof2', 9, 19, H + 3.4, 17, 27, .35); s.box('wall', 21, -20, H, 7, 9, 2.8)
    for i in range(6): s.box('trim2', 22, 2 + i * 1.8, H + .1, 1.6, 1.1, 1.3)
    s.export('B29')

def B58():
    """อาคาร 50 ปี: ชั้นล่างโล่งเสาเรียง ราวกันตก ชั้นบนหุ้มระแนงไม้ตั้ง มุมอาคารระแนงยาวถึงพื้น"""
    s = Model({'wall': ('#efe3c4', .85, 0), 'accent': ('#e2bd84', .75, 0), 'trim': ('#f4f4ef', .8, 0), 'glass': ('#5d7480', .35, .1), 'roof': ('#f2f5f6', .55, .1), 'accent2': ('#b48b52', .8, 0), 'trim2': ('#b9ab8c', .7, .1), 'accent3': ('#4b4a44', .8, 0)}, 2, 5.0)
    X, Y, FH = 42.0, 24.4, 5.0; a, b = X / 2, Y / 2; Z1, Z2 = 4.2, 9.6
    s.box('trim', 0, 0, 0, X + 1.6, Y + 1.6, .5); s.box('wall', 0, 0, .5, X - 9, Y - 8, 4.2); s.box('wall', 0, 0, Z1 + .3, X - .8, Y - .8, 5.3)
    s.box('trim', 0, 0, Z1, X + .2, Y + .2, .45)
    s.gable('roof', 0, 0, 9.9, Y + .4, X + .4, 1.9, math.pi / 2, .5, 'trim')
    walls = [Wall(s, -a, -b, a, -b), Wall(s, a, -b, a, b), Wall(s, a, b, -a, b), Wall(s, -a, b, -a, -b)]
    for k, w in enumerate(walls):
        n = round(w.L / 4.2)
        for i in range(n + 1): u = min(max(i * w.L / n, .4), w.L - .4); w.box('wall', u - .4, u + .4, .5, Z1 + .2, -.8, 0)
        w.box('trim2', 0, w.L, 1.5, 1.6, -.1, 0); w.box('trim2', 0, w.L, .7, .78, -.1, 0); m = round(w.L / .55)
        for i in range(m): w.box('trim2', i * .55, i * .55 + .06, .7, 1.5, -.08, 0, 'f')
        w.box('accent2', 0, w.L, 5.0, 5.12, .1, .2); w.box('accent2', 0, w.L, 8.9, 9.02, .1, .2)
        q = round(w.L / .42) # ระแนงไม้ตั้ง ขอบล่าง/บนสูงต่ำเป็นช่วง เหมือนของจริง
        for i in range(q):
            u = i * w.L / q; g = i // 9; lo = Z1 - .45 - .35 * ((g * 7) % 3) / 2; hi = Z2 + .25 * ((g * 5) % 4) / 3
            if u < 4.6 or (k in (1, 3) and u > w.L - 4.6): lo = .7
            w.box('accent', u + .05, u + .23, lo, hi, .2, .42, 'fst' if i % 2 else 'fs')
    for i in range(7): s.box('accent3', -15 + i * 5, -(Y - 8) / 2 - .02, 1.2, 3.2, .06, 2.4); s.box('accent3', -15 + i * 5, (Y - 8) / 2 + .02, 1.2, 3.2, .06, 2.4)
    walls[3].sign('sign_B58.png', 6, 11.4, 5.4, 7.7, .5); walls[0].sign('sign_B58.png', X - 11.6, X - 6.2, 5.4, 7.7, .5)
    for i in range(5): s.box('trim', a + .9 + i * .35, 0, 0, .7, 6, .5 - i * .1)
    s.export('B58')

os.makedirs(PREVIEW, exist_ok=True) if PREVIEW else None
for code in WANT or ['B36', 'B39', 'B24', 'B01', 'B12', 'B02', 'B29', 'B58']: globals()[code]()
