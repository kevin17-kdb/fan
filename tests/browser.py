"""Start server.py on localhost first. Optional end-to-end checks with Playwright."""
import os
import json
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME'))
    t=browser.new_page(viewport={'width':1440,'height':1020})
    t.set_default_timeout(7000)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.goto('http://127.0.0.1:8080')
    t.wait_for_selector('.worker')
    t.wait_for_timeout(1000)
    def click(name):
        t.locator('[data-act="'+name+'"]').first.click()
    def page(name):
        t.locator('[data-page="'+name+'"]').click()
    def run():
        t.click('#new')
        t.select_option('[name=width]','640')
        t.select_option('[name=samples]','16')
        t.click('#settings button')
        t.wait_for_selector('[data-act=stop]')
    def get(name,which):
        with t.expect_download() as dl:
            click(which)
        path=Path(tmp)/name
        dl.value.save_as(path)
        return path.read_bytes()
    run()
    t.locator('.worker:has-text("Tile")').first.click()
    click('toggle')
    t.wait_for_selector('[data-act=download]',timeout=45000)
    t.wait_for_timeout(800)
    first=get('first.png','download')
    assert first[:4]==bytes([137,80,78,71])
    page('chronos')
    click('fault')
    assert 'requeued' in t.inner_text('#log')
    trace=json.loads(get('events.json','trace'))
    events=trace['events']
    lost=[e for e in events if e['kind']=='offline'][0]
    assert any(e['kind']=='finished' and e['tile']==lost['tile'] and e['node']!=lost['node'] for e in events)
    assert len({e['tile'] for e in events if e['kind']=='finished'})==160
    print('Recovered',lost,'elapsed',trace['job']['elapsed'])
    click('play')
    t.wait_for_timeout(800)
    page('synapse')
    assert '1 tile requeued' in t.inner_text('#other')
    click('ask')
    click('close')
    page('orbit')
    t.locator('.worker:has-text("Offline")').first.click()
    click('toggle')
    t.wait_for_timeout(850)
    run()
    t.wait_for_selector('[data-act=download]',timeout=45000)
    t.wait_for_timeout(900)
    assert get('next.png','download')==first
    page('nexus')
    t.locator('[data-replay]').last.click()
    click('fault')
    assert 'requeued' in t.inner_text('#log')
    t.set_viewport_size({'width':390,'height':850})
    for view in ('orbit','nexus','synapse','chronos'):
        page(view)
        assert t.evaluate('document.documentElement.scrollWidth')<=390,view
    page('orbit')
    t.click('#new')
    t.click('#custom summary')
    t.wait_for_selector('#sample')
    click('add')
    assert t.locator('#object option').count()==5
    t.locator('[data-axis="0"]').fill('1.5')
    click('remove')
    assert t.locator('#object option').count()==4
    click('close')
    assert not errors,errors
    print('Identical PNG, history, replay, profile and mobile checks passed')
    browser.close()
