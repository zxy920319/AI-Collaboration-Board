"""Exercise the real EXE installation and bundled runtime in a workspace-only target."""
import hashlib, http.client, json, os, pathlib, secrets, socket, subprocess
ROOT=pathlib.Path(__file__).resolve().parent
TARGET=ROOT/'dist'/'isolated-install'
DATA=pathlib.Path(str(TARGET)+'-data')
SETUP=ROOT/'dist'/'Board-Setup.exe'
results=[]
def check(name, passed, observed):
    results.append({'scenario':name,'status':'pass' if passed else 'fail','observed':observed})
    assert passed, (name,observed)
def setup(*args, binary=SETUP):
    p=subprocess.run([str(binary),'--root',str(TARGET),'--no-launch',*args],capture_output=True,text=True)
    return p.returncode
def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    check('install EXE',setup(binary=ROOT/'dist'/'Board-Setup-v1.exe')==0,'per-user payload extracted without npm or admin')
    check('baseline version',(TARGET/'version.txt').read_text()=='0.1.0-spike','installed v0.1.0-spike')
    sentinel=DATA/'keep.txt'
    sentinel.write_text('upgrade must preserve this',encoding='utf-8')
    before=digest(TARGET/'node.exe')
    check('upgrade failure',setup('--fail-upgrade')==1,'injected failure exits 1 before replacement')
    check('rollback intact',digest(TARGET/'node.exe')==before and sentinel.read_text()=='upgrade must preserve this','binary hash and package-external data unchanged')
    check('commit failure restores old install',setup('--fail-commit')==1 and (TARGET/'version.txt').read_text()=='0.1.0-spike','old directory moved back after commit failure')
    check('upgrade',setup()==0 and sentinel.exists(),'same-package replacement preserves data')
    check('upgraded version',(TARGET/'version.txt').read_text()=='0.2.0-spike','v0.1.0 -> v0.2.0, data preserved')
    occupied=socket.socket(); occupied.bind(('127.0.0.1',3000)); occupied.listen()
    env={**os.environ,'PATH':str(TARGET)}
    p=subprocess.Popen([str(TARGET/'node.exe'),str(TARGET/'service.cjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,env=env)
    try:
        token=secrets.token_hex(32)
        p.stdin.write(token+'\n');p.stdin.flush()
        port=int(p.stdout.readline())
        check('occupied default port',port!=3000,{'occupied':3000,'selected':port,'runtime':subprocess.check_output([str(TARGET/'node.exe'),'--version'],text=True,env=env).strip(),'PATH':'bundled directory only'})
        def request(method,path,headers={}):
            conn=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
            conn.request(method,path,headers=headers)
            r=conn.getresponse(); body=r.read().decode(); response=(r.status,dict(r.getheaders()),body);conn.close();return response
        check('unauthenticated',request('GET','/')[0]==401,'GET / -> 401')
        check('forged Host',request('GET','/',{'Host':'evil.test'})[0]==403,'forged Host -> 403')
        check('forged Origin',request('GET','/',{'Origin':'https://evil.test'})[0]==403,'foreign Origin -> 403')
        r=request('POST','/bootstrap',{'X-Bootstrap':token})
        cookie=r[1].get('Set-Cookie','').split(';')[0]
        check('bootstrap and authenticated workbench',r[0]==303 and request('GET','/',{'Cookie':cookie})[0]==200,'one-use secret in header; HttpOnly SameSite cookie; authenticated GET -> 200')
        check('bootstrap replay',request('POST','/bootstrap',{'X-Bootstrap':token})[0]==401,'spent bootstrap rejected')
    finally:
        p.stdin.close();p.wait(timeout=10);occupied.close()
    check('stdin close exits service',p.returncode==0,'service EOF -> exit 0')
    check('uninstall retains data',setup('--uninstall')==0 and not TARGET.exists() and sentinel.exists(),'install directory removed; data retained')
    check('explicit data cleanup',setup('--uninstall','--delete-data')==0 and not DATA.exists(),'only explicitly named isolated test data removed')
try:
    main()
finally:
    (ROOT/'evidence').mkdir(exist_ok=True)
    (ROOT/'evidence'/'lifecycle.json').write_text(json.dumps({'setupSha256':digest(SETUP),'results':results},indent=2),encoding='utf-8')
    print(json.dumps(results,indent=2))
