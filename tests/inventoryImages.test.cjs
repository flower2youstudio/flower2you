const {test} = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const {createCompactFixture, assembleCompact, setAuthUser, TECH_AUTH_ID, itemId} = require('./helpers/compactRuntimeHarness.cjs');

function service() {
  const code = esbuild.buildSync({entryPoints:['src/services/inventoryImageService.js'],bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
  const mod = {exports:{}};
  new Function('module','exports',code)(mod,mod.exports);
  return mod.exports;
}

test('inventory image upload uses configured Drive folder and stores a validated URL only', async () => {
  const api = service();
  assert.equal(api.resolveInventoryImageFolder([{type:'inventory',folderId:' stock '},{type:'assets',folderId:'assets'}]),'stock');
  assert.equal(api.resolveInventoryImageFolder([{type:'assets',folderId:' assets '}]),'assets');
  assert.equal(api.resolveInventoryImageFolder([], 'fallback'),'fallback');
  for(const value of ['javascript:alert(1)','data:image/png;base64,xxx','https://drive.google.com.evil.com/d/id','https://user:pass@drive.google.com/d/id']) assert.equal(api.inventoryImageUrl(value),null);
  assert.equal(api.inventoryImageUrl('https://drive.google.com/uc?export=view&id=photo_123'),'https://lh3.googleusercontent.com/d/photo_123');
  let request;
  const options={folderId:'folder_123',scriptUrl:'https://script.google.com/macros/s/test/exec'};
  const injected={prepare:async()=>'data:image/jpeg;base64,AA==',fetchImpl:async(url,init)=>{
    request={url,...init};return {ok:true,json:async()=>({status:'success',fileId:'photo_123'})};
  }};
  const result=await api.uploadInventoryImage({},options,injected);
  assert.equal(result,'https://drive.google.com/uc?export=view&id=photo_123');
  assert.equal(request.headers['Content-Type'],'text/plain;charset=utf-8');
  const payload=JSON.parse(request.body);
  assert.equal(payload.action,'uploadAsset');assert.equal(payload.data.folderId,'folder_123');
  assert.equal(payload.data.mimeType,'image/jpeg');assert.equal(payload.data.fileData,'data:image/jpeg;base64,AA==');
  await assert.rejects(api.uploadInventoryImage({}, {...options,folderId:''},injected),/Folder ID/);
  await assert.rejects(api.uploadInventoryImage({},options,{...injected,fetchImpl:async()=>({ok:true,json:async()=>({status:'success',url:'data:image/png;base64,AA=='})})}),/URL/);
  await assert.rejects(api.prepareInventoryImage({type:'image/svg+xml',size:20}),/JPG/);
  await assert.rejects(api.prepareInventoryImage({type:'image/png',size:9*1024*1024}),/8 MB/);
});

test('product images are resized before upload and temporary object URLs are released', async () => {
  const api=service();
  const oldImage=global.Image, oldDocument=global.document;
  const oldCreate=URL.createObjectURL, oldRevoke=URL.revokeObjectURL;
  let revoked=false,drawn=false;
  const canvas={width:0,height:0,getContext:()=>({fillRect(){},drawImage(){drawn=true;}}),toDataURL:(type,quality)=>{
    assert.equal(type,'image/jpeg');assert.equal(quality,0.78);return 'data:image/jpeg;base64,AA==';
  }};
  global.Image=class{naturalWidth=4000;naturalHeight=2000;async decode(){}};
  global.document={createElement:()=>canvas};
  URL.createObjectURL=()=> 'blob:test';URL.revokeObjectURL=value=>{assert.equal(value,'blob:test');revoked=true;};
  try {
    assert.equal(await api.prepareInventoryImage({type:'image/png',size:100}),'data:image/jpeg;base64,AA==');
    assert.equal(canvas.width,1024);assert.equal(canvas.height,512);assert.ok(drawn);assert.ok(revoked);
    revoked=false;
    global.Image=class{async decode(){throw new Error('Invalid file');}};
    await assert.rejects(api.prepareInventoryImage({type:'image/jpeg',size:100}),/Invalid file/);
    assert.ok(revoked,'decode failures also release temporary file URLs');
  } finally {global.Image=oldImage;global.document=oldDocument;URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke;}
});

test('compact inventory persists Drive image metadata, preserves omissions and validates URLs', async t => {
  const {pg,cmd}=await createCompactFixture(t);
  await setAuthUser(pg,TECH_AUTH_ID,'authenticated');
  const url='https://drive.google.com/uc?export=view&id=photo_123';
  const created=await cmd('item_create',{name:'Image item',item_type:'consumable',image_url:url});
  const id=created.data.id;
  const read=async()=> (await pg.query('SELECT image_url,current_stock FROM inventory_items WHERE id=$1',[id])).rows[0];
  assert.equal((await read()).image_url,url);
  await cmd('item_save_metadata',{id,name:'Renamed'});
  assert.equal((await read()).image_url,url,'metadata edits without photo field preserve the photo');
  const summary=(await pg.query('SELECT warehouse_get_summary() AS result')).rows[0].result;
  assert.equal(summary.capabilities.item_images,true);
  assert.equal(summary.items.find(i=>i.id===id).image_url,url);
  const page=(await pg.query('SELECT warehouse_list_stock($1::jsonb) AS result',[JSON.stringify({item_ids:[id]})])).rows[0].result;
  assert.equal(page.items[0].image_url,url);
  await setAuthUser(pg,null,null);
  await assembleCompact(pg);
  await setAuthUser(pg,TECH_AUTH_ID,'authenticated');
  assert.equal((await read()).image_url,url,'rerunning the installer preserves item photos');
  await assert.rejects(cmd('item_save_metadata',{id,image_url:'data:image/png;base64,AA=='}),/Invalid Google Drive/);
  await assert.rejects(cmd('item_create',{name:'Bad image',image_url:'https://evil.test/image.jpg'}),/Invalid Google Drive/);
  await cmd('item_save_metadata',{id,image_url:null});
  assert.equal((await read()).image_url,null);
  assert.equal(Number((await read()).current_stock),0);
  assert.equal(Number((await pg.query('SELECT current_stock FROM inventory_items WHERE id=$1',[itemId(1)])).rows[0].current_stock),100);
});

test('uploadInventoryImage defaults to direct binary resumable upload with ID-based filename', async () => {
  const api = service();
  const oldFetch = global.fetch;
  const oldXhr = global.XMLHttpRequest;
  const fetchCalls = [];
  const xhrCalls = [];

  const sessionUri = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=inv_sess_1';
  const uploadedFileId = 'direct_inv_file_42';

  global.fetch = async (url, init) => {
    const payload = JSON.parse(init.body);
    fetchCalls.push({ url, payload });
    if (payload.action === 'createUploadSessions') {
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          sessions: [{ clientId: payload.files[0].clientId, success: true, sessionUri }]
        })
      };
    }
    if (payload.action === 'finalizeUploads') {
      return { ok: true, json: async () => ({ status: 'success' }) };
    }
    throw new Error(`Unexpected action: ${payload.action}`);
  };

  global.XMLHttpRequest = class MockXHR {
    constructor() {
      this.headers = {};
      this.upload = {};
      this.status = 0;
      this.responseText = '';
    }
    open(method, url) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader(key, value) {
      this.headers[key] = value;
    }
    getResponseHeader() {
      return '';
    }
    send(body) {
      xhrCalls.push({ method: this.method, url: this.url, headers: { ...this.headers }, body });
      this.status = 200;
      this.responseText = JSON.stringify({ id: uploadedFileId });
      if (typeof this.onload === 'function') this.onload();
    }
  };

  try {
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const realBlob = new Blob([pngBytes], { type: 'image/png' });
    const resultUrl = await api.uploadInventoryImage(realBlob, {
      folderId: 'folder_inv_99',
      scriptUrl: 'https://script.google.com/macros/s/test/exec',
      itemId: 'item_42'
    });

    assert.equal(resultUrl, `https://lh3.googleusercontent.com/d/${uploadedFileId}`);
    assert.equal(fetchCalls.length, 2);
    assert.equal(fetchCalls[0].payload.action, 'createUploadSessions');
    assert.equal(fetchCalls[0].payload.files.length, 1);
    assert.equal(fetchCalls[0].payload.files[0].folderId, 'folder_inv_99');
    assert.equal(fetchCalls[0].payload.files[0].mimeType, 'image/png');
    assert.equal(fetchCalls[0].payload.files[0].fileSize, pngBytes.length);
    assert.match(fetchCalls[0].payload.files[0].fileName, /^item_42_[\w-]+\.png$/);

    assert.equal(xhrCalls.length, 1);
    assert.equal(xhrCalls[0].method, 'PUT');
    assert.equal(xhrCalls[0].url, sessionUri);
    assert.equal(xhrCalls[0].headers['Content-Type'], 'image/png');
    assert.strictEqual(xhrCalls[0].body, realBlob);
    assert.equal(typeof xhrCalls[0].body, 'object');

    assert.equal(fetchCalls[1].payload.action, 'finalizeUploads');
    assert.deepEqual(fetchCalls[1].payload.fileIds, [uploadedFileId]);
  } finally {
    global.fetch = oldFetch;
    global.XMLHttpRequest = oldXhr;
  }
});
