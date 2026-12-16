const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const modalPath = path.join(root, 'src', 'components', 'modals', 'ProjectChecklistModal.jsx');
const confirmDialogPath = path.join(root, 'src', 'components', 'common', 'ConfirmDialog.jsx');

const modalSource = fs.readFileSync(modalPath, 'utf8');
const confirmDialogSource = fs.readFileSync(confirmDialogPath, 'utf8');

function extractJsxOpeningTags(source, tagName) {
  const results = [];
  const token = `<${tagName}`;
  let searchFrom = 0;

  while (true) {
    const start = source.indexOf(token, searchFrom);
    if (start === -1) break;
    const afterName = source[start + token.length];
    if (afterName && !/[\s/>]/.test(afterName)) {
      searchFrom = start + token.length;
      continue;
    }

    let i = start + token.length;
    let braceDepth = 0;
    let quote = null;
    while (i < source.length) {
      const ch = source[i];
      const prev = source[i - 1];
      if (quote) {
        if (ch === quote && prev !== '\\') {
          quote = null;
        }
      } else if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
      } else if (ch === '{') {
        braceDepth += 1;
      } else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
      } else if (ch === '>' && braceDepth === 0) {
        results.push(source.slice(start, i + 1));
        i += 1;
        break;
      }
      i += 1;
    }
    searchFrom = i;
  }

  return results;
}

test('All <SwipeToDeleteRow> call sites use requestRemoveDraftItem and never handleRemoveDraftItem directly', () => {
  const swipeTags = extractJsxOpeningTags(modalSource, 'SwipeToDeleteRow');
  assert.equal(swipeTags.length, 3, 'Expected 3 <SwipeToDeleteRow> call sites in ProjectChecklistModal.jsx');

  swipeTags.forEach((tag, idx) => {
    assert.match(
      tag,
      /onDelete=\{\(\)\s*=>\s*requestRemoveDraftItem\([^)]+\)\}/,
      `SwipeToDeleteRow #${idx + 1} must call requestRemoveDraftItem(...)`
    );
    assert.doesNotMatch(
      tag,
      /handleRemoveDraftItem/,
      `SwipeToDeleteRow #${idx + 1} must NOT call handleRemoveDraftItem directly`
    );
  });
});

test('<ConfirmDialog> bound to pendingDeleteItem exists and invokes handleRemoveDraftItem in onConfirm', () => {
  const confirmTags = extractJsxOpeningTags(modalSource, 'ConfirmDialog');
  const deleteConfirmTag = confirmTags.find((tag) => /isOpen=\{Boolean\(pendingDeleteItem\)\}/.test(tag));

  assert.ok(deleteConfirmTag, 'Expected a <ConfirmDialog> with isOpen={Boolean(pendingDeleteItem)}');
  assert.match(deleteConfirmTag, /type="danger"/, 'Delete confirm dialog must use type="danger"');
  assert.match(deleteConfirmTag, /title="ยืนยันการลบรายการ\?"/, 'Delete confirm dialog must set Thai confirmation title');
  assert.match(deleteConfirmTag, /confirmText="ลบรายการ"/, 'Delete confirm dialog must set confirmText="ลบรายการ"');
  assert.match(deleteConfirmTag, /cancelText="ยกเลิก"/, 'Delete confirm dialog must set cancelText="ยกเลิก"');
  assert.match(
    deleteConfirmTag,
    /pendingDeleteItem\.childCount\s*>\s*0/,
    'Delete confirm dialog message must branch on pendingDeleteItem.childCount > 0'
  );
  assert.match(
    deleteConfirmTag,
    /onConfirm=\{[\s\S]*setPendingDeleteItem\(null\)[\s\S]*handleRemoveDraftItem\(/,
    'Delete confirm dialog onConfirm must clear pendingDeleteItem and invoke handleRemoveDraftItem'
  );
  assert.match(
    deleteConfirmTag,
    /onCancel=\{\(\)\s*=>\s*setPendingDeleteItem\(null\)\}/,
    'Delete confirm dialog onCancel must reset pendingDeleteItem to null'
  );
});

test('pendingDeleteItem resets in revertToViewMode and when modal closes (!isOpen)', () => {
  assert.match(
    modalSource,
    /if\s*\(!isOpen\)\s*\{[\s\S]*?setPendingDeleteItem\(null\);[\s\S]*?return\s+undefined;/,
    'Modal lifecycle effect must reset pendingDeleteItem when isOpen becomes false'
  );
  assert.match(
    modalSource,
    /const\s+revertToViewMode\s*=\s*\(\)\s*=>\s*\{[\s\S]*?setPendingDeleteItem\(null\);/,
    'revertToViewMode must reset pendingDeleteItem to null'
  );
});

test('ProjectChecklistModal contains zero native window.confirm or window.alert calls', () => {
  assert.doesNotMatch(modalSource, /\bwindow\.confirm\s*\(/, 'window.confirm is forbidden');
  assert.doesNotMatch(modalSource, /\bwindow\.alert\s*\(/, 'window.alert is forbidden');
});

test('ConfirmDialog stacks strictly above ProjectChecklistModal root z-index', () => {
  const modalRootMatch = modalSource.match(/role="dialog"[\s\S]{0,200}?z-\[(\d+)\]|z-\[(\d+)\][^>]*\n\s*role="dialog"/);
  const confirmZMatch = confirmDialogSource.match(/z-\[(\d+)\]/);

  assert.ok(modalRootMatch, 'Could not find z-[...] class on ProjectChecklistModal root container');
  assert.ok(confirmZMatch, 'Could not find z-[...] class on ConfirmDialog root container');

  const modalZ = Number(modalRootMatch[1] || modalRootMatch[2]);
  const confirmZ = Number(confirmZMatch[1]);
  assert.ok(
    confirmZ > modalZ,
    `Expected ConfirmDialog z-[${confirmZ}] to be greater than ProjectChecklistModal z-[${modalZ}]`
  );
});
