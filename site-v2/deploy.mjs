import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const file=fileURLToPath(new URL('launch.html',import.meta.url));
const digest=createHash('sha256').update(readFileSync(file)).digest('hex');
const sshOptions=['-o','ConnectTimeout=8','-o','ServerAliveInterval=3','-o','ServerAliveCountMax=2'];
function run(program,args){
  const result=spawnSync(program,args,{encoding:'utf8',timeout:45000});
  if(result.status!==0)throw new Error(`${program} failed: ${result.stderr||result.error||result.status}`);
  return result.stdout.trim();
}
for(const host of ['it-crew.online','tg.it-crew.online']){
  const directory=`/var/www/u3683324/data/www/${host}/papergram`;
  const candidate=`${directory}/.launch-${digest}.html`;
  // A failed upload must never truncate the page currently serving users.
  run('scp',[...sshOptions,file,`regru:${candidate}`]);
  const actual=run('ssh',[...sshOptions,'regru',`sha256sum '${candidate}'`]).split(/\s/)[0];
  if(actual!==digest)throw new Error(`Upload checksum mismatch for ${host}`);
  run('ssh',[...sshOptions,'regru',`cp '${directory}/index.html' '${directory}/.previous-index.html' && mv '${candidate}' '${directory}/index.html'`]);
  console.log(`${host}: published ${digest.slice(0,12)} atomically`);
}
