export type CodexDetection={binary:string|null;version:string|null;auth:'authenticated'|'auth_required'|'unknown'};
export function protectUserData(input:Buffer,decode?:boolean):Buffer;
export function detectCodex(env?:NodeJS.ProcessEnv):CodexDetection;
export function createCodexConnectionNative(options:{profileDirectory:string;skillDirectory:string;sourcePath:string;nodeBinary:string;cliEntry:string;protect?:(input:Buffer,decode?:boolean)=>Buffer;env?:NodeJS.ProcessEnv}):{detect:()=>CodexDetection;profileReady:(agentId:string)=>boolean;saveAuthorization:(value:{agentId:string;credential:string})=>(()=>void);installSkill:()=>void};
