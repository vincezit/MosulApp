import sys,bpy,math
from pathlib import Path
from mathutils import Matrix
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]))
import studio
studio.ROOT=root
sex=sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
for i,(level,angle) in enumerate([(0,0),(.38,0),(1,0),(1,43),(1,180)]):
    with bpy.data.libraries.load(str(root/(sex+'.blend'))) as (old,new):
        new.objects=[n for n in old.objects if n.startswith(('Champion_','Eyes_','Hair_','Brows_'))]
    for o in new.objects:
        bpy.context.scene.collection.objects.link(o)
        if o.name.startswith('Champion_'):o.data.shape_keys.key_blocks['Development'].value=level
        o.location=Matrix.Rotation(math.radians(angle),3,'Z')@o.location
    studio.place(new.objects,i,5,angle,.946)
studio.render(sex,1.855 if sex=='male' else 1.68,5,.946,774,6)
