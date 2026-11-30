#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const SEMVER_REGEX = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;
const PACKAGE_VERSION_REGEX = /^(\s*"version"\s*:\s*")([^"]+)(")/m;
const ENGINE_CDN_REGEX =
  /(https:\/\/cdn\.jsdelivr\.net\/npm\/@anaspect\/ditherbox-engine@)(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(\/dist\/ditherbox-engine\.iife\.min\.js)/g;
const MCP_SERVER_VERSION_REGEX =
  /(name:\s*'ditherbox-mcp',\s*\r?\n\s*version:\s*')(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(')/;

const VALID_TARGETS = new Set(['all', 'engine', 'mcp']);

function printUsage() {
  console.error(
    'Usage: node scripts/bump-version.mjs <patch|minor|major|X.Y.Z> [--target=all|engine|mcp] [--dry-run]'
  );
}

function parseArgs(argv) {
  let bumpArg = null;
  let target = 'all';
  let dryRun = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else if (arg.startsWith('--target=')) {
      target = arg.slice('--target='.length);
    } else if (arg === '--target' && i + 1 < argv.length) {
      target = argv[++i];
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown flag: ${arg}`);
    } else if (!bumpArg) {
      bumpArg = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  if (!bumpArg) {
    printUsage();
    process.exit(1);
  }
  if (!VALID_TARGETS.has(target)) {
    throw new Error(`Invalid --target "${target}". Expected one of: all, engine, mcp.`);
  }

  return { bumpArg, target, dryRun };
}

function computeNextVersion(currentVersion, bumpArg) {
  if (SEMVER_REGEX.test(bumpArg)) {
    return bumpArg;
  }

  const match = SEMVER_REGEX.exec(currentVersion);
  if (!match) {
    throw new Error(`Current version "${currentVersion}" is not valid semver.`);
  }

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);

  switch (bumpArg) {
    case 'patch':
      return `${major}.${minor}.${patch + 1}`;
    case 'minor':
      return `${major}.${minor + 1}.0`;
    case 'major':
      return `${major + 1}.0.0`;
    default:
      throw new Error(
        `Invalid version argument "${bumpArg}". Use patch, minor, major, or explicit X.Y.Z semver.`
      );
  }
}

function readCurrentPackageVersion(relPath) {
  const fullPath = path.join(ROOT_DIR, relPath);
  const content = fs.readFileSync(fullPath, 'utf8');
  const match = PACKAGE_VERSION_REGEX.exec(content);
  if (!match) {
    throw new Error(`Could not find "version" field in ${relPath}`);
  }
  return match[2];
}

function getTargets(target) {
  const engineTargets = [
    { relPath: 'packages/engine/package.json', regex: PACKAGE_VERSION_REGEX },
    { relPath: 'apps/ditherbox/src/utils/webExporter.ts', regex: ENGINE_CDN_REGEX },
    { relPath: 'apps/ditherbox/src/utils/__tests__/webExporter.test.ts', regex: ENGINE_CDN_REGEX },
    { relPath: 'README.md', regex: ENGINE_CDN_REGEX },
  ];

  const mcpTargets = [
    { relPath: 'packages/mcp/package.json', regex: PACKAGE_VERSION_REGEX },
    { relPath: 'packages/mcp/src/server.ts', regex: MCP_SERVER_VERSION_REGEX },
  ];

  if (target === 'engine') return engineTargets;
  if (target === 'mcp') return mcpTargets;
  return [...engineTargets, ...mcpTargets];
}

function applyReplacement(relPath, regex, nextVersion) {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Target file not found: ${relPath}`);
  }

  const original = fs.readFileSync(fullPath, 'utf8');
  const flags = regex.flags.includes('g') ? regex.flags : regex.flags;
  const matcher = new RegExp(regex.source, flags);

  const oldVersions = new Set();
  const updated = original.replace(matcher, (_full, prefix, oldVer, suffix) => {
    oldVersions.add(oldVer);
    return `${prefix}${nextVersion}${suffix}`;
  });

  if (oldVersions.size === 0) {
    throw new Error(`Expected version pattern did not match in ${relPath}`);
  }

  return {
    relPath,
    fullPath,
    oldVersions: [...oldVersions],
    changed: updated !== original,
    updated,
  };
}

function main() {
  const { bumpArg, target, dryRun } = parseArgs(process.argv.slice(2));
  const basePackage =
    target === 'mcp' ? 'packages/mcp/package.json' : 'packages/engine/package.json';
  const currentVersion = readCurrentPackageVersion(basePackage);
  const nextVersion = computeNextVersion(currentVersion, bumpArg);

  const planned = getTargets(target).map(({ relPath, regex }) =>
    applyReplacement(relPath, regex, nextVersion)
  );

  const prefix = dryRun ? '[dry-run] ' : '';
  console.log(`${prefix}Bumping (${target}) -> ${nextVersion}`);

  for (const item of planned) {
    if (!dryRun && item.changed) {
      fs.writeFileSync(item.fullPath, item.updated, 'utf8');
    }
    const status = item.changed ? 'updated' : 'unchanged';
    console.log(`  ${prefix}${item.relPath}: ${item.oldVersions.join(', ')} -> ${nextVersion} (${status})`);
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
