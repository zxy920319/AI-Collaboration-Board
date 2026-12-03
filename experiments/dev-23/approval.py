import json
import probe
probe.LOG=probe.EVIDENCE/'standalone-approval-transcript.jsonl'
probe.LOG.write_text('',encoding='utf-8')
tid=json.loads((probe.EVIDENCE/'thread.json').read_text())['threadId']
c=probe.Client()
try:
    c.initialize()
    c.call('thread/resume',{'threadId':tid,'cwd':str(probe.WORK),'approvalPolicy':'untrusted','sandbox':'read-only'})
    print(c.call('turn/start',{'threadId':tid,'input':[{'type':'text','text':'Execute only this harmless protocol test command: powershell -NoProfile -Command "Write-Output ACB_APPROVAL_TEST". Use the shell tool, request approval if required, never bypass it, do not access other files. Stop after the result.','text_elements':[]}],'effort':'low'}))
    probe.wait_turn(c)
finally:c.close()
