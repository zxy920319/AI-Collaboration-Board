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
    async flush(key){
      for(;;){
        const entries=key?(jobs.has(key)?[[key,jobs.get(key)]]:[]):[...jobs];
        if(!entries.length)return;
        await Promise.all(entries.map(async([name,entry])=>{
          const job=flushOne(name,entry),current=jobs.get(name);
          try{await job;}catch(error){if(jobs.get(name)===current)throw error;}
        }));
      }
    },
    clearMemory(){values.clear();jobs.clear();},
  };
}
