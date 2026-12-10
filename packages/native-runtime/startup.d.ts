export type StartupStatus={id:string;available:boolean;enabled:boolean;managed:boolean;reason:string|null;etag:string};
export function createStartupNative(options?:{root?:string|undefined;env?:NodeJS.ProcessEnv}):{getStatus:()=>StartupStatus;setEnabled:(enabled:boolean,etag?:string)=>StartupStatus};
