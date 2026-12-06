import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkLocaleCoverage,auditApplicationLocales} from '../../../experiments/dev-28/locale-coverage.mjs';
const catalogs={'zh-CN':{'status.pending':'待确认','control.send':'发送','error.unknown':'未知结果','aria.saved':'原文 {name}'},en:{'status.pending':'Pending','control.send':'Send','error.unknown':'Unknown result','aria.saved':'Original {name}'}};
test('coverage catches missing dynamic/control/error/aria translations, including keys missing from both catalogs',()=>{
 const sources={'surface.js':"const labels={unknown:'error.unknown',pending:'status.pending'};const html=t('control.send')+t('aria.saved',{name:original});"};assert.deepEqual(checkLocaleCoverage({catalogs,sources}).errors,[]);
 for(const key of Object.keys(catalogs.en)){const changed=structuredClone(catalogs);delete changed.en[key];assert.ok(checkLocaleCoverage({catalogs:changed,sources}).errors.some(e=>e.includes(key)),key);}
 const changed=structuredClone(catalogs);delete changed.en['status.pending'];delete changed['zh-CN']['status.pending'];assert.ok(checkLocaleCoverage({catalogs:changed,sources}).errors.some(e=>e.includes('status.pending')));
});
test('all shipped web surfaces have bilingual keys and only explicitly classified source or static fallback literals',async()=>{const result=await auditApplicationLocales();assert.deepEqual(result.errors,[]);assert.ok(result.source_files>=30);assert.ok(result.catalog_keys>500);});
test('coverage rejects incompatible placeholders and newly hardcoded UI while preserving explicit source exclusions',()=>{
 const changed=structuredClone(catalogs);changed.en['aria.saved']='Original {other}';assert.ok(checkLocaleCoverage({catalogs:changed,sources:{}}).errors.some(e=>e.includes('placeholder')));
 assert.ok(checkLocaleCoverage({catalogs,sources:{'surface.js':"button.textContent='新的未翻译按钮';"}}).errors.some(e=>e.includes('hardcoded')));
 const sources={'source.js':"const source_label='粘贴文本';const html=esc(original.body);"},before=JSON.stringify(sources),exclusions=[{file:'source.js',literal:"'粘贴文本'",reason:'Canonical source provenance, not interface copy'}];assert.deepEqual(checkLocaleCoverage({catalogs,sources,exclusions}).errors,[]);assert.equal(JSON.stringify(sources),before);
});
