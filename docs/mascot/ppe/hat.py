import bpy,math,sys,numpy as np
from mathutils import Vector
from PIL import Image,ImageDraw,ImageFont
out=sys.argv[1];S=int(sys.argv[2]);SPP=int(sys.argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
# front = -Y. shell as polar grid
N=360;A=np.linspace(0,2*np.pi,N,endpoint=False);fr=np.clip(-np.sin(A),0,1);bk=np.clip(np.sin(A),0,1)
ax,ay=1.0,1.2;rows=[]
def rim(k):return np.stack([ax*k*np.cos(A),ay*k*np.sin(A)],1)
H=1.02
for t in np.linspace(.002,1,90):
    r=np.sin(t*np.pi/2)**.86;z=H*np.cos(t*np.pi/2)**.72;p=rim(r)
    x=p[:,0];y=p[:,1];fade=sm(.03,.30,z/H)*sm(1.12,.75,abs(y)/1.0+0*x) if False else sm(.10,.42,z/H)
    g=lambda c,w:sm(w,w*.55,abs(x-c))
    b=(.075*g(0,.17)+.045*g(.40,.085)+.045*g(-.40,.085))*fade*(1-.97*np.clip(-np.sin(A)*1.6-.55,0,1)**.5*sm(.86,.66,z/H))
    n=np.stack([p[:,0]*.6,p[:,1]*.6,np.full(N,z+.15)],1);n/=np.linalg.norm(n,axis=1)[:,None]
    rows.append(np.stack([x,y,np.full(N,z)],1)+n*b[:,None])
W=.10+.30*fr**2.2+.02*bk
for u in np.linspace(.04,1,16):
    k=1+0*W;p=rim(1.0);d=p/np.linalg.norm(p,axis=1)[:,None];q=p+d*(W*u)[:,None]
    z=-.05*np.sin(u*1.5)-(.13*fr**2)*u**1.4;rows.append(np.stack([q[:,0],q[:,1],z],1))
V=np.concatenate(rows);R=len(rows);F=[(i*N+j,(i+1)*N+j,(i+1)*N+(j+1)%N,i*N+(j+1)%N) for i in range(R-1) for j in range(N)]
F.append(tuple(range(N)))
me=bpy.data.meshes.new('h');me.from_pydata(V.tolist(),[],F);me.update();o=bpy.data.objects.new('hat',me);sc.collection.objects.link(o)
for p in me.polygons:p.use_smooth=True
import bmesh;bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
m=o.modifiers.new('s','SOLIDIFY');m.thickness=.045;m.offset=-1
m=o.modifiers.new('b','BEVEL');m.width=.016;m.segments=3;m.limit_method='ANGLE';m.angle_limit=math.radians(50)
# badge decal
im=Image.new('RGBA',(1200,600),(0,0,0,0));d=ImageDraw.Draw(im);f=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
d.rounded_rectangle((10,10,1190,590),90,fill=(14,34,25,255));d.rounded_rectangle((34,34,1166,566),72,outline=(61,240,160,255),width=12)
d.text((600,205),'REGENCY',font=f(190),anchor='mm',fill='white');d.text((600,415),'EVENTS',font=f(170),anchor='mm',fill=(61,240,160,255));im.save('badge.png')
mat=bpy.data.materials.new('y');mat.use_nodes=True;nt=mat.node_tree;b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
o.data.materials.append(mat);L=nt.links;nn=nt.nodes.new
b.inputs['Roughness'].default_value=.27;b.inputs['Coat Weight'].default_value=.35;b.inputs['Coat Roughness'].default_value=.1
uv=me.uv_layers.new(name='uv')
bw,bz,bh=.80,.36,.40
for l in me.loops:
    v=me.vertices[l.vertex_index].co;uv.data[l.index].uv=((v.x+bw/2)/bw if v.y<-.35 else -5,(v.z-bz+bh/2)/bh)
tx=nn('ShaderNodeTexImage');tx.image=bpy.data.images.load(bpy.path.abspath(__import__('os').getcwd()+'/badge.png'));tx.extension='CLIP'
mx=nn('ShaderNodeMix');mx.data_type='RGBA';no=nn('ShaderNodeTexNoise');no.inputs['Scale'].default_value=5;no.inputs['Detail'].default_value=9;tc=nn('ShaderNodeTexCoord');L.new(tc.outputs['Object'],no.inputs['Vector'])
cr=nn('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.2;cr.color_ramp.elements[0].color=(.60,.61,.60,1);cr.color_ramp.elements[1].position=.7;cr.color_ramp.elements[1].color=(.70,.71,.70,1);L.new(no.outputs['Fac'],cr.inputs['Fac'])
ca=[s for s in mx.inputs if s.type=='RGBA'];L.new(cr.outputs['Color'],ca[0]);L.new(tx.outputs['Color'],ca[1]);L.new(tx.outputs['Alpha'],mx.inputs[0]);L.new([s for s in mx.outputs if s.type=='RGBA'][0],b.inputs['Base Color'])
n2=nn('ShaderNodeTexNoise');n2.inputs['Scale'].default_value=60;n2.inputs['Detail'].default_value=8;L.new(tc.outputs['Object'],n2.inputs['Vector']);bp=nn('ShaderNodeBump');bp.inputs['Strength'].default_value=.05;L.new(n2.outputs['Fac'],bp.inputs['Height']);L.new(bp.outputs['Normal'],b.inputs['Normal'])
piv=bpy.data.objects.new('p',None);sc.collection.objects.link(piv);o.parent=piv
yaw,pitch,roll=[float(x) for x in sys.argv[4:7]]   # degrees
from mathutils import Matrix
piv.matrix_world=Matrix.Rotation(math.radians(roll),4,'Y')@Matrix.Rotation(math.radians(pitch),4,'X')@Matrix.Rotation(math.radians(yaw),4,'Z')
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(cam);sc.camera=cam
cam.data.lens=70;cam.location=(0,-9,-.15);cam.rotation_euler=(Vector((0,0,.38))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.sensor_width=28
def area(loc,e,s,c):
    l=bpy.data.lights.new('l','AREA');l.energy=e;l.size=s;l.color=c;q=bpy.data.objects.new('l',l);sc.collection.objects.link(q);q.location=loc;q.rotation_euler=(Vector((0,0,.3))-q.location).to_track_quat('-Z','Y').to_euler()
area((-2.5,-5,5),330,2.2,(1,.97,.92));area((4,-3.5,2.5),90,2.5,(.95,1,.97));area((-4.5,2,1),230,1.6,(1,.62,.3));area((4.5,2.2,.6),230,1.6,(1,.62,.3));area((0,-5,-3),30,3,(.6,1,.8))
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(.25,.32,.28,1);bg.inputs[1].default_value=.35
sc.render.engine='CYCLES';sc.cycles.samples=SPP;sc.cycles.use_denoising=True;sc.render.film_transparent=True;sc.render.resolution_x=S;sc.render.resolution_y=S;sc.view_settings.view_transform='Standard'
sc.render.image_settings.color_mode='RGBA';sc.render.filepath=out;bpy.ops.render.render(write_still=True)
