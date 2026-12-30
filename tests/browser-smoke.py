"""Optional end-to-end smoke test, requires Python Playwright + Chromium."""
import os, subprocess, time, json, pathlib, urllib.request
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','scripts/serve.mjs'],cwd=root,env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True)
try:
    url=server.stdout.readline().strip().split()[-1]
    assert url.startswith('http://127.0.0.1:')
    with sync_playwright() as p:
        opts={'headless':True};
        if os.environ.get('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={'width':1440,'height':960},accept_downloads=True)
        errors=[]; external=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('request',lambda r:external.append(r.url) if not r.url.startswith(url) else None)
        assert page.goto(url).status==200
        assert page.locator('#verdict').inner_text()=='Contract satisfied'
        page.get_by_role('button',name='Wrong response type').click()
        assert page.locator('#verdict').inner_text()=='Contract violation'
        assert '/id · type' in page.locator('#issue-list').inner_text()
        if os.environ.get('CAPTURE')=='1':page.screenshot(path=str(root/'docs/inspector.png'),full_page=True)
        page.locator('#response').fill('{invalid')
        assert page.locator('#verdict').inner_text()=='Unvalidated exchange edits'
        assert page.locator('#export').is_disabled()
        page.get_by_role('button',name='Validate exchange').click()
        assert page.locator('#verdict').inner_text()=='Invalid JSON'
        page.locator('#response').fill('{"x":1e400}')
        page.get_by_role('button',name='Validate exchange').click()
        assert 'non-finite' in page.locator('#verdict-summary').inner_text()
        assert page.locator('#export').is_disabled()
        page.locator('#response').fill('{"id":1.0000000000000001}')
        page.get_by_role('button',name='Validate exchange').click()
        assert 'rounded to an integer' in page.locator('#verdict-summary').inner_text()
        assert page.locator('#export').is_disabled()
        page.locator('#response').fill('{"id":1,"id":2}')
        page.get_by_role('button',name='Validate exchange').click()
        assert 'duplicate object member' in page.locator('#verdict-summary').inner_text()
        assert page.locator('#export').is_disabled()
        page.get_by_role('button',name='Reset fixtures').click()
        page.get_by_role('button',name='Compatibility diff').click()
        assert page.locator('#changes h2').inner_text()=='7 breaking change(s)'
        if os.environ.get('CAPTURE')=='1':page.screenshot(path=str(root/'docs/compatibility.png'),full_page=True)
        page.get_by_role('button',name='Run collection').click()
        assert page.locator('#suite-table tr').count()==12
        assert page.locator('#suite-table').inner_text().count('MET')==12
        with page.expect_download() as download:page.get_by_role('button',name='Export report').click()
        result=json.loads(pathlib.Path(download.value.path()).read_text())
        assert result['kind']=='suite' and len(result['results'])==12
        page.locator('#suite-contract').select_option('candidate')
        assert page.locator('#suite-table').inner_text().count('REGRESSION')==3
        if os.environ.get('CAPTURE')=='1':page.screenshot(path=str(root/'docs/candidate-suite.png'),full_page=True)
        with page.expect_download() as download:page.get_by_role('button',name='Export report').click()
        candidate_report=json.loads(pathlib.Path(download.value.path()).read_text())
        assert candidate_report['source']=='candidate' and candidate_report['contractDocument']['name'].endswith('candidate v2')
        assert len(candidate_report['fixtures'])==12
        page.locator('#suite-table tr').first.get_by_role('button',name='Inspect').click()
        assert page.locator('#verdict').inner_text()=='Contract violation'
        assert 'candidate v2' in page.locator('#inspect-contract').inner_text()
        assert '/warehouse' in page.locator('#issue-list').inner_text()
        page.get_by_role('button',name='Compatibility diff').click()
        page.locator('#new-contract').fill('{}')
        assert page.locator('#changes h2').inner_text()=='Unvalidated contract edits'
        assert page.locator('#export').is_disabled()
        page.get_by_role('button',name='Run collection').click()
        assert 'Configuration error:' in page.locator('#suite-context').inner_text()
        assert page.locator('#export').is_disabled()
        page.get_by_role('button',name='Reset fixtures').click()
        assert page.locator('#verdict').inner_text()=='Contract satisfied'
        # Inspect arbitrary contracts and preserve user-entered evidence; no HTTP execution.
        page.get_by_role('button',name='Compatibility diff').click()
        arbitrary={'name':'Public GitHub repo metadata subset','operations':[{'method':'GET','path':'/repos/bsse23-060/contractforge','responses':{'200':{'type':'object','properties':{'id':{'type':'integer'},'full_name':{'type':'string'},'private':{'type':'boolean'}},'required':['id','full_name','private']}}}]}
        page.locator('#old-contract').fill(json.dumps(arbitrary))
        page.get_by_role('button',name='Inspect edited baseline').click()
        assert 'Public GitHub repo metadata subset' in page.locator('#inspect-contract').inner_text()
        page.locator('#method').select_option('GET')
        page.locator('#route').fill('/repos/bsse23-060/contractforge')
        page.locator('#request').fill('')
        page.locator('#status').fill('200')
        page.locator('#response').fill('{"id":1507687374,"full_name":"bsse23-060/contractforge","private":false,"default_branch":"main","stargazers_count":0}')
        page.get_by_role('button',name='Validate exchange').click()
        assert page.locator('#verdict').inner_text()=='Contract satisfied'
        assert 'Fixture expected' not in page.locator('#verdict-summary').inner_text()
        page.get_by_role('button',name='Compatibility diff').click()
        arbitrary['name']='Candidate requiring tag'
        arbitrary['operations'][0]['responses']['200']['properties']['tag']={'type':'string'}
        arbitrary['operations'][0]['responses']['200']['required'].append('tag')
        page.locator('#new-contract').fill(json.dumps(arbitrary))
        page.get_by_role('button',name='Inspect edited candidate').click()
        assert page.locator('#verdict').inner_text()=='Contract violation'
        assert '/tag · required' in page.locator('#issue-list').inner_text()
        assert page.locator('#route').input_value()=='/repos/bsse23-060/contractforge'
        page.get_by_role('button',name='Compatibility diff').click()
        page.locator('#new-contract').fill('{}')
        page.get_by_role('button',name='Inspect edited candidate').click()
        assert page.locator('#changes h2').inner_text()=='Cannot inspect candidate'
        assert page.locator('#export').is_disabled()
        page.get_by_role('button',name='Reset fixtures').click()
        assert page.locator('#verdict').inner_text()=='Contract satisfied'
        # Replay the demonstration collection; filtered view must not prune exported evidence.
        page.get_by_role('button',name='Release replay',exact=True).click()
        page.get_by_role('button',name='Replay both versions').click()
        assert '3 new regression(s)' in page.locator('#replay-status').inner_text()
        page.get_by_label('Only changed verdicts').check()
        assert page.locator('#replay-table tbody tr').count()==3
        page.get_by_role('button',name='View evidence for CF-01',exact=True).click()
        assert 'Candidate: Reject' in page.locator('#replay-evidence').inner_text()
        assert '/warehouse' in page.locator('#replay-evidence').inner_text()
        with page.expect_download() as download:page.get_by_role('button',name='Export report').click()
        replay_report=json.loads(pathlib.Path(download.value.path()).read_text())
        assert replay_report['kind']=='release-replay' and len(replay_report['results'])==12
        # Real public GitHub repository metadata subset, plus an intentional altered expectation.
        route='/repos/bsse23-060/contractforge'
        sample={'id':1507687374,'full_name':'bsse23-060/contractforge','default_branch':'main','private':False}
        old={'name':'Public repo V1','operations':[{'method':'GET','path':route,'responses':{'200':{'type':'object','properties':{'id':{'type':'integer'}},'required':['id']}}}]}
        new=json.loads(json.dumps(old));new['name']='Public repo V2'
        newschema=new['operations'][0]['responses']['200']
        newschema['properties']['tag']={'type':'string'};newschema['required'].append('tag')
        exchange={'method':'GET','path':route,'status':200,'response':sample}
        cases=[{'id':'observed','title':'Public metadata projection','expected':True,'exchange':exchange},
               {'id':'bad','title':'Missing integer id','expected':False,'exchange':{**exchange,'response':{}}}]
        page.get_by_role('button',name='Compatibility diff').click()
        page.locator('#old-contract').fill(json.dumps(old));page.locator('#new-contract').fill(json.dumps(new))
        page.get_by_role('button',name='Release replay',exact=True).click()
        page.locator('#replay-input').fill(json.dumps(cases))
        page.get_by_role('button',name='Replay both versions').click()
        assert '1 new regression(s)' in page.locator('#replay-status').inner_text()
        page.get_by_role('button',name='View evidence for observed').click()
        assert '/tag · required' in page.locator('#replay-evidence').inner_text()
        with page.expect_download() as download:page.get_by_role('button',name='Export report').click()
        imported=json.loads(pathlib.Path(download.value.path()).read_text())
        assert imported['fixtures']==cases and imported['baseline']==old and imported['candidate']==new
        assert imported['results'][1]['outcome']=='Stable'
        page.locator('#replay-input').fill('[]')
        assert page.locator('#export').is_disabled() and page.locator('#replay-evidence').is_hidden()
        page.get_by_role('button',name='Replay both versions').click()
        assert 'could not run' in page.locator('#replay-status').inner_text()
        assert page.locator('#export').is_disabled() and page.locator('#replay-table tbody tr').count()==0
        page.get_by_role('button',name='Reset fixtures').click()
        page.get_by_role('button',name='Release replay',exact=True).click()
        page.get_by_role('button',name='Replay both versions').click()
        assert page.locator('#replay-table tbody tr').count()==12
        assert not errors,errors
        assert not external,external
        mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        mobile.goto(url)
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert mobile.locator('#verdict').inner_text()=='Contract satisfied'
        if os.environ.get('CAPTURE')=='1':mobile.screenshot(path=str(root/'docs/mobile.png'),full_page=True)
        mobile.get_by_role('button',name='Release replay',exact=True).click()
        mobile.get_by_role('button',name='Replay both versions').click()
        mobile.get_by_label('Only changed verdicts').check()
        mobile.get_by_role('button',name='View evidence for CF-08',exact=True).click()
        assert mobile.locator('#replay-evidence').is_visible()
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        browser.close()
    print('Browser smoke passed: fixture selection, violation pointer, malformed JSON, reset, compatibility diff, baseline/candidate suites, candidate drilldown, configuration rejection, JSON export, mobile width and no external requests.')
finally:
    server.terminate();server.wait(timeout=5)
