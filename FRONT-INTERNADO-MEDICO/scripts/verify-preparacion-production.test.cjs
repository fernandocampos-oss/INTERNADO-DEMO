const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { verify } = require('./verify-preparacion-production.cjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prep-artifact-test-'));
try {
    fs.writeFileSync(path.join(root, 'index.html'), '<html></html>');
    fs.writeFileSync(path.join(root, 'main.js'), 'normalApplication();'); verify(root);
    fs.writeFileSync(path.join(root, 'main.js'), 'SUPERADMIN_TEST');
    assert.throws(() => verify(root), /includes test harness/);
    console.log('Artifact gate accepts clean assets and rejects contaminated assets');
} finally {
    fs.unlinkSync(path.join(root, 'main.js')); fs.unlinkSync(path.join(root, 'index.html')); fs.rmdirSync(root);
}
