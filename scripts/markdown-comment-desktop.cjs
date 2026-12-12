const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
 const browser = await chromium.connectOverCDP('http://127.0.0.1:9321');
 let page;
 try {
  page = browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('workbench'));
  assert.ok(page, browser.contexts().flatMap(c=>c.pages()).map(p=>p.url()).join(','));
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  await page.bringToFront();
  const ready=page.locator('.monaco-editor .view-line').filter({hasText:'Esc verification fixture'}).first();
  await ready.waitFor({state:'visible',timeout:25000});
  await ready.click();
  console.log('Fixture open in native VS Code editor');
  await page.keyboard.press('F8'); // Dedicated user keybinding in the disposable profile.
  let preview;
  for (let i=0;i<45;i++) {
    for (const frame of page.frames()) {
      if (await frame.locator('#content h1').filter({hasText:'Esc verification fixture'}).count().catch(()=>0)) {preview=frame;break;}
    }
    if(preview) break;
    await sleep(500);
  }
  assert.ok(preview, 'installed extension webview did not render fixture: '+page.frames().map(f=>f.url()).join(',')+'; '+errors.join('; '));
  console.log('PASS: VS Code desktop opened the installed extension and rendered fixture');
  const keep = async (input,value) => {
    await input.fill(value);
    await input.press('Escape');
    assert.equal(await input.inputValue(),value);
    assert.equal(await input.evaluate(e=>document.activeElement===e),true);
  };
  await preview.locator('#mdc-add-doc').click();
  const draft=preview.locator('.mdc-draft-input');
  await keep(draft,'Native cancel fixture');
  await preview.locator('#sidebar-draft [data-act=cancel]').click();
  await draft.waitFor({state:'detached'});
  assert.equal(await preview.locator('.mdc-card').count(),0);
  await preview.locator('#mdc-add-doc').click();
  await keep(draft,'Native saved fixture');
  await draft.press('Control+Enter');
  await preview.getByText('Native saved fixture',{exact:true}).waitFor();
  const card=preview.locator('.mdc-card');
  const edit=card.locator('.mdc-edit-input');
  await card.locator('[data-act=editComment]').click();
  await keep(edit,'Native unsaved edit');
  await card.locator('[data-act=editCancel]').click();
  await edit.waitFor({state:'detached'});
  assert.equal(await card.locator('.mdc-body').innerText(),'Native saved fixture');
  const reply=card.locator('.mdc-reply');
  await keep(reply,'Native reply fixture');
  await reply.press('Control+Enter');
  await card.getByText('Native reply fixture',{exact:true}).waitFor();
  console.log('PASS: native create, explicit cancel, submit, edit cancel, reply, retained text and focus');
  const table=preview.locator('#content .mdc-table-view');
  const open=table.getByRole('button',{name:'全屏查看表格'});
  await table.locator('table').hover();
  await open.click();
  const dialog=preview.getByRole('dialog',{name:'表格'});
  const cell=dialog.locator('tbody td').first();
  await cell.evaluate(el=>{
    const range=document.createRange();range.setStart(el.firstChild,0);range.setEnd(el.firstChild,5);
    const selected=window.getSelection();selected.removeAllRanges();selected.addRange(range);
    document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
  });
  await dialog.getByRole('button',{name:'💬 评论',exact:true}).click();
  await keep(dialog.locator('.mdc-draft-input'),'Native fullscreen draft');
  assert.equal(await dialog.count(),1);
  await dialog.getByRole('button',{name:'关闭全屏表格'}).press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.equal(await preview.locator('#sidebar .mdc-draft-input').inputValue(),'Native fullscreen draft');
  await preview.locator('#sidebar-draft [data-act=cancel]').click();
  await draft.waitFor({state:'detached'});
  await page.screenshot({path: 'desktop-test.png'});
  console.log('PASS: fullscreen Esc preserves draft in place; outside input still closes fullscreen and returns draft');
 } catch(e) {
  if(page) {
    console.error('Workbench title:',await page.title().catch(()=>'(unavailable)'));
    console.error('Visible workbench text:',(await page.locator('body').innerText({timeout:2500}).catch(()=>'' )).slice(0,1600));
    await page.screenshot({path:'desktop-test.png',timeout:3000}).catch(()=>{});
  }
  throw e;
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
