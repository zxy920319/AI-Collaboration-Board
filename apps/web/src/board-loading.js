import {ApiError} from './api.js';

/** Load complete visible summaries before publishing a new board window. */
export async function loadBoardSummaries(cards,visible,read){
 const missing=visible.filter(card=>!Object.hasOwn(card,'description_excerpt'));
 const summaries=new Map();
 for(let offset=0;offset<missing.length;offset+=100){
  const expected=new Map(missing.slice(offset,offset+100).map(card=>[card.id,card.ticket_etag]));
  const rows=await read([...expected.keys()]);
  for(const row of rows){
   if(!expected.has(row.id)||expected.get(row.id)!==row.ticket_etag||summaries.has(row.id)||!Object.hasOwn(row,'description_excerpt'))throw new ApiError(409,'CONTEXT_STALE');
   summaries.set(row.id,row);
  }
  if(rows.length!==expected.size)throw new ApiError(409,'CONTEXT_STALE');
 }
 return summaries.size?cards.map(card=>summaries.get(card.id)??card):cards;
}
