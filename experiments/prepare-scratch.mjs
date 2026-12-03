import {mkdirSync} from 'node:fs';
// Application data and credentials remain outside version control; only create the scratch parent.
mkdirSync(new URL('../tmp/',import.meta.url),{recursive:true});
