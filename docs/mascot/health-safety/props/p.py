import bpy,math,sys,os
from mathutils import Vector
import bmesh
R=math.radians
def reset():
    global sc,col;bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;MATS.clear()
MATS={}
def mat(c,rough=.4,metal=0,noise=.12,em=0):
    k=(c,rough,metal,noise,em)
    if k in MATS:return MATS[k]
    m=bpy.data.materials.new('m');m.use_nodes=True;nt=m.node_tree;b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if em:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=em
    no=nt.nodes.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=3.5;no.inputs['Detail'].default_value=9;tc=nt.nodes.new('ShaderNodeTexCoord');nt.links.new(tc.outputs['Object'],no.inputs['Vector'])
    cr=nt.nodes.new('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.3;cr.color_ramp.elements[0].color=(*[x*(1-noise*2.2) for x in c],1);cr.color_ramp.elements[1].position=.65;cr.color_ramp.elements[1].color=(*c,1)
    nt.links.new(no.outputs['Fac'],cr.inputs['Fac']);nt.links.new(cr.outputs['Color'],b.inputs['Base Color'])
    MATS[k]=m;return m
def fin(o,m,bev=0,smooth=False,seg=3):
    o.data.materials.clear();o.data.materials.append(m)
    if bev:
        q=o.modifiers.new('b','BEVEL');q.width=bev;q.segments=seg;q.limit_method='ANGLE'
    if smooth:
        for p in o.data.polygons:p.use_smooth=True
    return o
def box(c,s,m,rot=(0,0,0),bev=.02):
    bpy.ops.mesh.primitive_cube_add(size=1,location=c,rotation=[R(a) for a in rot]);o=bpy.context.object;o.scale=s;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return fin(o,m,bev)
def cyl(a,b,r,m,r2=None,n=48,bev=0):
    a,b=Vector(a),Vector(b);d=b-a;r2=r if r2 is None else r2
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r2,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler());o=bpy.context.object;fin(o,m,bev)
    for p in o.data.polygons:p.use_smooth=len(p.vertices)==4
    return o
def sph(c,r,m,s=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=c,segments=48,ring_count=24);o=bpy.context.object;o.scale=s;return fin(o,m,0,True)
def tor(c,r,q,m,rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=q,location=c,rotation=[R(a) for a in rot],major_segments=64,minor_segments=20);return fin(bpy.context.object,m,0,True)
def mesh(v,f,m,bev=0,solid=0):
    me=bpy.data.meshes.new('x');me.from_pydata(v,[],f);bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free();o=bpy.data.objects.new('x',me);sc.collection.objects.link(o)
    if solid:
        q=o.modifiers.new('s','SOLIDIFY');q.thickness=solid;q.offset=0
    return fin(o,m,bev)
def prism(pts,y0,y1,m,bev=.02):
    n=len(pts);v=[(x,y0,z) for x,z in pts]+[(x,y1,z) for x,z in pts];return mesh(v,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],m,bev)
F='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def text(s,c,size,m,rot=(90,0,0),ext=.008,sx=1):
    cu=bpy.data.curves.new('t','FONT');cu.body=s;cu.size=size;cu.align_x='CENTER';cu.align_y='CENTER';cu.extrude=ext;cu.font=bpy.data.fonts.load(F);o=bpy.data.objects.new('t',cu);sc.collection.objects.link(o);o.location=c;o.rotation_euler=[R(a) for a in rot];o.scale.x=sx;cu.materials.append(m);return o
W=(.75,.77,.76);BK=(.02,.022,.022);RD=(.72,.02,.02);YL=(.95,.55,.01);GN=(.0,.33,.14);OR=(.9,.18,.01);AL=(.62,.64,.65);WD=(.52,.29,.11);LM=(.35,.75,.0);BL=(.02,.16,.55)
met=lambda c=AL,r=.32:mat(c,r,.9,.1)
def ngon(n,r,off=0):return [(r*math.cos(2*math.pi*i/n+off),r*math.sin(2*math.pi*i/n+off)) for i in range(n)]
def stop():
    cyl((0,.06,0),(0,.06,1.6),.035,met());cyl((0,.06,0),(0,.06,.07),.33,mat(BK),bev=.02)
    t=lambda P:[(x,z+1.55) for x,z in P];prism(t(ngon(8,.62,math.pi/8)),-.02,.03,mat(W,.3));prism(t(ngon(8,.565,math.pi/8)),-.035,0,mat(RD,.3));text('STOP',(0,-.045,1.55),.34,mat(W,.4,0,.02))
