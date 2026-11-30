"""Validate a standalone design package. No network or project mutation."""
from pathlib import Path
import hashlib
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
errors=[]
def check(ok, message):
    if not ok: errors.append(message)
def load(name):
    return json.loads((ROOT/name).read_text(encoding='utf-8'))

markdown=list(ROOT.rglob('*.md'))
for path in markdown:
    text=path.read_text(encoding='utf-8')
    check(text.count('```')%2==0, 'Unbalanced code fence: '+str(path.relative_to(ROOT)))
    for link in re.findall(r'\]\(([^)]+)\)',text):
        if re.match(r'[a-zA-Z][a-zA-Z0-9+.-]*:|#',link):continue
        target=(path.parent/link.split('#')[0]).resolve()
        check(target.is_relative_to(ROOT) and target.is_file(), 'Broken/escaping link: '+str(path.relative_to(ROOT))+' -> '+link)

prd=(ROOT/'docs/01-prd.md').read_text(encoding='utf-8')
acceptance=(ROOT/'docs/08-acceptance.md').read_text(encoding='utf-8')
requirements=set(re.findall(r'^- (FR-\d{3})：',prd,re.M))
traced=set(re.findall(r'FR-\d{3}',acceptance))
check(not requirements-traced,'Untraced requirements: '+str(sorted(requirements-traced)))
check(not traced-requirements,'Unknown requirements: '+str(sorted(traced-requirements)))
at=set(re.findall(r'^\| (AT-\d{3}) ',acceptance,re.M))
tickets=load('contracts/implementation-tickets.json')['tickets']
byid={t['id']:t for t in tickets}
check(len(byid)==len(tickets),'Duplicate implementation ticket IDs')
check(set(byid)=={f'DEV-{n:02}' for n in range(1,len(tickets)+1)},'Unexpected implementation ticket numbering')
for ticket in tickets:
    check((ROOT/ticket['file']).is_file(),'Missing ticket file '+ticket['id'])
    check(set(ticket['depends_on'])<=set(byid),'Unknown dependency '+ticket['id'])
    check(set(ticket['requirements'])<=requirements,'Unknown FR in '+ticket['id'])
    check(set(ticket['acceptance_tests'])<=at,'Unknown AT in '+ticket['id'])
visiting=set();visited=set()
def visit(tid):
    if tid in visiting:errors.append('Ticket dependency cycle at '+tid);return
    if tid in visited:return
    visiting.add(tid)
    for dep in byid[tid]['depends_on']:
        if dep in byid:visit(dep)
    visiting.remove(tid);visited.add(tid)
for tid in byid:visit(tid)

contract=load('contracts/openapi.json')
check(contract.get('openapi')=='3.1.0','Unexpected OpenAPI version')
api=(ROOT/'docs/05-api-contract.md').read_text(encoding='utf-8')
prose_routes=set(re.findall(r'^\| (GET|POST|PATCH) (\S+) \|',api,re.M))
machine_routes={(method.upper(),path) for path,methods in contract['paths'].items() for method in methods}
check(prose_routes==machine_routes,'API route mismatch: '+str(sorted(prose_routes^machine_routes)))
ops=[]
for path,methods in contract['paths'].items():
    for method,op in methods.items():
        ops.append(op['operationId'])
        check(bool(op.get('responses')),'No response '+method+' '+path)
        declared={p.get('name') for p in op.get('parameters',[]) if p.get('in')=='path'}
        check(declared==set(re.findall(r'\{([^}]+)\}',path)),'Path parameter mismatch '+path)
check(len(ops)==len(set(ops)),'Duplicate operationId')
def walk_refs(value):
    if isinstance(value,dict):
        if '$ref' in value:
            link=value['$ref']
            check(link.startswith('#/'),'Unexpected external JSON reference '+link)
            if link.startswith('#/'):
                item=contract
                try:
                    for part in link[2:].split('/'):item=item[part.replace('~1','/').replace('~0','~')]
                except (KeyError,TypeError):errors.append('Broken JSON ref '+link)
        for x in value.values():walk_refs(x)
    elif isinstance(value,list):
        for x in value:walk_refs(x)
walk_refs(contract)

sample=load('examples/sample-context.json')['data']
raw=json.dumps(sample['content'],ensure_ascii=False,sort_keys=True,separators=(',',':')).encode('utf-8')
check(hashlib.sha256(raw).hexdigest()==sample['snapshot_sha256'],'Context sample hash mismatch')
instruction=sample['content']['instruction']
check(hashlib.sha256(instruction['body'].encode('utf-8')).hexdigest()==instruction['sha256'],'Instruction sample hash mismatch')
check('content' in sample and 'etag' in sample['ticket'],'Context sample envelope mismatch')

manifest_path=ROOT/'package-manifest.json'
if manifest_path.exists():
    manifest=load('package-manifest.json')
    records=manifest['files']
    listed={record['file'] for record in records}
    actual={p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.suffix!='.pyc' and p.name!='package-manifest.json'}
    check(len(listed)==len(records),'Duplicate manifest entries')
    check(listed==actual,'Manifest coverage mismatch: '+str(sorted(listed^actual)))
    check(manifest.get('counts')=={'requirements':len(requirements),'acceptance_cases':len(at),'implementation_tickets':len(tickets),'api_operations':len(machine_routes)},'Manifest counts mismatch')
    for record in records:
        p=ROOT/record['file']
        check(p.is_file(),'Missing manifest file '+record['file'])
        if p.is_file():
            check(len(p.read_bytes())==record['bytes'],'Manifest byte count mismatch '+record['file'])
            check(hashlib.sha256(p.read_bytes()).hexdigest()==record['sha256'],'Changed manifest file '+record['file'])
else:
    errors.append('Missing package-manifest.json')

report={'status':'passed' if not errors else 'failed','markdown_files':len(markdown),'requirements':len(requirements),'acceptance_cases':len(at),'implementation_tickets':len(tickets),'api_operations':len(machine_routes),'errors':errors,'scope':'Documentation structure and references only; not application or full OpenAPI validation'}
print(json.dumps(report,ensure_ascii=False,indent=2))
sys.exit(1 if errors else 0)
