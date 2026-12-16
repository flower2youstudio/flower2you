const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appPath = path.join(__dirname, '..', 'src', 'App.jsx');
const appSrc = fs.readFileSync(appPath, 'utf8');

function extractFunctionSource(source, fnName) {
  const start = source.indexOf(`const ${fnName} =`);
  assert.ok(start !== -1, `Expected ${fnName} in src/App.jsx`);
  const end = source.indexOf('\n  };', start);
  assert.ok(end !== -1, `Expected closing brace for ${fnName}`);
  return source.slice(start, end + 5);
}

test('App.jsx passes both (key, idx) to handleRemoveReferenceImage and handleRemoveSlip', () => {
  assert.match(appSrc, /const handleRemoveReferenceImage = \(imgKey, imgIndex = -1\)/);
  assert.match(appSrc, /handleRemoveReferenceImage\(imgKey, idx\);/);
  assert.match(appSrc, /const handleRemoveSlip = \(slipKey, slipIndex = -1\)/);
  assert.match(appSrc, /handleRemoveSlip\(slipKey, idx\);/);
});

test('handleRemoveReferenceImage deletes saved URL strings, duplicate URLs by index, and pre-uploaded objects', () => {
  const fnSrc = extractFunctionSource(appSrc, 'handleRemoveReferenceImage');

  let state = [
    'https://lh3.googleusercontent.com/d/saved_1',
    'https://lh3.googleusercontent.com/d/saved_2',
    'https://lh3.googleusercontent.com/d/saved_2',
    { id: 'ref_123', url: 'https://lh3.googleusercontent.com/d/pre_1', fileId: 'pre_file_1' }
  ];
  const uploadedImagesRef = { current: state };
  const removedRefIdsRef = { current: new Set() };
  const pendingPreUploadedFileIdsRef = { current: new Set(['pre_file_1']) };
  const deletedDriveFiles = [];
  const deleteDriveFileSilently = (fileId) => deletedDriveFiles.push(fileId);
  const setUploadedImages = (updater) => {
    state = typeof updater === 'function' ? updater(state) : updater;
  };

  const handleRemoveReferenceImage = new Function(
    'uploadedImagesRef',
    'removedRefIdsRef',
    'pendingPreUploadedFileIdsRef',
    'deleteDriveFileSilently',
    'setUploadedImages',
    `${fnSrc}\nreturn handleRemoveReferenceImage;`
  )(
    uploadedImagesRef,
    removedRefIdsRef,
    pendingPreUploadedFileIdsRef,
    deleteDriveFileSilently,
    setUploadedImages
  );

  // 1. Delete saved string image at index 0 (passing URL or numeric index both work)
  handleRemoveReferenceImage(state[0], 0);
  assert.equal(state.length, 3);
  assert.equal(state[0], 'https://lh3.googleusercontent.com/d/saved_2');
  assert.deepEqual(deletedDriveFiles, [], 'Must NOT delete already-saved Drive file before project save');
  assert.equal(uploadedImagesRef.current.length, 3, 'Ref stays synchronously updated for fast Save clicks');

  // 2. Delete only 1 copy of duplicate saved URL at index 0
  handleRemoveReferenceImage(state[0], 0);
  assert.equal(state.length, 2);
  assert.equal(state[0], 'https://lh3.googleusercontent.com/d/saved_2');

  // 3. Delete pre-uploaded object image -> also cleans up orphan pending Drive file
  handleRemoveReferenceImage('ref_123', 1);
  assert.equal(state.length, 1);
  assert.deepEqual(deletedDriveFiles, ['pre_file_1']);
  assert.equal(pendingPreUploadedFileIdsRef.current.size, 0);

  // 4. Delete last remaining saved image -> empty array
  handleRemoveReferenceImage(state[0], 0);
  assert.deepEqual(state, []);
});

test('handleRemoveSlip deletes saved URL strings and object slips accurately', () => {
  const fnSrc = extractFunctionSource(appSrc, 'handleRemoveSlip');

  let slips = [
    'https://lh3.googleusercontent.com/d/slip_saved_1',
    { id: 'slip_new_1', url: 'https://lh3.googleusercontent.com/d/slip_new_1' }
  ];
  const setUploadedSlips = (updater) => {
    slips = typeof updater === 'function' ? updater(slips) : updater;
  };

  const handleRemoveSlip = new Function(
    'setUploadedSlips',
    `${fnSrc}\nreturn handleRemoveSlip;`
  )(setUploadedSlips);

  // Delete saved string slip at index 0
  handleRemoveSlip(slips[0], 0);
  assert.equal(slips.length, 1);
  assert.equal(slips[0].id, 'slip_new_1');

  // Delete object slip by id
  handleRemoveSlip('slip_new_1', 0);
  assert.deepEqual(slips, []);
});