def clip():
    box((0,0,.85),(1.15,.06,1.6),mat(WD,.5),bev=.04);box((0,-.04,.8),(1.0,.02,1.36),mat((.85,.86,.84),.7,0,.02),bev=.005);box((0,-.07,1.6),(.5,.09,.14),met(),bev=.03);tor((0,-.05,1.69),.07,.02,met(),(90,0,0))
    text('RISK ASSESSMENT',(0,-.055,1.36),.096,mat(BK,.6),ext=.002)
    for i in range(4):
        z=1.1-i*.24;box((-.37,-.055,z),(.13,.01,.13),mat(GN,.5),bev=.01);text('✓',(-.37,-.064,z),.14,mat(W,.5),ext=.002);box((.1,-.053,z+.03),(.66,.006,.03),mat((.3,.33,.32),.7),bev=0);box((.02,-.053,z-.04),(.5,.006,.03),mat((.5,.53,.52),.7),bev=0)
def crate():
    w=mat(WD,.6,0,.25);d=mat((.36,.19,.07),.65,0,.25)
    box((0,0,.55),(1.2,.86,1.0),d,bev=.01)
    for i in range(5):box((0,-.44,.16+i*.2),(1.2,.04,.185),w,bev=.012);box((-.61,0,.16+i*.2),(.04,.86,.185),w,bev=.012);box((.61,0,.16+i*.2),(.04,.86,.185),w,bev=.012)
    for x in(-.54,.54):box((x,-.475,.56),(.14,.04,1.06),w,bev=.015)
    for y in(-.38,.38):box((-.645,y,.56),(.04,.12,1.06),w,bev=.015);box((.645,y,.56),(.04,.12,1.06),w,bev=.015)
    for z in(.09,1.03):box((0,-.48,z),(1.26,.045,.13),w,bev=.015);box((-.65,0,z),(.045,.9,.13),w,bev=.015)
    box((0,0,1.1),(1.28,.95,.05),w,bev=.015);text('HEAVY',(0,-.475,.57),.27,mat((.6,.02,.01),.6),ext=.004)
def van():
    w=mat((.8,.82,.81),.22,0,.03);g=mat((.02,.03,.035),.08,0,.02);k=mat(BK,.6)
    prism([(-1.7,.32),(1.05,.32),(1.05,1.95),(-1.62,1.95),(-1.7,1.85)],-.62,.62,w,.06)
    prism([(1.0,.32),(1.95,.32),(1.98,.85),(1.6,1.02),(1.28,1.72),(1.0,1.85)],-.6,.6,w,.07)
    prism([(1.12,1.05),(1.53,1.05),(1.25,1.62),(1.12,1.66)],-.615,-.59,g,.01)
    prism([(1.62,1.04),(1.32,1.68),(1.3,1.68),(1.6,1.02)],-.5,.5,g,.005)
    box((0.1,-.622,1.05),(.012,.01,1.35),k,bev=0);box((.95,-.622,1.05),(.012,.01,1.35),k,bev=0);box((.82,-.635,1.0),(.14,.03,.04),k,bev=.01)
    box((.1,0,.3),(3.6,1.15,.13),k);box((1.96,0,.46),(.12,1.2,.2),k,bev=.04);box((1.94,-.45,.75),(.09,.24,.15),mat((.9,.9,.8),.1,0,0,.6),bev=.03)
    for x in(-1.05,1.42):cyl((x,-.66,.32),(x,-.4,.32),.33,k,bev=.04);cyl((x,-.68,.32),(x,-.6,.32),.19,met(),bev=.02);cyl((x,-.63,.36),(x,-.5,.36),.385,mat((.01,.01,.01),.9))
    text('REGENCY EVENTS',(-.78,-.632,1.42),.2,mat((.0,.25,.12),.4),ext=.003);box((-.78,-.625,1.18),(1.5,.008,.05),mat(LM,.4),bev=0)
