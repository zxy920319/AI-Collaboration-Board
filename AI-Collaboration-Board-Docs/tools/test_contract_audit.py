import copy
import re
import unittest
from pathlib import Path
from audit_contracts import audit_baseline, load_baseline

ROOT = Path(__file__).resolve().parents[1]
REPLY = '/sessions/{session_id}/requests/{request_id}/reply'

def proposed_fixture():
    # Proposed corrected declarations only, never runtime/acceptance evidence.
    value = copy.deepcopy(load_baseline(ROOT))
    contract = value['contract']
    count = sum(method in ('get', 'post', 'patch') for methods in contract['paths'].values() for method in methods)
    value['readme'] = re.sub(r'\d+项GET/POST/PATCH', str(count)+'项GET/POST/PATCH', value['readme'])
    value['api_prose'] = value['api_prose'].replace('session binding/resume/send/provider reply用session ETag', 'session binding/resume/send用session ETag；provider reply用provider request ETag')
    contract['paths'][REPLY]['post']['x-etag-resource'] = 'provider_request'
    for path, methods in contract['paths'].items():
        for method, operation in methods.items():
            if method in ('post', 'patch') and path not in ('/local/bootstrap', '/auth/logout'):
                parameters = operation.setdefault('parameters', [])
                if not any(p.get('$ref', '').endswith('/IdempotencyKey') or p.get('name') == 'Idempotency-Key' for p in parameters):
                    parameters.append({'$ref': '#/components/parameters/IdempotencyKey'})
    for path in ('/knowledge-candidates/{candidate_id}/review', '/knowledge-candidates/{candidate_id}/implementation'):
        parameters = contract['paths'][path]['post']['parameters']
        if not any(p.get('$ref', '').endswith('/IfMatch') for p in parameters):
            parameters.append({'$ref': '#/components/parameters/IfMatch'})
    return value

