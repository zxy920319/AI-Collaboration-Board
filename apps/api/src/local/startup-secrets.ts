import {randomBytes} from 'node:crypto';
type Vault={get:(key:string)=>string;getOrCreate:(key:string,create:()=>string)=>string};
/** Resolve and validate startup material while the original migration transaction can still roll back. */
export function loadStartupTokenPepper(vault:Vault,exists:boolean,required:boolean){
 if(required&&!exists)throw Error('TOKEN_PEPPER_MISSING');const pepper=exists?vault.get('token-pepper'):vault.getOrCreate('token-pepper',()=>randomBytes(32).toString('hex'));if(!/^[a-f0-9]{64}$/.test(pepper))throw Error('INVALID_TOKEN_PEPPER');return pepper;
}
