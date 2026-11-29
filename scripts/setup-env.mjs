import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
if(existsSync('.env')){console.log('Existing .env preserved.');process.exit(0);}
let env=readFileSync('.env.example','utf8');
for(const key of ['JWT_ACCESS_SECRET','REFRESH_TOKEN_SECRET','CSRF_SECRET'])env=env.replace(`${key}=\n`,`${key}=${randomBytes(32).toString('hex')}\n`);
writeFileSync('.env',env,{mode:0o600});console.log('Local .env created with independent random secrets. Never commit this file.');
