"""Local measurements, excluding HTTP and database writes."""
from core import native, merge
from ctypes import c_uint32,c_uint8
from statistics import median
from time import perf_counter_ns
import platform


def bench(label,n,fn,repeats):
    fn()
    samples=[]
    for i in range(repeats):
        start=perf_counter_ns()
        fn()
        samples.append((perf_counter_ns()-start)/1e6)
    print(f'{label}, n={n}, runs={repeats}: median={median(samples):.3f} ms, p95={sorted(samples)[int(.95*repeats)-1]:.3f} ms')


print(platform.platform(),platform.machine())
n=1_000_000
a=(c_uint32*n)()
b=(c_uint32*n)()
h=(c_uint32*n)()
out=(c_uint8*n)()
for i in range(0,n,10): b[i]=1
for i in range(0,n,15): h[i]=2
bench('C++ packed IDs',n,lambda:native(n,a,b,h,out),100)
assert list(out).count(4)==33334
rows=[[str(i*26+j) for j in range(26)] for i in range(5000)]
l=[r[:] for r in rows]
r=[x[:] for x in rows]
for i in range(5000):
    l[i][1]='local'
    r[i][i%3]='peer'
bench('Validated Python + C++ merge',130000,lambda:merge(rows,l,r),20)
