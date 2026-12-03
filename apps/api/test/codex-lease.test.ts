import '../../../experiments/prepare-scratch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {acquireCodexLease} from '../src/local/codex/lease.ts';
test('native OS home lease rejects second writer and releases on process exit',async()=>{const prefix=resolve(import.meta.dirname,'../../../tmp/codex-lease-'),directory=await mkdtemp(prefix);try{const first=await acquireCodexLease(directory);await assert.rejects(acquireCodexLease(directory),/THREAD_WRITER_CONFLICT/);first.process.kill();await first.closed;const recovered=await acquireCodexLease(directory);await recovered.close();const next=await acquireCodexLease(directory);await next.close();}finally{assert.ok(directory.startsWith(prefix));await rm(directory,{recursive:true,force:true,maxRetries:10,retryDelay:100});}});
