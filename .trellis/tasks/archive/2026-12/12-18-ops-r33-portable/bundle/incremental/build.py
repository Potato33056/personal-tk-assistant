"""Render one local HTML updater with no remote assets, service, credentials or script dependencies."""
from delta import here,target,pins
from pathlib import Path
from hashlib import sha256
from base64 import b64encode
from subprocess import check_output
import json,re
def text(name):return (here/name).read_text('utf8')
def b64(data):return b64encode(data).decode('ascii')
def hashcode(value):return "'sha256-"+b64(sha256(value.encode()).digest())+"'"
def git(path):
    return check_output(['git','show','870d9a2f4b397499e3cc539cc085db24b55283ef:src/'+path],
                        cwd=here.parents[2]).decode('utf8').replace('\r\n','\n')
plan=text('plan.json')
assert json.loads(plan)['output']['sha']==pins[-1]
js="'use strict';\n(()=>{\nconst plan="+plan+";\nconst payload='"+b64((here/'content.bin').read_bytes())+"';\n"+text('apply.js')+"\n})();"
layout=git('app.css')
css=git('ui-theme.css')+'\n'+layout[layout.index(':root {'):layout.index('.shell {')]+'\n'+text('view.css')
assert not re.search(r'@import|url\(|</style',css,re.I)
assert not re.search(r'</script|\b(fetch|eval|WebSocket|XMLHttpRequest|sendBeacon|openDatabase|window\.open)\s*\(',js,re.I)
policy="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; style-src "+hashcode(css)+"; script-src "+hashcode(js)
page=text('page.html').replace('<!--POLICY-->','<meta http-equiv="Content-Security-Policy" content="'+policy+'">').replace('<!--STYLE-->','<style>'+css+'</style>').replace('<!--SCRIPT-->','<script>'+js+'</script>')
assert '<!--' not in page
out=here/'星轨-R32或R31到R33-离线更新.html'
out.write_text(page,encoding='utf8',newline='\n')
print(out.name,out.stat().st_size,sha256(out.read_bytes()).hexdigest())
