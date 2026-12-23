import base64
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
import server
from server import Studio

SETTINGS=dict(scene='Eclipse',width=640,samples=1)
PIXELS=base64.b64encode(bytes(40*36*3)).decode()


class TestStudio(unittest.TestCase):
    def setUp(self):
        self.studio=Studio()
        self.call=self.studio.call
        self.job=self.call('start',SETTINGS)

    def work(self,node,prev=None):
        return self.call('work',dict(node=node,**(dict(ticket=prev['ticket'],rgb=PIXELS) if prev else {})))

    def test_disconnect_stale_result_and_duplicate(self):
        old=self.work('A')
        self.call('toggle',dict(node='A'))
        retry=self.work('B')
        self.assertEqual(retry['tile'],old['tile'])
        self.assertNotEqual(old['ticket'],retry['ticket'])
        self.call('toggle',dict(node='A'))
        self.work('A',old)
        new=self.work('B',retry)
        self.assertEqual(new,self.work('B',retry))
        self.assertEqual(len(self.studio.current['frames']),1)

    def test_missing_heartbeat(self):
        item=self.work('desk')
        with patch('server.clock',return_value=server.clock()+8):
            nxt=self.work('laptop')
        self.assertEqual(nxt['tile'],item['tile'])
        self.assertIn('lost',[e['kind'] for e in self.studio.current['events']])

    def test_expiry(self):
        first=self.work('worker')
        self.studio.current['leases']['worker']['at']-=13
        self.assertNotEqual(first['ticket'],self.work('worker',first)['ticket'])
        self.assertFalse(self.studio.current['frames'])

    def test_concurrent(self):
        def loop(node):
            job=self.work(node)
            while job:
                job=self.work(node,job)
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(loop,list('ABCDEFGH')))
        self.assertEqual(self.studio.current['status'],'complete')
        self.assertEqual(sorted(f[0] for f in self.studio.current['frames']),list(range(160)))

    def test_malformed_and_busy(self):
        item=self.work('A')
        with self.assertRaises(ValueError):
            self.call('work',dict(node='A',ticket=item['ticket'],rgb=''))
        with self.assertRaises(ValueError):
            self.call('start',SETTINGS)
        self.call('stop',self.job)
        self.assertEqual(self.studio.current['status'],'stopped')
        self.call('start',SETTINGS)
        self.work('A',item)
        self.assertFalse(self.studio.current['frames'])

    def test_history_bound(self):
        for _ in range(9):
            self.call('stop',dict(id=self.studio.current['id']))
            self.call('start',SETTINGS)
        self.assertEqual(len(self.studio.runs),6)
