"""Fixed public Greenhouse boards. Never fetch a URL supplied by a browser."""
import sqlite3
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
index=None
descriptions={}


def fetch(path):
    with urllib.request.urlopen(ROOT+path,timeout=14) as response:
        return json.loads(response.read(24000000))


def clean(content):
    text=html.unescape(content)
    text=re.sub(r'</?(?:p|li|br|h[1-6])\b[^>]*>', '\n',text,flags=re.I)
    text=html.unescape(re.sub('<[^>]*>',' ',text))
    return '\n'.join(' '.join(line.split()) for line in text.splitlines() if line.strip())


def board(slug):
    rows=[]
    try:
        for j in fetch(slug+'/jobs?content=true')['jobs']:
            link=j['absolute_url']
            if urlsplit(link).scheme!='https' or not urlsplit(link).hostname:
                continue
            rows.append(dict(key=f"{slug}:{int(j['id'])}",company=BOARDS[slug],title=str(j['title']),
                location=str((j.get('location') or {}).get('name') or ''),url=link,
                description=clean(j.get("content") or ""),posted=(j.get('first_published') or '')[:10]))
        return slug,rows
    except (OSError,ValueError,TypeError,KeyError,AttributeError):
        return slug,None


def listings():
    global cached,until,index,descriptions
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
        descriptions={j['key']:j.pop('description','') for j in jobs}
        if index is not None:
            index.close()
        index=build_index(jobs,descriptions)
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
        if descriptions.get(key):
            return dict(description=descriptions[key][:14000])
        job=fetch(slug+'/jobs/'+number)
        text=clean(job['content'])
        if text:
            return dict(description=text[:14000])
    except (OSError,ValueError,TypeError,KeyError,AttributeError):
        pass
    raise ValueError('Description unavailable. Check the employer page or paste the posting into Interview.')

# Preserve language names lost by default word tokenization.
def normalize(text):
    text=text.lower().replace('c++','cpp').replace('c#','csharp')
    return re.sub(r'\b(internships?|interns?)\b','intern',text)


def build_index(jobs,documents):
    db=sqlite3.connect(':memory:',check_same_thread=False)
    try:
        db.execute('CREATE VIRTUAL TABLE roles USING fts5(id UNINDEXED,title,company,location,body)')
        db.executemany('INSERT INTO roles VALUES (?,?,?,?,?)',
          ((j['key'],normalize(j['title']),j['company'],j['location'],normalize(documents[j['key']])) for j in jobs))
    except sqlite3.OperationalError:
        db.close()
        return None
    return db


STOP=set('a an the my i me for in at to or and with have has on find looking that can you are which jobs job role roles show what where do want positions of is from most as am seeking experience need about work hiring any me please'.split())


def terms(query):
    return list(dict.fromkeys(w for w in re.findall(r'[a-z0-9]+',normalize(query))
                    if w not in STOP and len(w)>1))[:18]


def excerpt(text,words):
    # Retrieve one complete, contiguous extract rather than stitching claims.
    text=' '.join(text.split())
    snippets=[text[i:i+620] for i in range(0,len(text),460)]
    return max(snippets,key=lambda s:sum(w in normalize(s) for w in words),default='')


def retrieve(data):
    q=data.get('query')
    if not isinstance(q,str) or len(q)>500 or not terms(q):
        raise ValueError('Use a role, technology or skill as your question.')
    words=terms(q)
    company=data.get('company','')
    where=data.get('where','')
    if not isinstance(where,str) or len(where)>200 or not isinstance(company,str):
        raise ValueError('Invalid filters.')
    places=[p.strip().lower() for p in where.split(',') if p.strip()]
    listings()
    with lock:
        jobs={j['key']:j for j in cached['jobs'] if
              (not company or j['company']==company) and
              (not places or any(p in j['location'].lower() for p in places)) and
              (not data.get('junior') or re.search(r'\bintern(ship)?s?\b|new grad|graduate|university|early career|entry.level|campus|apprentice',j['title'],re.I))}
        if index is not None:
            expr=' OR '.join('"'+w+'"' for w in words)
            ranked=[row[0] for row in index.execute(
                'SELECT id FROM roles WHERE roles MATCH ? ORDER BY bm25(roles,0,8,5,5,1)',(expr,))]
        else:
            scores={k:sum(8*(w in normalize(j['title']))+int(w in normalize(descriptions[k])) for w in words)
                    for k,j in jobs.items()}
            ranked=sorted((k for k in scores if scores[k]),key=scores.get,reverse=True)
        rows=[]
        for k in ranked:
            if k not in jobs or not descriptions[k]:
                continue
            doc=normalize(descriptions[k]+' '+jobs[k]['title']+' '+jobs[k]['location']+' '+jobs[k]['company'])
            if 'cpp' in words and 'cpp' not in doc:
                continue
            if 'intern' in words and 'intern' not in normalize(jobs[k]['title']).split():
                continue
            rows.append(dict(**jobs[k],excerpt=excerpt(descriptions[k],words)))
            if len(rows)==12:
                break
        return rows
