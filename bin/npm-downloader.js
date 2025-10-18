#!/usr/bin/env node

const yargs = require('yargs/yargs');
const { hideBin } = require('yargs/helpers');
const { downloadPackages } = require('../src/main');

const argv = yargs(hideBin(process.argv))
  .usage('Usage: $0 [options]')
  .option('file', {
    alias: 'f',
    describe: 'Path to a package.json file instead of a package spec',
    type: 'string',
  })
  .option('registry', {
    alias: 'r',
    describe: 'The registry URL to download from',
    type: 'string',
    default: 'https://registry.npmjs.org/',
  })
  .option('dir', {
    alias: 'd',
    describe: 'The directory to download packages to',
    type: 'string',
    default: './npm-packages',
  })
  .option('dev', {
    describe: 'Include dev dependencies',
    type: 'boolean',
    default: false,
  })
  .option('peer', {
    describe: 'Include peer dependencies',
    type: 'boolean',
    default: false,
  })
  .option('optional',{
    describe: 'Include optional dependencies',
    type: 'boolean',
    default: false,
  })
  .check((argv) => {
    const specProvided = !!argv._ && argv._.length > 0;
    const fileOptionProvided = !!argv.file;

    // 确保 --file 和 spec 不同时存在
    if (fileOptionProvided && specProvided) {
      throw new Error('Cannot specify both a package spec and the --file option.');
    }

    // 确保要么提供 --file，要么提供 spec
    if (!fileOptionProvided && !specProvided) {
      throw new Error('Either a package spec or the --file option must be provided.');
    }

    return true;
  })
  .help()
  .alias('help', 'h')
  .argv;

async function main() {
  try {
    const registryUrl = argv.registry;
    const downloadDir = argv.dir;

    const packageSpecs = argv._ && argv._.length > 0 ? argv._ : null;
    const options = {
      dev: argv.dev,
      peer: argv.peer,
      optional: argv.optional,
    };
    await downloadPackages({ filePath: argv.file, packageSpec: packageSpecs, registryUrl, downloadDir, options });

  } catch (error) {
    console.error('An error occurred during the download process:', error.message);
    process.exit(1);
  }
}

// 执行主函数
main();
