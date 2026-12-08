import type {ChildProcessWithoutNullStreams} from 'node:child_process';
export function acquireNativeFileLease(directory:string,name:string,conflictCode:string):Promise<{process:ChildProcessWithoutNullStreams;closed:Promise<void>;close():Promise<void>}>;
