"""Run against a disposable local server with Python Playwright installed."""
import os,subprocess,sys
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME'))
    ctx=browser.new_context(viewport={'width':1400,'height':950})
    t=ctx.new_page()
    t.set_default_timeout(4000)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.goto('http://127.0.0.1:8080/')
    def click(name):
        t.locator('[data-act="'+name+'"]').first.click()
        t.wait_for_timeout(100)
    t.wait_for_selector('.flag4')
    assert '241,150' in t.inner_text('aside')
    click('race')
    assert '4 of 6' in t.inner_text('main')
    with t.expect_download() as dl:
        click('test')
    subprocess.run([sys.executable,dl.value.path()],check=True,env=dict(os.environ,PYTHONPATH=os.getcwd()))
    click('review')
    click('local')
    click('head')
    click('local')
    click('publish')
    click('confirm')
    t.wait_for_selector('#value')
    t.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    ctx.set_offline(True)
    t.wait_for_timeout(200)
    t.locator('#value').fill('Offline edit')
    t.wait_for_timeout(250)
    t.reload()
    t.wait_for_selector('#value')
    assert t.input_value('#value')=='Offline edit'
    ctx.set_offline(False)
    t.wait_for_timeout(500)
    click('handoff')
    url=t.input_value('#url')
    second=browser.new_page(viewport={'width':390,'height':844})
    second.goto(url)
    second.wait_for_selector('#value',timeout=4000)
    assert second.input_value('#value')=='Offline edit'
    assert second.evaluate('document.documentElement.scrollWidth')<=390
    click('close')
    click('books')
    with t.expect_file_chooser() as chooser:
        click('import')
    chooser.value.set_files(dict(name='test.csv',mimeType='text/csv',buffer=b'item,cost\nfoo,3'))
    t.get_by_text('test.csv',exact=True).wait_for()
    other=ctx.new_page()
    other.goto(t.url)
    other.wait_for_selector('#value',timeout=4000)
    other.wait_for_timeout(250)
    t.locator('#value').fill('first draft')
    t.wait_for_timeout(200)
    other.locator('#value').fill('second draft')
    other.wait_for_timeout(200)
    click('books')
    assert '(backup)' in t.inner_text('dialog')
    click('close')
    click('fork')
    t.get_by_text('test.csv · copy of v1',exact=True).wait_for()
    assert not errors,errors
    print('Browser checks passed')
    browser.close()
