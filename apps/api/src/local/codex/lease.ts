import {acquireNativeFileLease} from '@collaboration/native-runtime/lease';
export {acquireNativeFileLease};
export type CodexLease=Awaited<ReturnType<typeof acquireNativeFileLease>>;
export const acquireCodexLease=(directory:string)=>acquireNativeFileLease(directory,'app-server.writer.lock','THREAD_WRITER_CONFLICT');
