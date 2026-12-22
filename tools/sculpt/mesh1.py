import numpy as np, sys, time
from body import build, finish
import shorts
t=time.time(); h=float(sys.argv[1]); b=finish(build(h)); np.save('F.npy',b.F); np.save('o.npy',np.r_[b.o,b.h]); print('body',time.time()-t)
s=shorts.build(b); np.save('Souter.npy',s.F); o=s.F.copy(); shorts.cut(s,o); np.save('S.npy',s.F); print('shorts',time.time()-t)
