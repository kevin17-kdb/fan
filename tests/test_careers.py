import json
import unittest
from unittest.mock import patch
import careers
import server


class Careers(unittest.TestCase):
    def test_only_listed_boards(self):
        with patch('careers.fetch') as fetch:
            for value in ['example:1','imc:../1','imc:2?x','imc:']:
                with self.assertRaises(ValueError):
                    careers.detail(value)
            fetch.assert_not_called()
            fetch.return_value={'content':'&lt;p&gt;C++ &amp; Python&lt;/p&gt;'}
            self.assertEqual(careers.detail('imc:19')['description'],'C++ & Python')

    def test_unavailable(self):
        with patch('careers.fetch',side_effect=TimeoutError()):
            self.assertEqual(careers.board('imc'),('imc',None))

    def test_interview(self):
        req=dict(role='HFT engineering',rounds=3,history=[],context='My project')
        with patch('server.provider',return_value={'text':json.dumps(dict(question='What did you build?',strength='Clear',gap='Add metrics',drill='Repeat'))}) as provider:
            self.assertEqual(server.interview(req)['question'],'What did you build?')
            req['history']=[dict(question='Goal?',answer='Reduce latency')]*3
            self.assertEqual(server.interview(req)['drill'],'Repeat')
            self.assertIn('Reduce latency',provider.call_args.args[0]['input'])
            self.assertFalse(provider.call_args.args[0]['store'])
            req['history'].append({})
            with self.assertRaises(ValueError):
                server.interview(req)
