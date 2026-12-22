// Prints a new ES256 key pair for license tokens. Nothing is written to disk.
import { generateKeyPairSync } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pub = publicKey.export({ format: 'jwk' });

console.log('\n1) PRIVATE key - Vercel env var LICENSE_SIGNING_PRIVATE_KEY. Never commit or share it:\n');
console.log(JSON.stringify(privateKey.export({ format: 'jwk' })));
console.log('\n2) PUBLIC key - paste into src/license/publicKey.ts as COMMITTED_KEY:\n');
console.log(JSON.stringify(pub));
console.log('');
