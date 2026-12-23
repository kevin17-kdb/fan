import itertools, os, tempfile, unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import patch
from io import BytesIO
import server
from server import api
from core import merge, replay


class Checks(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        server.DB=tmp.name+'/test.sqlite'
        server.init()

    def test_truth_table(self):
        for a,b,c in itertools.product(['','x','🫐'],repeat=3):
            r=merge([[a]],[[b]],[[c]])
            self.assertEqual(bool(r['conflicts']),len({a,b,c})==3)
            self.assertEqual(r['rows'][0][0], b if a==c else c)

    def test_review(self):
        d=api('demo',{})
        r=api('review',d)
        self.assertEqual(r['conflicts'],['C4','D7','C9'])
        with self.assertRaises(ValueError):
            api('publish',dict(d,author='a'))
        d.update(choices={'C4':'15','D7':'200','C9':'900'},author='a')
        saved=api('publish',d)
        self.assertEqual(saved['base'],3)
        self.assertEqual(saved['rows'][3][2],'15')
        self.assertEqual(saved['rows'][9][5],'Booked')
        self.assertEqual(saved['rows'][4][2],'10')
        self.assertEqual(api('review',d)['conflicts'],['C4','D7'])

    def test_concurrent_writers(self):
        d=api('create',dict(name='stock',author='a',rows=[['10']]))
        barrier=Barrier(12)
        def write(i):
            barrier.wait()
            try:
                return api('publish',dict(d,author=str(i),rows=[[str(i+20)]]))
            except ValueError as e:
                self.assertIn('Refresh',str(e))
        with ThreadPoolExecutor(12) as pool:
            results=list(pool.map(write,range(12)))
        self.assertEqual(sum(bool(x) for x in results),1)
        self.assertEqual(len(api('review',d)['log']),2)

    def test_handoff(self):
        doc=api('demo',{})
        link=api('handoff',doc)
        self.assertEqual(api('claim',link),doc)
        with self.assertRaises(ValueError):
            api('claim',link)

    def test_expired(self):
        link=api('handoff',api('demo',{}))
        with server.database(True) as db:
            db.execute('UPDATE drafts SET created=0')
        with self.assertRaises(ValueError):
            api('claim',link)

    def test_csv(self):
        self.assertEqual(api('csv',dict(csv='a,"b,c"\n1,2'))['rows'][0][1],'b,c')
        with self.assertRaises(ValueError):
            api('csv',dict(csv='a,b\nx'))

    def test_race(self):
        runs=replay('10','9','8')
        self.assertEqual(len(runs),6)
        self.assertEqual(sum(t[-1]['blocked'] for t in runs),4)
        for t in runs:
            self.assertEqual(t[-1]['safe']!=t[-1]['naive'],t[-1]['blocked'])

    def test_ai_mock(self):
        with patch.dict(os.environ,OPENAI_API_KEY='mock'),patch('urllib.request.urlopen',return_value=BytesIO(b'{"output":[{"content":[{"type":"output_text","text":"Example"}]}]}')) as send:
            self.assertEqual(api('explain',dict(cell='C4'))['text'],'Example')
            self.assertIn(b'"store": false',send.call_args.args[0].data)

    def test_compare(self):
        data=dict(original='ID,Qty\na,1\nb,2',mine='ID,Qty\na,3\nb,4',theirs='ID,Qty\na,5\nb,2')
        doc=api('compare',data)
        self.assertEqual(api('review',doc)['conflicts'],['B2'])
        for invalid in ['ID,Qty\nb,2\na,1','ID,Qty\na,5\na,2','Name,Qty\na,5\nb,2']:
            with self.assertRaises(ValueError):
                api('compare',dict(data,mine=invalid))
