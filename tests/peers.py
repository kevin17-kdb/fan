"""Use two isolated browser contexts as distinct participants on one host."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME'))
    a,b=browser.new_page(),browser.new_page()
    for page in (a,b):
        page.add_init_script("localStorage.slots='1'")
        page.goto('http://127.0.0.1:8080')
    a.locator('.worker').nth(1).wait_for()
    a.click('#new')
    a.select_option('[name=width]','640')
    a.select_option('[name=samples]','4')
    a.click('#settings button')
    for page in (a,b):
        page.wait_for_selector('[data-act=download]')
        page.wait_for_timeout(950)
    assert a.locator('#pixels').evaluate('c=>c.toDataURL()')==b.locator('#pixels').evaluate('c=>c.toDataURL()')
    a.click('[data-page=synapse]')
    counts=a.locator('tbody tr td:nth-child(2)').all_text_contents()
    assert len(counts)==2 and all(int(n)>0 for n in counts) and sum(map(int,counts))==160,counts
    print('Same assembled image in two browser contexts. Delivered tiles:',counts)
    browser.close()
