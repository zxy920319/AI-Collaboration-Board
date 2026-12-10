import assert from 'node:assert/strict';
import {test} from 'node:test';
import {codexSessionContext} from '../src/bridge.ts';
test('Codex identity is stable per native session and never falls back to one shared default',()=>{
 const a=codexSessionContext({CODEX_THREAD_ID:'01900000-0000-7000-8000-000000000001'},'C:/work/a');
 assert.equal(a.sessionKey,'CODEX_THREAD_ID:01900000-0000-7000-8000-000000000001');assert.equal(a.nativeSessionId,'01900000-0000-7000-8000-000000000001');
 const b=codexSessionContext({CODEX_THREAD_ID:'01900000-0000-7000-8000-000000000002'},'C:/work/b');assert.notEqual(a.sessionKey,b.sessionKey);
 assert.throws(()=>codexSessionContext({},'C:/work/a'),/CODEX_SESSION_REQUIRED/);
});
