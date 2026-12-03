/** Ordinary local HTTP polling; it never invokes a provider. */
export function startPolling({enabled,refresh,onError=()=>{},schedule=setInterval,cancel=clearInterval,visibilityTarget=globalThis.document,onlineTarget=globalThis.window}){
 let busy=false,pending=false,stopped=false,fast=false;
 async function tick(force=false){if(stopped)return;if(busy){if(force)pending=true;return;}if(!enabled())return;busy=true;try{await refresh();}catch(error){onError(error);}finally{busy=false;if(pending&&!stopped){pending=false;void tick(true);}}}
 let timer=schedule(()=>tick(),10000);
 const immediate=()=>void tick(true);visibilityTarget?.addEventListener('visibilitychange',immediate);onlineTarget?.addEventListener('online',immediate);
 function stop(){stopped=true;cancel(timer);visibilityTarget?.removeEventListener('visibilitychange',immediate);onlineTarget?.removeEventListener('online',immediate);}
 stop.refresh=()=>tick(true);stop.setFast=value=>{const next=!!value;if(stopped||next===fast)return;fast=next;cancel(timer);timer=schedule(()=>tick(),fast?5000:10000);};return stop;
}
