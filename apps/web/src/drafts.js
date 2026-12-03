/** Page-memory cache; native storage owns persistence across random-port origins. */
export function createDrafts(persist,onError=()=>{}) {
  const values=new Map();const jobs=new Map();let queue=Promise.resolve();
  return {
    hydrate(records){values.clear();for(const [key,value]of Object.entries(records))values.set(key,value);},
    get:key=>values.get(key)??null,
    keys:()=>[...values.keys()],
    set(key,value){
      if(value===null)values.delete(key);else values.set(key,value);
      const job=queue.catch(()=>{}).then(()=>persist(key,value));queue=job;jobs.set(key,job);
      void job.catch(onError);return job;
    },
    flush(key){return key?jobs.get(key)??Promise.resolve():Promise.all([...jobs.values()]);},
    clearMemory(){values.clear();jobs.clear();},
  };
}
