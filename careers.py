"""Fixed public Greenhouse boards. Never fetch a URL supplied by a browser."""
import html
import json
import re
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

BOARDS={'imc':'IMC','janestreet':'Jane Street','drweng':'DRW','jumptrading':'Jump Trading',
        'towerresearchcapital':'Tower Research','stripe':'Stripe','gitlab':'GitLab',
        'cloudflare':'Cloudflare','mongodb':'MongoDB','databricks':'Databricks',
        'rubrik':'Rubrik','discord':'Discord'}
ROOT='https://boards-api.greenhouse.io/v1/boards/'
lock=threading.Lock()
cached=None
until=0


def fetch(path):
    with urllib.request.urlopen(ROOT+path,timeout=9) as response:
        return json.loads(response.read(8000000))


def board(slug):
    rows=[]
    try:
        for j in fetch(slug+'/jobs')['jobs']:
            link=j['absolute_url']
            if urlsplit(link).scheme!='https' or not urlsplit(link).hostname:
                continue
            rows.append(dict(key=f"{slug}:{int(j['id'])}",company=BOARDS[slug],title=str(j['title']),
                location=str((j.get('location') or {}).get('name') or ''),url=link,
                posted=(j.get('first_published') or '')[:10]))
        return slug,rows
    except (OSError,ValueError,TypeError,KeyError,AttributeError):
        return slug,None


def listings():
    global cached,until
    with lock:
        if cached and time.monotonic()<until:
            return cached
        jobs=[]
        failed=[]
        with ThreadPoolExecutor(len(BOARDS)) as pool:
            for slug,items in pool.map(board,BOARDS):
                if items is None:
                    failed.append(BOARDS[slug])
                else:
                    jobs.extend(items)
        cached=dict(jobs=sorted(jobs,key=lambda j:j['posted'],reverse=True),failed=failed,
                    sources=list(BOARDS.values()),checked=int(time.time()))
        until=time.monotonic()+(600 if not failed else 120)
        return cached


def detail(key):
    if not isinstance(key,str) or not re.fullmatch(r'[a-z]+:[0-9]{1,15}',key):
        raise ValueError('Invalid job ID.')
    slug,number=key.split(':')
    if slug not in BOARDS:
        raise ValueError('Unknown employer.')
    try:
        job=fetch(slug+'/jobs/'+number)
        text=html.unescape(job['content'])
        text=re.sub(r'</?(?:p|li|br|h[1-6])\b[^>]*>', '\n',text,flags=re.I)
        text=html.unescape(re.sub('<[^>]*>',' ',text))
        text='\n'.join(' '.join(line.split()) for line in text.splitlines() if line.strip())
        if text:
            return dict(description=text[:14000])
    except (OSError,ValueError,TypeError,KeyError,AttributeError):
        pass
    raise ValueError('Description unavailable. Check the employer page or paste the posting into Interview.')
