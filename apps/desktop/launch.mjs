import {startBackgroundSession} from './background.mjs';
import {readConfig} from '../api/dist/config.js';
import {startupGuidance} from './guidance.mjs';
try{const session=await startBackgroundSession({dataDirectory:readConfig(process.env).dataDirectory,initialOpen:!process.argv.includes('--autostart')&&!process.argv.includes('--background-only')});const app=session.runtime;for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>void app?.stop?.());}catch(error){process.stderr.write(startupGuidance(error)+'\n');process.exitCode=1;}
