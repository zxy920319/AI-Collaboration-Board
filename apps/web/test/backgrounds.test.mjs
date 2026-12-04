import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backgroundImage,backgroundMatches} from '../src/background-model.js';
const id='338e78c6-40ea-4fc6-9d0d-b867850cd074';
test('background image resolution accepts only fixed bundle IDs or scoped attachment UUIDs',()=>{
 assert.equal(backgroundImage({kind:'bundled_photo',asset_id:'tekapo'},id),'/assets/backgrounds/tekapo-1600.webp');
 assert.equal(backgroundImage({kind:'local_photo',asset_id:id},id),'/api/v1/projects/'+id+'/attachments/'+id);
 for(const asset_id of ['../outside','https://outside.invalid/x','tekapo\";url(x)'])assert.equal(backgroundImage({kind:'bundled_photo',asset_id},id),null);
 assert.equal(backgroundImage({kind:'local_photo',asset_id:id},'../other'),null);
});
test('background receipt compares every requested field and rejects silent substitution',()=>{
 const wanted={kind:'bundled_photo',asset_id:'tekapo',color:null,shade_percent:22,photographer:'Tobias Keller',source_url:'https://unsplash.com/photos/73F4pKoUkM0'};
 assert.equal(backgroundMatches({...wanted},wanted),true);
 for(const k of Object.keys(wanted))assert.equal(backgroundMatches({...wanted,[k]:'changed'},wanted),false,k);
 assert.equal(backgroundMatches(null,wanted),false);
});
