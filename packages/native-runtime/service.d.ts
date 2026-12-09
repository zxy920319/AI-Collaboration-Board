export function ensureService(options:{dataDirectory:string;resolveBridge:(directory:string)=>URL;launch?:()=>void;force?:boolean}):Promise<URL>;
