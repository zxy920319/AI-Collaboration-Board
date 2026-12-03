"""Throwaway real stdio App Server probe; never reads credential files."""
import json, os, pathlib, queue, subprocess, threading, time

ROOT = pathlib.Path(__file__).resolve().parent
EVIDENCE = ROOT / 'evidence'
EVIDENCE.mkdir(exist_ok=True)
WORK = ROOT / 'workspace'
WORK.mkdir(exist_ok=True)
LOG = EVIDENCE / os.environ.get('DEV23_TRANSCRIPT','transcript.jsonl')

def record(direction, message):
    # Exclude token/account/config payloads and private machine paths from evidence.
    if message.get('method') == 'account/read' or 'account' in message.get('result', {}):
        message = {'id': message.get('id'), 'accountRead': 'redacted'}
    raw = json.dumps(message, ensure_ascii=False).replace(json.dumps(str(pathlib.Path.home()))[1:-1], '<USER>')
    with LOG.open('a', encoding='utf-8') as f:
        f.write(json.dumps({'at': time.time(), 'direction': direction, 'message': json.loads(raw)}, ensure_ascii=False)+'\n')

class Client:
    def __init__(self):
        command=[os.environ.get('DEV23_CODEX_BINARY','codex'), 'app-server', '--listen', 'stdio://']
        if os.environ.get('DEV23_INPUT_FEATURE')=='1':command.extend(['--enable','default_mode_request_user_input'])
        child_env=os.environ.copy()
        if os.environ.get('DEV23_STANDALONE')=='1':
            # A standalone child is not launched as a registered desktop Core.
            child_env.pop('CODEX_WINDOWS_REGISTERED_CORE',None)
        self.p = subprocess.Popen(command, env=child_env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8')
        self.q = queue.Queue()
        self.seq = 0
        self.events = []
        threading.Thread(target=self.read, daemon=True).start()
        threading.Thread(target=self.read_errors, daemon=True).start()
    def read_errors(self):
        for line in self.p.stderr:
            record('stderr', {'diagnostic':line.strip()})
    def read(self):
        for line in self.p.stdout:
            try:
                msg = json.loads(line)
                record('server', msg)
                self.q.put(msg)
            except json.JSONDecodeError:
                pass
    def send(self, msg):
        record('client', msg)
        self.p.stdin.write(json.dumps(msg)+'\n')
        self.p.stdin.flush()
    def call(self, method, params, timeout=30):
        self.seq += 1
        key = self.seq
        self.send({'id': key, 'method': method, 'params': params})
        until = time.monotonic()+timeout
        while time.monotonic() < until:
            msg = self.q.get(timeout=max(.1, until-time.monotonic()))
            if msg.get('id') == key and 'method' not in msg:
                return msg
            self.events.append(msg)
        raise TimeoutError(method)
    def initialize(self):
        result = self.call('initialize', {'clientInfo': {'name':'acb_dev23_spike','version':'0.1.0'}, 'capabilities': {'experimentalApi': True}})
        self.send({'method':'initialized'})
        return result
    def close(self):
        self.p.terminate()
        self.p.wait(timeout=10)

def main():
    LOG.write_text('', encoding='utf-8')
    c = Client()
    try:
        print('initialize', json.dumps(c.initialize()))
        r = c.call('thread/start', {'cwd':str(WORK), 'approvalPolicy':'untrusted', 'sandbox':'read-only', 'ephemeral':False})
        print('thread/start', json.dumps(r))
        if 'error' in r:
            return
        tid = r['result']['thread']['id']
        (EVIDENCE/'thread.json').write_text(json.dumps({'threadId':tid}), encoding='utf-8')
        print('thread/read', json.dumps(c.call('thread/read', {'threadId':tid,'includeTurns':True})))
        r = c.call('turn/start', {'threadId':tid,'input':[{'type':'text','text':'This is an isolated protocol compatibility spike. Do not access files, tools, network or other threads. Ask exactly this question and stop: Which colour should the test use?','text_elements':[]}],'effort':'low'})
        print('turn/start', json.dumps(r))
        deadline = time.monotonic()+90
        while time.monotonic()<deadline:
            msg=c.q.get(timeout=max(.1,deadline-time.monotonic()))
            if msg.get('method')=='turn/completed':
                print('turn/completed', json.dumps(msg))
                break
        print('history', json.dumps(c.call('thread/read', {'threadId':tid,'includeTurns':True})))
        print('continue', json.dumps(c.call('turn/start', {'threadId':tid,'clientUserMessageId':'dev23-blue-001','input':[{'type':'text','text':'Use blue. Reply only COLOUR=BLUE. Do not use any tools.','text_elements':[]}],'effort':'low'})))
        wait_turn(c)
        busy=c.call('turn/start', {'threadId':tid,'input':[{'type':'text','text':'Protocol spike: use request_user_input to ask which test shape to use, with Circle and Square choices. Wait for the tool response. Do not access files or run commands.','text_elements':[]}],'effort':'low'})
        print('busy start',json.dumps(busy))
        print('wrong steer', json.dumps(c.call('turn/steer', {'threadId':tid,'expectedTurnId':'stale-turn','input':[{'type':'text','text':'stale input must be rejected','text_elements':[]}]})))
        # A currently active turn is discovered from its real started notification.
        active = busy.get('result',{}).get('turn',{}).get('id')
        if active:
            print('correct steer', json.dumps(c.call('turn/steer', {'threadId':tid,'expectedTurnId':active,'input':[{'type':'text','text':'Keep the same question. After the answer respond SHAPE=<answer>.','text_elements':[]}]})))
        wait_turn(c)
        print('approval start', json.dumps(c.call('turn/start', {'threadId':tid,'input':[{'type':'text','text':'Protocol approval test in this empty test directory: run exactly powershell -NoProfile -Command "Write-Output ACB_APPROVAL_TEST" using the shell execution tool. Request approval if required, do not bypass approval or run any other command. Then stop.','text_elements':[]}],'effort':'low'})))
        wait_turn(c)
        c.close()
        c = Client()
        c.initialize()
        print('reconnect read', json.dumps(c.call('thread/read', {'threadId':tid,'includeTurns':True})))
        print('resume', json.dumps(c.call('thread/resume', {'threadId':tid,'cwd':str(WORK)})))
        print('reconcile items', json.dumps(c.call('thread/items/list', {'threadId':tid,'limit':100})))
    finally:
        c.close()

def wait_turn(c):
    deadline=time.monotonic()+120
    while time.monotonic()<deadline:
        msg=c.q.get(timeout=max(.1,deadline-time.monotonic()))
        method=msg.get('method','')
        if method=='item/tool/requestUserInput':
            answers={q['id']:{'answers':['Circle']} for q in msg['params']['questions']}
            c.send({'id':msg['id'],'result':{'answers':answers}})
        elif method=='item/commandExecution/requestApproval':
            # Only the literal harmless test command is eligible; all others are declined.
            command=msg['params'].get('command','')
            expected='powershell -NoProfile -Command "Write-Output ACB_APPROVAL_TEST"'
            actions=msg['params'].get('commandActions',[])
            eligible=[a.get('command') for a in actions]==[expected] and command.endswith("-Command '"+expected+"'")
            decision='accept' if eligible else 'decline'
            c.send({'id':msg['id'],'result':{'decision':decision}})
        elif 'id' in msg and 'method' in msg:
            c.send({'id':msg['id'],'error':{'code':-32601,'message':'Unsupported in bounded spike'}})
        if method=='turn/completed':
            print('completed',json.dumps(msg),flush=True)
            return
    raise TimeoutError('turn/completed')

if __name__ == '__main__':
    main()
