const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const imageViewerPath = path.join(__dirname, '..', 'src', 'components', 'common', 'ImageViewer.jsx');
const appPath = path.join(__dirname, '..', 'src', 'App.jsx');
const financePath = path.join(__dirname, '..', 'src', 'Finance.jsx');
const shareModalPath = path.join(__dirname, '..', 'src', 'components', 'modals', 'SharePreviewModal.jsx');

const imageViewerSrc = fs.readFileSync(imageViewerPath, 'utf8');
const appSrc = fs.readFileSync(appPath, 'utf8');
const financeSrc = fs.readFileSync(financePath, 'utf8');
const shareModalSrc = fs.readFileSync(shareModalPath, 'utf8');

function extractFunctionSource(source, signaturePrefix) {
  const start = source.indexOf(signaturePrefix);
  assert.ok(start !== -1, `Expected "${signaturePrefix}"`);
  // Skip parameter list (...) before counting body braces because default params contain `{}` / `= processImageUrl`
  const parenStart = source.indexOf('(', start);
  assert.ok(parenStart !== -1, `Expected "(" after "${signaturePrefix}"`);
  let parenDepth = 0;
  let bodySearchStart = start;
  for (let i = parenStart; i < source.length; i++) {
    if (source[i] === '(') parenDepth++;
    else if (source[i] === ')') {
      parenDepth--;
      if (parenDepth === 0) {
        bodySearchStart = i + 1;
        break;
      }
    }
  }
  let depth = 0;
  let inBrace = false;
  for (let i = bodySearchStart; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') {
      depth++;
      inBrace = true;
    } else if (ch === '}') {
      depth--;
      if (inBrace && depth === 0) {
        return source.slice(start, i + 1).replace(/^export\s+/, '');
      }
    }
  }
  throw new Error(`Could not find closing brace for ${signaturePrefix}`);
}

const resolveFnSrc = extractFunctionSource(imageViewerSrc, 'function resolveImageViewerInput(');
const processImageUrlStub = (u) => (typeof u === 'string' ? u.trim() : '');
const resolveImageViewerInput = new Function(
  'processImageUrl',
  `${resolveFnSrc}\nreturn resolveImageViewerInput;`
)(processImageUrlStub);

test('object src with initialIndex=1 opens image #2 (not index 0) when top-level initialIndex is omitted', () => {
  const result = resolveImageViewerInput({
    src: {
      images: ['https://cdn.example/img1.jpg', 'https://cdn.example/img2.jpg'],
      initialIndex: 1,
      title: 'รูปภาพอ้างอิง'
    }
  });

  assert.deepEqual(result.resolvedImages, [
    'https://cdn.example/img1.jpg',
    'https://cdn.example/img2.jpg'
  ]);
  assert.equal(result.resolvedInitialIndex, 1);
  assert.equal(result.resolvedImages[result.resolvedInitialIndex], 'https://cdn.example/img2.jpg');
  assert.equal(result.resolvedTitle, 'รูปภาพอ้างอิง');
});

test('10-image array with src.initialIndex=6 opens image #7', () => {
  const imgs = Array.from({ length: 10 }, (_, i) => `https://cdn.example/ref-${i + 1}.jpg`);
  const result = resolveImageViewerInput({
    src: {
      images: imgs,
      initialIndex: 6,
      title: 'รูปภาพอ้างอิง'
    }
  });

  assert.equal(result.resolvedImages.length, 10);
  assert.equal(result.resolvedInitialIndex, 6);
  assert.equal(result.resolvedImages[result.resolvedInitialIndex], 'https://cdn.example/ref-7.jpg');
});

test('multi-slip array with src.initialIndex=2 opens slip #3 and preserves resolvedTitle', () => {
  const slips = [
    'https://cdn.example/slip-1.jpg',
    'https://cdn.example/slip-2.jpg',
    'https://cdn.example/slip-3.jpg',
    'https://cdn.example/slip-4.jpg'
  ];
  const result = resolveImageViewerInput({
    src: {
      images: slips,
      initialIndex: 2,
      title: 'สลิปโอนเงิน - คุณสมชาย'
    }
  });

  assert.equal(result.resolvedInitialIndex, 2);
  assert.equal(result.resolvedImages[result.resolvedInitialIndex], 'https://cdn.example/slip-3.jpg');
  assert.equal(result.resolvedTitle, 'สลิปโอนเงิน - คุณสมชาย');
});

test('explicit top-level images + initialIndex props work and top-level initialIndex takes precedence', () => {
  const imgs = [
    'https://cdn.example/check-1.jpg',
    'https://cdn.example/check-2.jpg',
    'https://cdn.example/check-3.jpg'
  ];
  const direct = resolveImageViewerInput({
    images: imgs,
    initialIndex: 2,
    title: 'รูปตรวจงาน'
  });
  assert.equal(direct.resolvedInitialIndex, 2);
  assert.equal(direct.resolvedImages[direct.resolvedInitialIndex], 'https://cdn.example/check-3.jpg');
  assert.equal(direct.resolvedTitle, 'รูปตรวจงาน');

  const override = resolveImageViewerInput({
    src: { images: imgs, initialIndex: 1, title: 'ชื่อจาก src' },
    images: imgs,
    initialIndex: 0,
    title: 'ชื่อจาก prop'
  });
  assert.equal(override.resolvedInitialIndex, 0);
  assert.equal(override.resolvedTitle, 'ชื่อจาก prop');
});

