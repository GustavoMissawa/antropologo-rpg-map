import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPlatform,clickButton,act,waitFor} from './helpers/platform-dom.mjs';

async function pendingUpload(){
  sessionStorage.clear();window.history.replaceState({},'', '#pdfs');
  const ui=await mountPlatform();
  await clickButton(ui.host,'Adicionar PDF');
  const dialog=ui.host.querySelector('dialog'),input=dialog.querySelector('input[type=file]');
  let complete,reads=0;
  const file={name:'Mesa.pdf',size:100,slice(){reads++;return {text:()=>new Promise(resolve=>{complete=resolve;})};}};
  Object.defineProperty(input,'files',{value:[file]});
  await act(async()=>input.dispatchEvent(new Event('change',{bubbles:true})));
  const form=dialog.querySelector('form');
  await act(async()=>{for(let i=0;i<2;i++)form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));});
  return {ui,dialog,reads,finish:()=>act(async()=>complete('%PDF-'))};
}

test('PDF pendente mantém o diálogo, aceita um envio e libera a URL ao desmontar',async t=>{
  const create=t.mock.method(URL,'createObjectURL',()=>'blob:teste-mesa');
  const revoke=t.mock.method(URL,'revokeObjectURL',()=>{});
  const {ui,dialog,reads,finish}=await pendingUpload();
  try{
    assert.equal(reads,1);
    const cancel=new Event('cancel',{cancelable:true});
    await act(async()=>dialog.dispatchEvent(cancel));
    assert.equal(cancel.defaultPrevented,true);
    assert.equal(dialog.open,true);
    await finish();
    await waitFor(()=>ui.host.textContent.includes('Mesa.pdf'));
    assert.equal(create.mock.callCount(),1);
    assert.equal(revoke.mock.callCount(),0);
  }finally{await ui.close();}
  assert.deepEqual(revoke.mock.calls.map(call=>call.arguments),[['blob:teste-mesa']]);
});

test('Desmontar durante a leitura do PDF impede a criação tardia de uma URL',async t=>{
  const create=t.mock.method(URL,'createObjectURL',()=>'blob:tarde');
  const {ui,finish}=await pendingUpload();
  await ui.close();await finish();
  assert.equal(create.mock.callCount(),0);
});
