// Local measurements only. No initData, user identifiers or network telemetry.
window.papergramDiagnostics={version:'2026-12-14',marks:{},errors:[]};
window.papergramMark=name=>{
  window.papergramDiagnostics.marks[name]=Math.round(performance.now());
  performance.mark(`papergram:${name}`);
};
window.addEventListener('error',event=>{
  window.papergramDiagnostics.errors.push({type:event.error?.name||'ResourceError',at:Math.round(performance.now())});
});
window.addEventListener('unhandledrejection',()=>{
  window.papergramDiagnostics.errors.push({type:'UnhandledRejection',at:Math.round(performance.now())});
});
window.papergramMark('document');
