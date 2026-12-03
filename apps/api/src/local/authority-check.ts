import type {FastifyRequest} from 'fastify';

const checks=new WeakMap<FastifyRequest,()=>void>();
export const registerAuthorityCheck=(request:FastifyRequest,check:()=>void)=>checks.set(request,check);
export const checkAuthority=(request:FastifyRequest)=>checks.get(request)?.();