test('image objects using { localPreview }, { url }, or { src } resolve without shifting indices', () => {
  const mixed = [
    { localPreview: 'blob:https://app.local/preview-1', url: 'https://cdn.example/u1.jpg' },
    { url: 'https://cdn.example/u2.jpg' },
    { src: 'https://cdn.example/u3.jpg' },
    'https://cdn.example/u4.jpg'
  ];
  const result = resolveImageViewerInput({
    src: { images: mixed, initialIndex: 2, title: 'รูปภาพอ้างอิง' }
  });

  assert.deepEqual(result.resolvedImages, [
    'blob:https://app.local/preview-1',
    'https://cdn.example/u2.jpg',
    'https://cdn.example/u3.jpg',
    'https://cdn.example/u4.jpg'
  ]);
  assert.equal(result.resolvedInitialIndex, 2);
  assert.equal(result.resolvedImages[result.resolvedInitialIndex], 'https://cdn.example/u3.jpg');

  const singleObj = resolveImageViewerInput({
    src: { localPreview: 'blob:https://app.local/only', title: 'เดี่ยว' }
  });
  assert.deepEqual(singleObj.resolvedImages, ['blob:https://app.local/only']);
  assert.equal(singleObj.resolvedInitialIndex, 0);
  assert.equal(singleObj.resolvedTitle, 'เดี่ยว');
});

test('sparse/empty entries before clicked index map to exact clicked image without drift; out-of-bounds/negative clamp safely', () => {
  const sparse = [
    null,
    '',
    { url: '   ' },
    'https://cdn.example/valid-a.jpg',
    'https://cdn.example/valid-b.jpg'
  ];
  // Original index 4 is valid-b.jpg, which becomes index 1 after filtering empty entries
  const exact = resolveImageViewerInput({
    src: { images: sparse, initialIndex: 4 }
  });
  assert.deepEqual(exact.resolvedImages, [
    'https://cdn.example/valid-a.jpg',
    'https://cdn.example/valid-b.jpg'
  ]);
  assert.equal(exact.resolvedInitialIndex, 1);
  assert.equal(exact.resolvedImages[exact.resolvedInitialIndex], 'https://cdn.example/valid-b.jpg');

  // Out-of-bounds clamps to last valid image
  const tooHigh = resolveImageViewerInput({
    src: { images: sparse, initialIndex: 99 }
  });
  assert.equal(tooHigh.resolvedInitialIndex, 1);

  // Negative index clamps safely to 0
  const negative = resolveImageViewerInput({
    images: ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg'],
    initialIndex: -5
  });
  assert.equal(negative.resolvedInitialIndex, 0);

  // All-empty list returns 0 safely
  const empty = resolveImageViewerInput({
    src: { images: [null, ''], initialIndex: 3 }
  });
  assert.deepEqual(empty.resolvedImages, []);
  assert.equal(empty.resolvedInitialIndex, 0);
});

test('single string src resolves to 1-element array at index 0', () => {
  const result = resolveImageViewerInput({
    src: 'https://cdn.example/single.jpg'
  });

  assert.deepEqual(result.resolvedImages, ['https://cdn.example/single.jpg']);
  assert.equal(result.resolvedInitialIndex, 0);
  assert.equal(result.resolvedTitle, 'Preview');
});

test('static wiring: ImageViewer does not default initialIndex=0 and callers pass images + initialIndex', () => {
  // ImageViewer.jsx must not default initialIndex = 0 (which previously shadowed src.initialIndex)
  assert.doesNotMatch(
    imageViewerSrc,
    /const ImageViewer\s*=\s*\(\{[^}]*initialIndex\s*=\s*0/
  );
  assert.match(
    imageViewerSrc,
    /const ImageViewer\s*=\s*\(\{\s*src,\s*images,\s*initialIndex,\s*title,\s*onClose\s*\}\)/
  );
  // Helper must stay non-exported for react-refresh/only-export-components compliance
  assert.doesNotMatch(imageViewerSrc, /export\s+function\s+resolveImageViewerInput/);
  assert.match(imageViewerSrc, /aria-label=\{resolvedTitle \|\| 'ดูรูปภาพขยาย'\}/);

  // App.jsx reference images & slips pass images + initialIndex
  assert.match(
    appSrc,
    /setPreviewImage\(\{\s*images:\s*uploadedImages,\s*initialIndex:\s*idx,\s*title:\s*'รูปภาพอ้างอิง'\s*\}\)/
  );
  assert.match(
    appSrc,
    /setPreviewImage\(\{\s*images:\s*uploadedSlips,\s*initialIndex:\s*idx,\s*title:\s*'สลิปโอนเงิน \(หลักฐานชำระเงิน\)'\s*\}\)/
  );

  // Finance.jsx slips grid AND table/card slip buttons pass full slips array + initialIndex
  assert.match(
    financeSrc,
    /setPreviewSlipImage\(\{\s*images:\s*slips,\s*initialIndex:\s*slipIdx,/
  );
  assert.doesNotMatch(financeSrc, /setPreviewSlipImage\(item\._slips\[0\]\)/);
  assert.match(
    financeSrc,
    /setPreviewSlipImage\(\{\s*images:\s*item\._slips,\s*initialIndex:\s*0,/
  );

  // SharePreviewModal.jsx passes images + initialIndex
  assert.match(
    shareModalSrc,
    /setPreviewImage\(\{\s*images:\s*data\.images,\s*initialIndex:\s*idx,\s*title:\s*'รูปภาพอ้างอิง'\s*\}\)/
  );
});