class ContractAuditTests(unittest.TestCase):
    def test_spike_only_ownership_cannot_replace_actual_code_responsibility(self):
        value = proposed_fixture()
        for ticket in value['tickets']['tickets']:
            if ticket.get('kind') == 'code':
                ticket['requirements'] = [x for x in ticket['requirements'] if x != 'FR-106']
                ticket['acceptance_tests'] = [x for x in ticket['acceptance_tests'] if x != 'AT-070']
        errors = audit_baseline(value)['errors']
        for identifier in ('FR-106', 'AT-070'):
            self.assertTrue(any(e['code'] == 'CODE_RESPONSIBILITY' and e['location'] == identifier for e in errors))

    def test_omitted_json_request_and_success_declarations_fail_independently(self):
        for mutation in ('request', 'content', 'success'):
            value = proposed_fixture()
            operation = value['contract']['paths'][REPLY]['post']
            if mutation == 'request': del operation['requestBody']
            if mutation == 'content': del operation['responses']['200']['content']
            if mutation == 'success': del operation['responses']['200']
            self.assertTrue(any(e['code'] == 'NAMED_JSON_SCHEMA' for e in audit_baseline(value)['errors']), mutation)

    def test_array_without_items_cannot_hide_arbitrary_json(self):
        value = proposed_fixture()
        value['contract']['components']['schemas']['RetroCreate']['properties']['untyped_list'] = {'type': 'array'}
        self.assertTrue(any(e['code'] == 'UNBOUNDED_SCHEMA' and 'untyped_list' in e['location'] for e in audit_baseline(value)['errors']))

    def test_exact_retired_workspace_collection_fails_with_correct_summary(self):
        value = proposed_fixture()
        value['contract']['paths']['/workspaces'] = {'get': {'responses': {'200': {'content': {'application/json': {'schema': {'$ref': '#/components/schemas/RetroCreate'}}}}}}}
        count = sum(method in ('get', 'post', 'patch') for methods in value['contract']['paths'].values() for method in methods)
        value['readme'] = re.sub(r'\d+项GET/POST/PATCH', str(count)+'项GET/POST/PATCH', value['readme'])
        errors = audit_baseline(value)['errors']
        self.assertTrue(any(e['code'] == 'RETIRED_ROUTE' for e in errors))
        self.assertFalse(any(e['code'] == 'SUMMARY_OPERATIONS' for e in errors))

    def test_session_binding_resume_and_send_each_require_version_header(self):
        for path, method in (('/sessions/{session_id}/binding', 'patch'), ('/sessions/{session_id}/resume', 'post'), ('/sessions/{session_id}/send', 'post')):
            value = proposed_fixture()
            op = value['contract']['paths'][path][method]
            op['parameters'] = [p for p in op['parameters'] if not p.get('$ref', '').endswith('/IfMatch')]
            errors = audit_baseline(value)['errors']
            self.assertTrue(any(e['code'] == 'VERSION_HEADER' for e in errors), path)
            self.assertFalse(any(e['code'] == 'MUTATION_IDEMPOTENCY' for e in errors), path)

    def test_closed_composition_baseline_has_documentation_only_scope(self):
        result = audit_baseline(proposed_fixture())
        self.assertEqual(result['errors'], [])
        self.assertEqual(result['operations'], 142)
        self.assertEqual(result['named_schemas'], 302)
        self.assertEqual(result['requirements'], 84)
        self.assertEqual(result['acceptance_cases'], 80)
        self.assertEqual(result['software_acceptance'], 'not_evaluated')

    def test_free_or_unnamed_json_is_detected_without_rejecting_closed_parent_refinements(self):
        for mutation in ('open_root', 'empty_property', 'annotated_placeholder', 'nested_open', 'unnamed_request'):
            value = proposed_fixture()
            schema = value['contract']['components']['schemas']['RetroCreate']
            if mutation == 'open_root': schema['additionalProperties'] = True
            if mutation == 'empty_property': schema['properties']['untyped'] = {}
            if mutation == 'annotated_placeholder': schema['properties']['untyped'] = {'description': 'Not a real shape'}
            if mutation == 'nested_open': schema['properties']['nested'] = {'type': 'object'}
            if mutation == 'unnamed_request': value['contract']['paths'][REPLY]['post']['requestBody']['content']['application/json']['schema'] = schema
            self.assertTrue(audit_baseline(value)['errors'], mutation)
        # DependencyCheck oneOf refines the same closed outer instance.
        self.assertEqual(audit_baseline(proposed_fixture())['errors'], [])

    def test_missing_code_responsibility_cannot_be_satisfied_by_documentation_tickets(self):
        for field, identifier in (('requirements', 'FR-070'), ('acceptance_tests', 'AT-036')):
            value = proposed_fixture()
            for ticket in value['tickets']['tickets']:
                if ticket.get('kind') != 'documentation':
                    ticket[field] = [item for item in ticket[field] if item != identifier]
            self.assertTrue(any(identifier in error['message'] for error in audit_baseline(value)['errors']))

    def test_retired_routes_wrong_reply_version_and_missing_idempotency_are_not_accepted(self):
        for mutation in ('route', 'reply_version', 'version_header', 'idempotency', 'summary'):
            value = proposed_fixture()
            if mutation == 'route': value['contract']['paths']['/auth/register'] = {'post': {}}
            if mutation == 'reply_version': value['contract']['paths'][REPLY]['post']['x-etag-resource'] = 'session'
            if mutation == 'version_header': value['contract']['paths']['/knowledge-candidates/{candidate_id}/review']['post']['parameters'] = []
            if mutation == 'idempotency': value['contract']['paths'][REPLY]['post']['parameters'] = []
            if mutation == 'summary': value['readme'] = re.sub(r'\d+项GET/POST/PATCH', '91项GET/POST/PATCH', value['readme'])
            self.assertTrue(audit_baseline(value)['errors'], mutation)

    def test_current_reception_gaps_are_reported_instead_of_silently_exempted(self):
        result = audit_baseline(load_baseline(ROOT))
        allowed = {'SUMMARY_OPERATIONS', 'PROVIDER_REPLY_ETAG_TARGET', 'PROVIDER_REPLY_ETAG_PROSE', 'MUTATION_IDEMPOTENCY', 'VERSION_HEADER'}
        self.assertTrue(all(error['code'] in allowed for error in result['errors']), result['errors'])

if __name__ == '__main__':
    unittest.main()