def ladder():
    a=met();y=mat(YL,.4)
    for x in(-.42,.42):s=x*.72;cyl((x,-.62,0),(s,-.02,2.1),.035,y);cyl((x,.62,0),(s,.05,2.1),.03,a);sph((x,-.62,.03),.055,mat(BK));sph((x,.62,.03),.05,mat(BK))
    for i in range(1,7):
        t=i/7.1;w=.84*(1-.28*t);box((0,-.62+.6*t,2.1*t),(w,.16,.035),a,bev=.008)
    box((0,0,2.13),(.74,.3,.06),mat(OR,.4),bev=.02);cyl((-.36,-.3,1.1),(-.36,.34,1.1),.012,a);cyl((.36,-.3,1.1),(.36,.34,1.1),.012,a)
def marquee():
    w=mat((.84,.86,.85),.65,0,.05);v=1.45;pts=[(-1.4,-.95,1.05),(1.4,-.95,1.05),(1.4,.95,1.05),(-1.4,.95,1.05)]
    n=14;V=[];Fc=[]
    # swept peak roof
    ring=[]
    for k in range(9):
        t=k/8;h=1.05+1.05*t**1.9;r=1-t*.985;ring.append([(x*r,y*r,h) for (x0,y0,_),(x1,y1,_) in zip(pts,pts[1:]+pts[:1]) for x,y in [(x0+(x1-x0)*j/n,y0+(y1-y0)*j/n) for j in range(n)]])
    N=4*n
    for r in ring:V+=r
    for k in range(8):
        for j in range(N):Fc.append((k*N+j,k*N+(j+1)%N,(k+1)*N+(j+1)%N,(k+1)*N+j))
    o=mesh(V,Fc,w,0,.02);[setattr(p,'use_smooth',True) for p in o.data.polygons]
    for x0,y0,x1,y1 in((-1.4,-.95,1.4,-.95),(1.4,-.95,1.4,.95),(-1.4,.95,-1.4,-.95)):
        for j in range(10):
            a=j/10;b=(j+1)/10;m=(a+b)/2;f=lambda t,z:(x0+(x1-x0)*t,y0+(y1-y0)*t,z);mesh([f(a,1.06),f(b,1.06),f(b,.93),f(m,.86),f(a,.93)],[(0,1,2,3,4)],mat(GN,.6) if j%2==0 else w,0,.02)
    for x in(-1.38,1.38):
        for y in(-.93,.93):cyl((x,y,0),(x,y,1.05),.04,met());
        cyl((x*1.0,-.93,1.03),(x*1.28,-1.3,0),.012,mat(W,.6));cyl((x*1.28,-1.3,-.02),(x*1.30,-1.33,.1),.03,met())
    cyl((0,0,2.05),(0,0,2.4),.02,met());mesh([(0,0,2.38),(.38,0,2.29),(0,0,2.2)],[(0,1,2)],mat(LM,.5),0,.012)
    for x in(-1.0,1.0):box((x,-.94,.5),(.72,.03,1.0),w,bev=.01)
def sock():
    cyl((0,0,0),(0,0,2.3),.035,mat(W,.35));cyl((0,0,0),(0,0,.07),.3,mat(BK),bev=.02);tor((.09,0,2.18),.2,.018,met(),(0,90,0))
    for i in range(5):cyl((.1+i*.26,0,2.18-.02*i*i),(.1+(i+1)*.26,0,2.18-.02*(i+1)**2),.2-.022*i,mat(OR if i%2==0 else (.85,.86,.85),.65),r2=.2-.022*(i+1))
def power():
    cyl((0,.06,0),(0,.06,1.3),.035,met());cyl((0,.06,0),(0,.06,.07),.33,mat(BK),bev=.02)
    t=lambda r:[(x,z+1.38) for x,z in ngon(3,r,math.pi/2)];prism(t(.82),-.02,.03,mat(BK,.3),.05);prism(t(.70),-.035,0,mat(YL,.3),.04)
    b=[(.06,.42),(-.17,.0),(-.02,.0),(-.10,-.27),(.19,.12),(.03,.12),(.16,.42)];prism([(x,z+1.36) for x,z in b],-.055,-.02,mat(BK,.4),.004)
