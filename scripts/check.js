const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_DIRS = ['api', 'config', 'middleware', 'routes', 'utils', 'scripts', 'tests'];
const ROOT_FILES = ['index.js'];

function collectJsFiles() {
  const files = ROOT_FILES.map((file) => path.join(ROOT, file)).filter((p) =>
    fs.existsSync(p)
  );

  for (const dir of SOURCE_DIRS) {
    const fullDir = path.join(ROOT, dir);
    if (!fs.existsSync(fullDir)) continue;
    for (const entry of fs.readdirSync(fullDir)) {
      if (entry.endsWith('.js')) {
        files.push(path.join(fullDir, entry));
      }
    }
  }
  return files;
}

function runSyntaxChecks(files) {
  for (const file of files) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  }
  console.log(`Syntax check passed for ${files.length} files.`);
}

function runLintChecks(files) {
  runSyntaxChecks(files);

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  if (!pkg.dependencies || !pkg.dependencies['firebase-admin']) {
    throw new Error('Expected firebase-admin dependency in package.json');
  }

  // Enforce no hardcoded hex colors or route strings in index.js
  const indexContent = fs.readFileSync(path.join(ROOT, 'index.js'), 'utf8');
  if (/#[0-9a-fA-F]{3,8}\b/.test(indexContent)) {
    throw new Error('Hardcoded hex color found in index.js');
  }
  const nonRequireStrings = indexContent
    .split(/\r?\n/)
    .filter((line) => !line.includes('require('))
    .join('\n');
  if (/['"`]/.test(nonRequireStrings.replace(/\$\{[^}]+\}/g, ''))) {
    // Allow template interpolation spacing only if no string literals exist
    const cleaned = nonRequireStrings.replace(/`\$\{[^}]+\}\s+\$\{[^}]+\}`/g, '');
    if (/['"`]/.test(cleaned)) {
      throw new Error('Hardcoded string literal found in index.js outside require()');
    }
  }

  console.log('Lint checks passed.');
}

function runBuildCheck(files) {
  runSyntaxChecks(files);
  const app = require(path.join(ROOT, 'index.js'));
  if (typeof app !== 'function') {
    throw new Error('Expected index.js to export an Express app');
  }
  console.log('Build verification passed.');
}

const mode = process.argv[2] || '--syntax';
const files = collectJsFiles();

if (mode === '--syntax') {
  runSyntaxChecks(files);
} else if (mode === '--lint') {
  runLintChecks(files);
} else if (mode === '--build') {
  runBuildCheck(files);
} else {
  console.error(`Unknown check mode: ${mode}`);
  process.exit(1);
}
