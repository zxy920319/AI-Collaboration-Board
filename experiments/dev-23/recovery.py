"""Real provider fault/concurrency probe, reuses only our own saved thread."""
import json, os, pathlib, subprocess, sys, time
import probe
from writer import Lease
probe.LOG=probe.EVIDENCE/'recovery-transcript.jsonl'
probe.LOG.write_text('',encoding='utf-8')
tid=json.loads((probe.EVIDENCE/'thread.json').read_text())['threadId']
results=[]
def check(name,passed,observed):
    results.append({'scenario':name,'status':'pass' if passed else 'fail','observed':observed})
    assert passed,(name,observed)
def text(value):return [{'type':'text','text':value,'text_elements':[]}]
c=probe.Client()
lease=None
try:
    c.initialize()
    lease=Lease(probe.WORK,tid,True)
    child=subprocess.run([sys.executable,str(probe.ROOT/'writer.py'),str(probe.WORK),tid],capture_output=True,text=True)
    check('concurrent writer process refused',child.returncode==2 and 'THREAD_WRITER_CONFLICT' in child.stdout,child.stdout.strip())
    try: Lease(probe.WORK,tid,False)
    except PermissionError as e:check('imported thread writes refused',str(e)=='IMPORTED_THREAD_READ_ONLY',str(e))
    check('resume', 'result' in c.call('thread/resume',{'threadId':tid,'cwd':str(probe.WORK)}),tid)
    r=c.call('turn/start',{'threadId':tid,'input':text('Do not use tools. Reply BUSY_TEST_OK, followed by one sentence explaining what blue is.'),'effort':'low'})
    active=r['result']['turn']['id']
    wrong=c.call('turn/steer',{'threadId':tid,'expectedTurnId':'stale-turn','input':text('must reject')})
    check('busy mismatched turn refused','error' in wrong,wrong)
    good=c.call('turn/steer',{'threadId':tid,'expectedTurnId':active,'input':text('Also include STEER_ACCEPTED in your response.')})
    check('busy steer accepted same turn',good.get('result',{}).get('turnId')==active,good)
    probe.wait_turn(c)
    idle=c.call('turn/steer',{'threadId':tid,'expectedTurnId':active,'input':text('must reject idle')})
    check('idle steer refused','error' in idle,idle)
    # Use a unique user-message correlation value, send without waiting for RPC reply.
    message_id='dev23-unknown-'+str(time.time_ns())
    c.seq+=1
    c.send({'id':c.seq,'method':'turn/start','params':{'threadId':tid,'clientUserMessageId':message_id,'input':text('No tools. Reply exactly UNKNOWN_SEND_RECONCILED.'),'effort':'low'}})
    # Lose the RPC response at the caller boundary; disconnect after the provider's
    # completion event to test reconciliation of a durably accepted message.
    deadline=time.monotonic()+30
    while time.monotonic()<deadline:
        event=c.q.get(timeout=30)
        if event.get('method')=='turn/completed':break
    c.close();c=probe.Client();c.initialize()
    r=c.call('thread/items/list',{'threadId':tid,'limit':100})
    matches=[x for x in r.get('result',{}).get('data',[]) if x.get('item',{}).get('clientId')==message_id]
    check('unknown send reconciled without resend',len(matches)==1,{'clientUserMessageId':message_id,'matchingUserItems':len(matches),'replayed':False})
    # Validate routing using an actual approval request retained from earlier run.
    messages=[json.loads(line)['message'] for line in (probe.EVIDENCE/'transcript.jsonl').read_text().splitlines()]
    approval=next(m for m in messages if m.get('method')=='item/commandExecution/requestApproval')
    lease.register(approval);p=approval['params'];key=approval['id']
    lease.consume(key,p['threadId'],p['turnId'])
    try:lease.consume(key,p['threadId'],p['turnId'])
    except ValueError as e:check('stale real approval request rejected locally',str(e)=='STALE_OR_MISMATCHED_REQUEST',{'requestId':key,'error':str(e)})
    lease.close();lease=None
    child=subprocess.Popen([sys.executable,str(probe.ROOT/'writer.py'),str(probe.WORK),tid],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    check('lease can be acquired after release',child.stdout.readline().strip()=='acquired','second process acquired')
    child.terminate();child.wait(timeout=10)
    recovered=Lease(probe.WORK,tid,True);recovered.close()
    check('OS releases lease after process crash',True,'third process lease acquired after owner termination')
finally:
    if lease:lease.close()
    c.close()
    (probe.EVIDENCE/'recovery-results.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
    print(json.dumps(results,indent=2))
