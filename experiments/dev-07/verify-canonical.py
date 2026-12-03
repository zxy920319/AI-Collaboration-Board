import hashlib,json
from pathlib import Path
source=json.loads((Path(__file__).parent/'canonical-fixtures.json').read_text(encoding='utf-8'))
for case in source['cases']:
 value=json.dumps(case['input'],ensure_ascii=False,sort_keys=True,separators=(',',':'))
 assert value==case['canonical']
 assert hashlib.sha256(value.encode('utf-8')).hexdigest()==case['sha256']
print(json.dumps({'status':'passed','runtime':'Python','cases':len(source['cases'])}))
