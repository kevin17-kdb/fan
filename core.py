"""Three-way merge and deterministic reconstruction of a single-cell race."""
import ctypes as c
from itertools import permutations
from pathlib import Path

native = c.CDLL(str(Path(__file__).with_name('merge.so'))).classify
native.argtypes = [c.c_size_t, *([c.POINTER(c.c_uint32)]*3), c.POINTER(c.c_uint8)]
native.restype = None


def check(ok, message):
    if not ok:
        raise ValueError(message)


def validate(rows):
    check(isinstance(rows,list) and 1 <= len(rows) <= 5000, 'Use 1–5000 rows')
    check(isinstance(rows[0],list) and 1 <= len(rows[0]) <= 26, 'Use 1–26 columns')
    for row in rows:
        check(isinstance(row,list) and len(row)==len(rows[0]), 'Rectangular sheets only')
        check(all(isinstance(v,str) and len(v)<=500 for v in row), 'Use text up to 500 characters per cell')
    check(sum(len(v) for row in rows for v in row)<=1000000, 'Sheet exceeds one million characters')


def merge(base, local, head, choices=None):
    choices = choices or {}
    for rows in (base,local,head):
        validate(rows)
        check(len(rows)==len(base) and len(rows[0])==len(base[0]), 'Sheet shapes differ')
    check(isinstance(choices,dict),'Invalid selections')
    width = len(base[0])
    n = len(base)*width
    ids = {}
    def pack(rows):
        return (c.c_uint32*n)(*(ids.setdefault(v,len(ids)) for row in rows for v in row))
    flags = (c.c_uint8*n)()
    native(n,pack(base),pack(local),pack(head),flags)
    result = [row[:] for row in head]
    conflicts, changes = [], {}
    for i,flag in enumerate(flags):
        if not flag:
            continue
        r,col = divmod(i,width)
        key = chr(65+col)+str(r+1)
        changes[key] = flag
        if flag==4:
            if key not in choices:
                conflicts.append(key)
            else:
                val = choices[key]
                check(isinstance(val,str) and len(val)<=500,'Invalid resolution')
                result[r][col] = val
        elif flag==1:
            result[r][col] = local[r][col]
    validate(result)
    return dict(rows=result,conflicts=conflicts,changes=changes)


def replay(base, local, head):
    """Enumerate all two-client read/write orders, including serial controls."""
    traces = []
    for order in permutations(['Ar','Aw','Br','Bw']):
        if any(order.index(x+'r')>order.index(x+'w') for x in 'AB'):
            continue
        state = safe = base
        reads = {}
        blocked = False
        steps = []
        for actor,op in order:
            if op=='r':
                reads[actor] = state
            else:
                value = local if actor=='A' else head
                state = value
                report = merge([[reads[actor]]],[[value]],[[safe]])
                blocked |= bool(report['conflicts'])
                safe = report['rows'][0][0]
            steps.append(dict(actor=actor,op=op,naive=state,safe=safe,blocked=blocked))
        traces.append(steps)
    return traces
