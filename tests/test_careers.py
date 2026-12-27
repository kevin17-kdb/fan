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

    def test_retrieval_and_grounded_ai(self):
        docs={'imc:12':'Design a C++ low latency engine for financial markets.',
              'gitlab:22':'Low latency Python systems for developers.'}
        jobs=[dict(key=k,company='IMC' if k.startswith('imc') else 'GitLab',
                   location='Mumbai, India',title='Software Engineer',url='https://example.org/'+k)
              for k in docs]
        index=careers.build_index(jobs,docs)
        if index:
            self.addCleanup(index.close)
        with patch.multiple(careers,index=index,descriptions=docs,cached={'jobs':jobs},until=float('inf')):
            q=dict(query='C++ low latency',where='India',generate=True)
            self.assertEqual([j['key'] for j in careers.retrieve(q)],['imc:12'])
            self.assertFalse(careers.retrieve(dict(q,junior=True)))
            self.assertFalse(careers.retrieve(dict(q,where='London')))
            with patch('server.MODE','openai'),patch.dict('os.environ',OPENAI_API_KEY='placeholder'),patch('server.provider') as gen:
                gen.return_value={'text':json.dumps(dict(matches=[
                    dict(key='wrong:1',quote=docs['imc:12'],reason='unsupported'),
                    dict(key='imc:12',quote=docs['imc:12'],reason='grounded')]))}
                output=server.job_search(q)
                self.assertEqual(output['insights'][0]['reason'],'grounded')
                self.assertEqual(len(output['insights']),1)
                self.assertIn(docs['imc:12'],gen.call_args.args[0]['input'])
                gen.return_value={'text':json.dumps(dict(matches=[
                    dict(key='imc:12',quote='This invented quote is not in the document.',reason='wrong')]))}
                self.assertEqual(server.job_search(q)['insights'],[])
