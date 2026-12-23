"""Exercise the career UI with controlled postings and simulated provider responses."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROME'))
    t=b.new_page()
    t.set_default_timeout(4500)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.add_init_script("""window.sent=[]; window.Notification=class {
      static permission='granted'
      static async requestPermission(){return 'granted'}
      constructor(title){window.sent.push(title)}
    }""")
    items=[dict(company='IMC',title='Software Engineer Intern',location='Mumbai, India',key='imc:1',posted='2026-01-01',url='https://example.org/')]
    def feed(route):
        route.fulfill(json=dict(jobs=items,sources=['IMC'],failed=[],checked=1700000000))
    t.route('**/api/jobs',feed)
    excerpt='Build latency-sensitive systems in C++.'
    t.route('**/api/job-search',lambda r:r.fulfill(json=dict(
        jobs=[dict(items[0],excerpt=excerpt)],notice='',
        insights=[dict(key='imc:1',quote=excerpt,reason='C++ role')])))
    t.context.route('https://example.org/**',lambda r:r.fulfill(content_type='text/html',body='<title>Employer</title>'))
    t.route('**/api/job',lambda r:r.fulfill(json=dict(description='C++ and data structures')))
    t.route('**/api/capabilities',lambda r:r.fulfill(json={'ai':True}))
    t.route('**/api/fit',lambda r:r.fulfill(json={'text':'Skill evidence'}))
    t.route('**/api/interview',lambda r:r.fulfill(json=dict(question='Tell me more?',strength='Clear',gap='Be specific',drill='Repeat')))
    t.goto('http://127.0.0.1:8080/interview')
    def click(name):
        t.locator('[data-career="'+name+'"]').first.click()
    t.wait_for_selector('.listing')
    t.fill('#askJobs','C++')
    t.check('#useModel')
    click('findJobs')
    t.wait_for_selector('.citation')
    for selector in ('.citation','.jobLink','.applyJob'):
        link=t.locator(selector).first
        assert link.get_attribute('href')==items[0]['url']
        with t.expect_popup() as result:
            link.click()
        result.value.wait_for_load_state('domcontentloaded')
        assert result.value.title()=='Employer'
        result.value.close()
    click('resetSearch')
    click('save-imc:1')
    click('watch')
    click('notify')
    assert t.evaluate('sent.length')==0
    items.append(dict(items[0],key='imc:2',title='C++ Software Engineer'))
    click('search')
    click('refresh')
    t.wait_for_selector('[data-career="open-imc:2"]')
    click('alerts')
    assert t.evaluate('sent.length')==1
    assert t.locator('.listing').count()==1
    click('open-imc:2')
    assert t.locator('.similar').count()==1
    t.get_by_text('C++ and data structures',exact=True).wait_for()
    t.fill('#profile','I built a C++ project.')
    click('fit')
    t.get_by_text('Skill evidence').wait_for()
    click('mock')
    assert 'C++ Software Engineer' in t.input_value('#brief')
    for mode in ['ai','local']:
        t.select_option('#mode',mode)
        click('begin')
        for i in range(3):
            t.fill('#response','I used an array to store results.')
            click('submit')
            t.wait_for_timeout(150)
        with t.expect_download() as dl:
            click('report')
        assert 'array' in dl.value.path().read_text()
        t.once('dialog',lambda d:d.accept())
        click('reset')
    click('saved')
    assert t.locator('.listing').count()==1
    assert not errors,errors
    print('Bookmarks, alerts, fit analysis, AI and local practice, report passed')
