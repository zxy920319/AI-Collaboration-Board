import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as backgrounds from '../src/backgrounds.js';
import {setLocale} from '../src/locale.js';

const state={id:'owned-project',choice:{kind:'bundled_photo',asset_id:'tekapo',shade_percent:22},options:{photos:[{id:'tekapo',name:'特卡波湖',thumbnail_url:'/api/v1/backgrounds/tekapo',photographer:'原始摄影师 / Original',source_url:'https://example.invalid/original'}],colors:[{id:'blue',name:'海蓝',color:'#17658b'}]},pending:{key:'original-key',body:'{"background":{"asset_id":"tekapo"}}'},conflict:{name:'项目已更新 / Original project',background:{kind:'solid',color:'#17658b',shade_percent:0}},alternatives:[{available:true,key:'original-draft-12345678'}]};
test('background form localizes built-in choices and controls without changing source credit or pending command',()=>{
 assert.equal(typeof backgrounds.backgroundForm,'function');const before=JSON.stringify(state);setLocale('en');const en=backgrounds.backgroundForm(state);for(const label of ['Project background','Lake Tekapo','Ocean blue','Choose a local image','Shade depth','Retry original request','Latest project: 项目已更新 / Original project','Restore another local background draft'])assert.ok(en.includes(label),label);for(const value of ['photo:tekapo','color:blue','/api/v1/backgrounds/tekapo','original-draft-12345678'])assert.ok(en.includes(value),value);setLocale('zh-CN');assert.ok(backgrounds.backgroundForm(state).includes('特卡波湖'));assert.equal(JSON.stringify(state),before);
});
test('background credit translates only its prefix and preserves photographer spelling and URL',()=>{assert.equal(typeof backgrounds.backgroundCredit,'function');const photo=state.options.photos[0],before=JSON.stringify(photo);setLocale('en');assert.equal(backgrounds.backgroundCredit(photo),'Photo: 原始摄影师 / Original · Unsplash');setLocale('zh-CN');assert.equal(backgrounds.backgroundCredit(photo),'摄影：原始摄影师 / Original · Unsplash');assert.equal(JSON.stringify(photo),before);});