def fork():
    y=mat(YL,.3);k=mat(BK,.55);a=met((.3,.31,.32))
    prism([(-1.0,.25),(.55,.25),(.55,.62),(.1,.66),(-.05,.95),(-.95,.98),(-1.08,.8)],-.42,.42,y,.05);box((-.35,0,1.02),(.5,.5,.1),k,bev=.04);box((-.6,0,1.25),(.12,.5,.46),k,(0,-10,0),.05)
    for q in(-.38,.38):cyl((-.85,q,.95),(-.7,q,1.95),.03,k);cyl((.42,q,.6),(.2,q,1.95),.03,k)
    box((-.25,0,1.97),(1.05,.86,.06),k,bev=.02);cyl((.33,0,.62),(.2,0,1.2),.02,k);tor((.17,0,1.22),.13,.02,k,(0,-25,0))
    for q in(-.2,.2):box((.68,q,1.15),(.09,.08,2.1),a,bev=.01);box((1.15,q,.12),(.95,.12,.045),a,bev=.01)
    for z in(.35,1.2,2.1):box((.68,0,z),(.07,.5,.08),a,bev=.01)
    box((.76,0,.35),(.05,.66,.42),k,bev=.01)
    for x,r in((.25,.28),(-.7,.24)):
        for q in(-1,1):cyl((x,q*.46,r),(x,q*.3,r),r,k,bev=.03);cyl((x,q*.475,r),(x,q*.4,r),r*.55,y,bev=.01)
    sph((-.25,0,2.05),.07,mat((1,.35,0),.2,0,0,1.5))
def cone():
    o=mat(OR,.45);w=mat((.85,.87,.86),.35);box((0,0,.05),(1.0,1.0,.1),mat(BK,.7),bev=.04);f=lambda z:.40-.33*(z-.1)/1.35
    for z0,z1,m in((.1,.5,o),(.5,.78,w),(.78,1.0,o),(1.0,1.2,w),(1.2,1.45,o)):cyl((0,0,z0),(0,0,z1),f(z0),m,r2=f(z1),n=72)
def water():
    b=mat((.03,.35,.75),.15);cyl((0,0,0),(0,0,1.0),.3,b,bev=.05);cyl((0,0,1.0),(0,0,1.2),.29,b,r2=.15);cyl((0,0,1.2),(0,0,1.38),.17,mat(W,.35),bev=.03);cyl((0,0,.35),(0,0,.75),.306,mat(W,.5));text('WATER',(0,-.335,.55),.11,mat(BL,.5),ext=.003)
    k=mat(BK,.45);r=mat(RD,.3)
    # ear defenders beside it
    for a in range(24):
        t0=math.pi*a/24;t1=math.pi*(a+1)/24;cyl((.95+.36*math.cos(t0),-.1,.42+.44*math.sin(t0)),(.95+.36*math.cos(t1),-.1,.42+.44*math.sin(t1)),.035,k)
    for q in(-1,1):sph((.95+q*.38,-.1,.3),.23,r,(.55,.85,1.15));sph((.95+q*.29,-.1,.3),.2,k,(.45,.9,1.15))
def exting():
    r=mat(RD,.2);k=mat(BK,.4);cyl((0,0,.04),(0,0,1.25),.29,r,bev=.03);sph((0,0,1.25),.29,r,(1,1,.62));cyl((0,0,0),(0,0,.09),.3,k,bev=.02);cyl((0,0,1.38),(0,0,1.55),.07,met());box((.1,0,1.62),(.46,.07,.05),k,(0,-14,0),.02);box((.1,0,1.52),(.4,.07,.04),k,(0,4,0),.015)
    P=[(-.05,0,1.5),(-.3,0,1.45),(-.42,-.05,1.2),(-.42,-.1,.8),(-.38,-.12,.5)]
    for a,b in zip(P,P[1:]):cyl(a,b,.035,k);sph(b,.035,k)
    cyl((-.38,-.12,.5),(-.36,-.13,.25),.035,k,r2=.07);box((0,-.283,.75),(.36,.03,.5),mat((.86,.87,.86),.5,0,.02),bev=.01);text('FIRE',(0,-.302,.86),.13,mat(RD,.5),ext=.002)
    for i in range(3):box((0,-.302,.70-i*.07),(.26,.004,.022),mat((.3,.3,.3),.6),bev=0)
