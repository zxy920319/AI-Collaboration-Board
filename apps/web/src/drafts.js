/** Page-memory cache; native storage owns persistence across random-port origins. */
export function createDrafts(persist,onError=()=>{}) {
  const values=new Map();const jobs=new Map();let queue=Promise.resolve();
  function enqueue(key,value){
    const job=queue.catch(()=>{}).then(()=>persist(key,value)),entry={value,job,failed:false};
    queue=job;jobs.set(key,entry);
    void job.then(()=>{if(jobs.get(key)===entry)jobs.delete(key);},error=>{entry.failed=true;onError(error);});
    return job;
  }
  function flushOne(key,entry=jobs.get(key)){
    if(!entry)return Promise.resolve();
    return entry.failed&&jobs.get(key)===entry?enqueue(key,entry.value):entry.job;
  }
  return {
    hydrate(records){values.clear();for(const [key,value]of Object.entries(records))values.set(key,value);},
    get:key=>values.get(key)??null,
    keys:()=>[...values.keys()],
    set(key,value){
      if(value===null)values.delete(key);else values.set(key,value);
      return enqueue(key,value);
    },
    flush(key){return key?flushOne(key):Promise.all([...jobs].map(([key,entry])=>flushOne(key,entry)));},
    clearMemory(){values.clear();jobs.clear();},
  };
}
