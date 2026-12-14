// Publish the self-contained launch page to GitHub Pages and point the bot
// at it. Reg.ru stays available for the domain build; it is just too slow and
// unreliable to be the URL Telegram opens.
//
//   node deploy-pages.mjs            # build check, publish, set menu button
//   node deploy-pages.mjs --no-menu  # publish only
import {spawnSync} from 'node:child_process';
import {cpSync, existsSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setDefaultResultOrder} from 'node:dns';
import {fileURLToPath} from 'node:url';

setDefaultResultOrder('ipv4first');

const site = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('..', import.meta.url));
const work = '/tmp/papergram-pages';
const launch = `${site}launch.html`;
const branch = 'gh-pages';
const publishUrl = 'https://iskandario.github.io/lab-mono-templating-render-lab/';
const args = new Set(process.argv.slice(2));

function run(program, argv, cwd = repo) {
  const result = spawnSync(program, argv, {cwd, encoding: 'utf8'});
  if (result.status !== 0) throw new Error(`${program} ${argv.join(' ')} failed: ${result.stderr || result.error}`);
  return result.stdout.trim();
}
function git(argv, cwd = repo) {
  return run('git', argv, cwd);
}

if (!existsSync(launch)) throw new Error('launch.html is missing — run build.mjs first');
const digest = createHash('sha256').update(readFileSync(launch)).digest('hex');

// The worktree is disposable: rebuild it if it does not hold our branch.
if (existsSync(work)) git(['worktree', 'remove', '--force', work]);
if (existsSync(work)) rmSync(work, {recursive: true, force: true});
git(['worktree', 'prune']);
git(['worktree', 'add', work, branch]);

try {
  cpSync(launch, `${work}/index.html`);
  rmSync(`${work}/assets`, {recursive: true, force: true});
  cpSync(`${site}assets`, `${work}/assets`, {recursive: true});
  writeFileSync(`${work}/.nojekyll`, '');
  const dirty = git(['status', '--porcelain'], work);
  if (dirty) {
    git(['add', '-A'], work);
    git(['commit', '-q', '-m', `deploy(papergram): launch ${digest.slice(0, 12)} to Pages`], work);
    git(['push', 'origin', branch], work);
    console.log(`pages: published ${digest.slice(0, 12)}`);
  } else {
    console.log(`pages: already current (${digest.slice(0, 12)})`);
  }
} finally {
  git(['worktree', 'remove', '--force', work]);
}

if (!args.has('--no-menu')) {
  const envFile = `${repo}/.env`;
  const env = Object.fromEntries(
    readFileSync(envFile, 'utf8')
      .split('\n')
      .filter((line) => line.includes('=') && !line.trim().startsWith('#'))
      .map((line) => {
        const cut = line.indexOf('=');
        return [line.slice(0, cut).trim(), line.slice(cut + 1).trim()];
      }),
  );
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error('TELEGRAM_BOT_TOKEN is missing from .env');
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setChatMenuButton`, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({menu_button: {type: 'web_app', text: 'papergram', web_app: {url: publishUrl}}}),
  });
  const result = await response.json();
  if (!result.ok) throw new Error(`setChatMenuButton failed: ${result.description}`);
  console.log(`telegram: menu button → ${publishUrl}`);
}

const check = await fetch(publishUrl, {redirect: 'follow'});
console.log(`pages: ${check.status} ${publishUrl}`);