def aid():
    g=mat(GN,.35);w=mat((.9,.92,.9),.35,0,.02);box((0,0,.5),(1.4,.5,.95),g,bev=.09);box((0,0,.62),(1.42,.52,.02),mat(BK,.6),bev=.004);box((0,-.26,.5),(.17,.03,.56),w,bev=.01);[box((q,-.26,.5),(.2,.03,.17),w,bev=.01) for q in(-.18,.18)]
    cyl((-.24,0,.95),(-.24,0,1.13),.03,mat(BK));cyl((.24,0,.95),(.24,0,1.13),.03,mat(BK));cyl((-.27,0,1.13),(.27,0,1.13),.045,mat(BK),bev=.02)
    for x in(-.48,.48):box((x,-.27,.64),(.15,.05,.17),met(),bev=.015)
def trolley():
    box((0,0,.3),(1.7,1.0,.09),mat((.05,.30,.16),.5),bev=.03);box((0,0,.24),(1.74,1.04,.06),met(),bev=.02)
    for x in(-.62,.62):
        for y in(-.38,.38):cyl((x,y-.05,.11),(x,y+.05,.11),.11,mat(BK,.5),bev=.02);cyl((x,y-.06,.11),(x,y+.06,.11),.05,met());box((x,y,.19),(.14,.13,.06),met())
YAW=dict(trolley=12,stop=16,clip=16,crate=24,van=-14,ladder=28,marquee=16,sock=0,power=16,fork=-20,cone=20,water=8,exting=12,aid=20)
def shoot(n):
    reset();globals()[n]();piv=bpy.data.objects.new('p',None);sc.collection.objects.link(piv)
    for o in list(sc.objects):
        if o!=piv:o.parent=piv
    piv.rotation_euler[2]=R(YAW[n]);bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
    pts=[o.matrix_world@Vector(c) for o in sc.objects if o.type in('MESH','FONT') for c in o.evaluated_get(dg).bound_box]
    lo=[min(p[i] for p in pts) for i in range(3)];hi=[max(p[i] for p in pts) for i in range(3)];c=Vector([(a+b)/2 for a,b in zip(lo,hi)]);sz=max(hi[0]-lo[0],hi[2]-lo[2])
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(cam);sc.camera=cam;cam.data.lens=80;cam.data.sensor_width=36;D=sz*2.95;e=R(7);cam.location=c+Vector((0,-D*math.cos(e),D*math.sin(e)));cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler()
    def area(l,en,s,co):
        q=bpy.data.lights.new('l','AREA');q.energy=en*sz*sz;q.size=s*sz;q.color=co;o=bpy.data.objects.new('l',q);sc.collection.objects.link(o);o.location=c+Vector(l)*sz;o.rotation_euler=(c-o.location).to_track_quat('-Z','Y').to_euler()
    area((-.9,-1.6,1.5),52,.8,(1,.97,.92));area((1.4,-1.1,.8),16,.9,(.95,1,.97));area((-1.4,.7,.4),36,.5,(1,.62,.3));area((1.4,.7,.3),36,.5,(1,.62,.3))
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;b=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND');b.inputs[0].default_value=(.25,.32,.28,1);b.inputs[1].default_value=.45
    sc.render.engine='CYCLES';sc.cycles.samples=40;sc.cycles.use_denoising=True;sc.render.film_transparent=True;sc.render.resolution_x=sc.render.resolution_y=1000;sc.view_settings.view_transform='Standard';sc.render.image_settings.color_mode='RGBA';sc.render.filepath=os.getcwd()+'/'+n+'.png';bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    for n in sys.argv[1:]:shoot(n)
