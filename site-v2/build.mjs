import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('./',import.meta.url);
const modules=['material-engine','motion-engine','gesture-engine','social-architecture','telegram-compat','camera-geometry','app'];
const code='(()=>{\n'+modules.map(name=>readFileSync(new URL(`js/${name}.js`,root),'utf8').replace(/^import .*;\n/gm,'').replace(/\bexport /g,'')).join('\n')+'\n})();';
const hash=createHash('sha256').update(code).digest('hex').slice(0,12);
writeFileSync(new URL('js/runtime.js',root),code);
const file=new URL('index.html',root);
const html=readFileSync(file,'utf8').replace(/<script (?:type="module" )?src="\.\/js\/(?:app|runtime)\.js[^" ]*"[^>]*><\/script>/,`<script src="./js/runtime.js?v=${hash}" defer></script>`);
writeFileSync(file,html);
const inlineScript=text=>text.replace(/<\/script/gi,'<\\/script');
const launch=html
  .replace('<head>','<head><script>'+inlineScript(readFileSync(new URL('js/boot-metrics.js',root),'utf8'))+'</script>')
  .replace(/<script src="\.\/js\/vendor\/telegram-web-app\.js[^>]*><\/script>/,'')
  .replace(/<link rel="stylesheet" href="\.\/(styles|v2-fixes)\.css[^\"]*">/g,(_,name)=>'<style>'+readFileSync(new URL(`${name}.css`,root),'utf8')+'</style>')
  .replace(/<script src="\.\/js\/runtime\.js[^>]*><\/script>/,()=>'<script>'+inlineScript(readFileSync(new URL('js/vendor/telegram-web-app.js',root),'utf8'))+'</script><script>'+inlineScript(code)+'</script>');
writeFileSync(new URL('launch.html',root),launch);
console.log(`runtime ${hash}, ${Buffer.byteLength(code)} bytes; single script, no module waterfall`);
