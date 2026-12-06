"""Read-only, bounded specification audit. This does not evaluate software acceptance."""
from pathlib import Path
import json
import re
import sys

METHODS = {'get', 'post', 'patch'}
REPLY = '/sessions/{session_id}/requests/{request_id}/reply'
VERSIONED = {
    REPLY,
    '/knowledge-candidates/{candidate_id}/review',
    '/knowledge-candidates/{candidate_id}/implementation',
}
RETIRED = {'/auth/register', '/auth/login', '/auth/password-login', '/billing', '/users', '/tickets'}

def load_baseline(root):
    root = Path(root)
    def text(name): return (root / name).read_text(encoding='utf-8')
    return {
        'contract': json.loads(text('contracts/openapi.json')),
        'tickets': json.loads(text('contracts/implementation-tickets.json')),
        'prd': text('docs/01-prd.md'), 'acceptance': text('docs/08-acceptance.md'),
        'api_prose': text('docs/05-api-contract.md'), 'readme': text('contracts/README.md'),
    }

def audit_baseline(inputs):
    contract, errors = inputs['contract'], []
    schemas = contract.get('components', {}).get('schemas', {})
    object_count = 0
    def error(code, location, message):
        errors.append({'code': code, 'location': location, 'message': message})

    def walk(schema, location, inherited_closed=False):
        nonlocal object_count
        if schema is False: return
        if schema is True or schema == {}:
            if not inherited_closed: error('UNBOUNDED_SCHEMA', location, 'Unconstrained JSON schema')
            return
        if not isinstance(schema, dict):
            error('SCHEMA_SHAPE', location, 'Schema is not an object or boolean')
            return
        kinds = schema.get('type', [])
        kinds = [kinds] if isinstance(kinds, str) else kinds
        is_object = 'object' in kinds or 'properties' in schema
        closed = inherited_closed or schema.get('additionalProperties') is False or bool(kinds and 'object' not in kinds)
        shape_keys = {'type', '$ref', 'const', 'enum', 'allOf', 'anyOf', 'oneOf', 'not'}
        if not inherited_closed and not shape_keys.intersection(schema):
            error('UNBOUNDED_SCHEMA', location, 'Annotations or standalone refinements do not define a constrained value shape')
        if is_object:
            object_count += 1
            if not closed: error('OPEN_OBJECT', location, 'Object fields are not closed by this schema or its same-instance parent')
        # A composition refinement constrains the SAME value. Properties/items do not.
        for keyword in ('allOf', 'anyOf', 'oneOf'):
            for index, child in enumerate(schema.get(keyword, [])):
                walk(child, f'{location}/{keyword}/{index}', closed)
        for keyword in ('not', 'if', 'then', 'else'):
            if keyword in schema: walk(schema[keyword], location+'/'+keyword, closed)
        for keyword in ('properties', 'patternProperties', '$defs'):
            for name, child in schema.get(keyword, {}).items():
                walk(child, location+'/'+keyword+'/'+name, False)
        for keyword in ('items', 'contains'):
            if keyword in schema: walk(schema[keyword], location+'/'+keyword, False)
        for index, child in enumerate(schema.get('prefixItems', [])):
            walk(child, f'{location}/prefixItems/{index}', False)
        if isinstance(schema.get('additionalProperties'), dict):
            walk(schema['additionalProperties'], location+'/additionalProperties', False)

    for name, schema in schemas.items():
        walk(schema, '#/components/schemas/'+name)

    def named_json(schema, location):
        reference = schema.get('$ref', '') if isinstance(schema, dict) else ''
        prefix = '#/components/schemas/'
        if not reference.startswith(prefix) or reference[len(prefix):] not in schemas:
            error('NAMED_JSON_SCHEMA', location, 'JSON request/success body must name a current component schema')

    def header(operation, name):
        for parameter in operation.get('parameters', []):
            if '$ref' in parameter:
                prefix = '#/components/parameters/'
                reference = parameter['$ref']
                parameter = contract.get('components', {}).get('parameters', {}).get(reference[len(prefix):], {}) if reference.startswith(prefix) else {}
            if parameter.get('in') == 'header' and parameter.get('name', '').lower() == name.lower() and parameter.get('required') is True:
                return True
        return False

    operations = []
    for path, methods in contract.get('paths', {}).items():
        if path in RETIRED or path.startswith(('/billing/', '/auth/register/', '/workspaces/')):
            error('RETIRED_ROUTE', path, 'Retired hosted/global route is not part of the local baseline')
        for method, operation in methods.items():
            if method not in METHODS: continue
            location = method.upper()+' '+path
            operations.append(location)
            body = operation.get('requestBody', {}).get('content', {}).get('application/json')
            if body is not None: named_json(body.get('schema'), location+' request')
            for status, response in operation.get('responses', {}).items():
                media = response.get('content', {}).get('application/json')
                if str(status).startswith('2') and media is not None:
                    named_json(media.get('schema'), location+' response '+str(status))
            if method in ('post', 'patch') and path not in ('/local/bootstrap', '/auth/logout') and not header(operation, 'Idempotency-Key'):
                error('MUTATION_IDEMPOTENCY', location, 'Current common contract requires UUID Idempotency-Key; missing declaration')
            if path in VERSIONED and method == 'post' and not header(operation, 'If-Match'):
                error('VERSION_HEADER', location, 'Missing the declared resource If-Match header')

    reply = contract.get('paths', {}).get(REPLY, {}).get('post', {})
    if reply.get('x-etag-resource') != 'provider_request':
        error('PROVIDER_REPLY_ETAG_TARGET', REPLY, 'Provider replies match the original provider_request ETag, not the session ETag')
    if 'provider reply用provider request ETag' not in inputs['api_prose']:
        error('PROVIDER_REPLY_ETAG_PROSE', 'docs/05-api-contract.md', 'Common prose must distinguish provider request ETag from session ETag')
    count = re.search(r'(\d+)\s*项\s*GET/POST/PATCH', inputs['readme'])
    if not count or int(count.group(1)) != len(operations):
        error('SUMMARY_OPERATIONS', 'contracts/README.md', 'Summary count differs from current '+str(len(operations))+' operations')

    requirements = set(re.findall(r'^- (FR-\d{3})：', inputs['prd'], re.M))
    acceptance = set(re.findall(r'^\| (AT-\d{3}) ', inputs['acceptance'], re.M))
    code = [ticket for ticket in inputs['tickets']['tickets'] if ticket.get('kind') != 'documentation']
    for identifiers, field in ((requirements, 'requirements'), (acceptance, 'acceptance_tests')):
        assigned = {item for ticket in code for item in ticket[field]}
        for identifier in sorted(identifiers-assigned):
            error('CODE_RESPONSIBILITY', identifier, identifier+' has no software implementation/acceptance responsibility ticket')
    return {
        'status': 'failed_documentation_audit' if errors else 'passed_documentation_audit',
        'errors': errors, 'operations': len(operations), 'named_schemas': len(schemas),
        'object_schema_occurrences': object_count, 'requirements': len(requirements), 'acceptance_cases': len(acceptance),
        'software_acceptance': 'not_evaluated',
        'scope': 'Read-only bounded specification checks; not JSON Schema instance validation, runtime route parity, installed software, provider or release acceptance',
    }

if __name__ == '__main__':
    report = audit_baseline(load_baseline(Path(__file__).resolve().parents[1]))
    print(json.dumps(report, ensure_ascii=False, indent=2))
    sys.exit(1 if report['errors'] else 0)
