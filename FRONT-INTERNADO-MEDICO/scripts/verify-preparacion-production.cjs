// Fail the production pipeline if development tooling leaks into emitted assets.
const fs = require('node:fs');
const path = require('node:path');
function verify(root) {
    if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('Production build missing');
    const prohibited = /PREPARACION_QA_HARNESS|SUPERADMIN_TEST|EXPERTO_COMUN_1|view-as-sessions|\/__test/;
    function walk(folder) {
        for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
            const file = path.join(folder, entry.name);
            if (entry.isDirectory()) walk(file);
            else if (/\.(js|json|html|map|css)$/.test(entry.name) && prohibited.test(fs.readFileSync(file, 'utf8'))) {
                throw new Error('Production artifact includes test harness');
            }
        }
    }
    walk(root);
}
module.exports = { verify };
if (require.main === module) { verify(path.resolve(process.argv[2] || 'dist')); console.log('Production assets: harness absent'); }
