"""Check real captured provider events; this does not replace live probes."""
import hashlib,json,pathlib
root=pathlib.Path(__file__).resolve().parent
e=root/'evidence'
def read(name):return [json.loads(l) for l in (e/name).read_text(encoding='utf-8').splitlines()]
base=read('cli-0.172.0-transcript.jsonl')
approval=read('standalone-approval-transcript.jsonl')
checks=[]
def check(name,passed,details):
    checks.append({'scenario':name,'status':'pass' if passed else 'fail','observed':details})
def routed(records,method,key):
    for i,r in enumerate(records):
        m=r['message']
        if r['direction']=='server' and m.get('method')==method:
            for response in records[i+1:]:
                reply=response['message']
                if response['direction']=='client' and reply.get('id')==m['id'] and key in reply.get('result',{}):
                    return {'requestId':m['id'],'threadId':m['params']['threadId'],'turnId':m['params']['turnId'],'response':reply['result']}
    return None
input_route=routed(base,'item/tool/requestUserInput','answers')
approval_route=routed(approval,'item/commandExecution/requestApproval','decision')
check('input request routed by original id',bool(input_route),input_route)
check('tool approval routed by original id',bool(approval_route),approval_route)
command=next((r['message']['params']['item'] for r in approval if r['message'].get('method')=='item/completed' and r['message']['params']['item']['type']=='commandExecution'),{})
check('approved command actually executed',command.get('exitCode')==0 and command.get('aggregatedOutput','').strip()=='ACB_APPROVAL_TEST',{'exitCode':command.get('exitCode'),'output':command.get('aggregatedOutput')})
for label,word in [('question received','Which colour should the test use?'),('same-thread continuation','COLOUR=BLUE'),('input answer reached model','SHAPE=Circle')]:
    matching=[r['message']['params'] for r in base if r['message'].get('method')=='turn/completed' and any(i.get('text')==word for i in r['message']['params']['turn']['items'])]
    check(label,bool(matching),[{'threadId':m['threadId'],'turnId':m['turn']['id']} for m in matching])
results=json.loads((e/'recovery-results.json').read_text())
checks.extend(results)
checks.extend([
 {'scenario':'external desktop import','status':'not_run','observed':'No external user thread authorized or touched; capability disabled.'},
 {'scenario':'open exact thread in desktop app','status':'not_run','observed':'No verified deep link; capability disabled.'},
 {'scenario':'immediate transport-loss certainty','status':'fail','observed':'Early disconnect had zero matching history items; keep unknown, never auto-replay. See early-disconnect-results.json.'},
 {'scenario':'busy unsupported provider version','status':'not_run','observed':'No additional unsupported provider version exercised; disable writes on unverified version.'}
])
(e/'capability-results.json').write_text(json.dumps(checks,indent=2),encoding='utf-8')
print(json.dumps(checks,indent=2))
assert all(c['status']=='pass' for c in checks[:6]+results)
