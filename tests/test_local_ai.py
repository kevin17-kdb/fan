import json
import threading
import unittest
from unittest.mock import patch
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import server


class LocalAI(unittest.TestCase):
    def test_private_key_and_inference(self):
        http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        self.addCleanup(http.server_close)
        self.addCleanup(http.shutdown)
        threading.Thread(target=http.serve_forever,daemon=True).start()

        def post(path,body,headers):
            url='http://127.0.0.1:%d/api/%s'%(http.server_port,path)
            with urlopen(Request(url,json.dumps(body).encode(),headers)) as response:
                return json.load(response)

        studio={'X-Studio':server.TOKEN}
        key=post('local-key',{},studio)['key']
        self.assertTrue(key.startswith('nx_') and key!=server.TOKEN)
        api={'Authorization':'Bearer '+key}
        for path,headers in [('start',api),('local-key',api),('fit',{'Authorization':'Bearer invalid'})]:
            with self.assertRaises(HTTPError):
                post(path,{},headers)

        def mock(path,data=None):
            if path=='tags':
                return {'models':[dict(name=server.MODEL)]}
            self.assertEqual(path,'chat')
            self.assertFalse(data['stream'])
            if data.get('format')=='json':
                reply=json.dumps(dict(question='Explain a design trade-off.',gap='',strength='',drill=''))
            else:
                reply='Example match'
            return {'message':{'content':reply}}
        with patch('server.MODE','ollama'),patch('server.local_request',side_effect=mock):
            self.assertTrue(post('capabilities',{},studio)['ai'])
            self.assertEqual(post('fit',dict(profile='C++',posting='C++ developer'),api)['text'],'Example match')
            self.assertTrue(post('interview',dict(context='C++',role='HFT engineering',rounds=3,history=[]),api)['question'])

    def test_no_cloud_fallback(self):
        with patch('server.MODE','ollama'),patch('server.local_request',side_effect=OSError()),patch('server.urllib.request.urlopen') as remote:
            self.assertFalse(server.capabilities()['ai'])
            with self.assertRaises(ValueError):
                server.provider({})
            remote.assert_not_called()
