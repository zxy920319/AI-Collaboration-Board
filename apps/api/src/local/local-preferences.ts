import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {command,match,CommandError,digest} from './commands.ts';
import {agentActor} from './agents.ts';
import {localPreferenceSchemas} from './local-preferences-schema.ts';
export type LocalRuntimeInfo={installation?:'development'|'installer';native?:boolean;nativeDirectoryPicker?:boolean};
/** Same authoritative projection for conditional reads and preference writes. */
export function localAppInfo(store:Store,nativeBackup=false,runtime:LocalRuntimeInfo={}){
 const locale=String(store.db.prepare('SELECT locale FROM local_identity WHERE singleton=1').get()!.locale) as 'en'|'zh-CN',data={contract_version:'0.14',lifecycle:'ready',storage:'sqlite',installation:runtime.installation??'development',update_state:'unsupported',capabilities:{embedded_chat:runtime.native===true,start_turn:runtime.native===true,steer_turn:runtime.native===true,provider_approval:runtime.native===true,desktop_thread_link:false,native_directory_picker:runtime.nativeDirectoryPicker===true,backup:nativeBackup},platform:process.platform==='win32'?'windows':process.platform==='darwin'?'macos':'linux',locale,data_directory_label:'Application data'};return {...data,etag:'"local-'+digest(JSON.stringify(data))+'"'};
}
export function registerLocalPreferences(app:FastifyInstance,store:Store,nativeBackup=false,runtime:LocalRuntimeInfo={}){
 for(const [name,schema]of Object.entries(localPreferenceSchemas))if(!app.getSchema(name))app.addSchema({...schema,$id:name});
 app.patch<{Body:{locale:'en'|'zh-CN'}}>('/local/preferences',{schema:{body:{$ref:'LocalPreferencesRequest#'},response:{200:{$ref:'LocalAppResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{if(agentActor(request))throw new CommandError(403,'FORBIDDEN');match(request,localAppInfo(store,nativeBackup,runtime).etag);store.db.prepare('UPDATE local_identity SET locale=? WHERE singleton=1').run(request.body.locale);return localAppInfo(store,nativeBackup,runtime);}));
}
