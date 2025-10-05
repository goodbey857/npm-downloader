#!/usr/bin/env node

const yargs = require('yargs/yargs');
const { hideBin } = require('yargs/helpers');
const fs = require('fs');


const { downloadPackages } = require('../src/main'); // 引入主下载逻辑

const argv = yargs(hideBin(process.argv))
  .usage('Usage: $0 <command> [options]')
  .command(
    'download',
    'Download a package and its dependencies',
    (yargs) => {
      return yargs
        .option('registry', {
          alias: 'r',
          describe: 'The registry URL to download from',
          type: 'string',
          default: 'https://registry.npmjs.org/', // 默认 registry
        })
        .option('dir', {
          alias: 'd',
          describe: 'The directory to download packages to',
          type: 'string',
          default: './npm-packages', // 默认下载目录
        })
        .option('file', {
          alias: 'f',
          describe: 'Path to a package.json file instead of a package spec',
          type: 'string',
        })
        .positional('spec', {
          describe: 'Package name and optional version (e.g., lodash@4.17.21). Ignored if --file is used.',
          type: 'string',
          demandOption: false // 明确指定为可选
        })
        .check((argv) => {
          // argv._[1] 是命令后的第一个参数 (因为 argv._[0] 是命令本身 'download')
          const specProvided = argv._[1] && !argv._[1].endsWith('.json');
          const fileOptionProvided = !!argv.file;

          // 确保 --file 和 spec 不同时存在
          if (fileOptionProvided && specProvided) {
               throw new Error('Cannot specify both a package spec and the --file option.');
          }

          // 确保要么提供 --file，要么提供 spec
          if (!fileOptionProvided && !specProvided) {
              throw new Error('Either a package spec or the --file option must be provided.');
          }

          // 检查 positional spec 是否被错误地当作文件路径
          if (!fileOptionProvided && argv.spec && argv.spec.endsWith('.json')) {
               throw new Error('Please use the --file option to specify a package.json path.');
          }

          return true;
        });
    },
    async (argv) => {
      const registryUrl = argv.registry;
      const downloadDir = argv.dir;

      try {
        if (argv.file) {
          await downloadPackages({ filePath: argv.file, registryUrl, downloadDir });
        } else {
          // 检查 argv.spec 和 argv._[1]
          const specToUse = argv.spec || (argv._ && argv._[1]);
          console.log("Debug - specToUse:", specToUse); // 调试信息
          await downloadPackages({ packageSpec: specToUse, registryUrl, downloadDir });
        }
      } catch (error) {
        console.error('An error occurred during the download process:', error.message);
        process.exit(1);
      }
    }
  )
  .command(
    'info',
    'Resolve dependencies and show dependencies.json without downloading',
    (yargs) => {
      return yargs
        .option('registry', {
          alias: 'r',
          describe: 'The registry URL to download from',
          type: 'string',
          default: 'https://registry.npmjs.org/', // 默认 registry
        })
        .option('dir', {
          alias: 'd',
          describe: 'The directory to download packages to',
          type: 'string',
          default: './npm-packages', // 默认下载目录
        })
        .option('file', {
          alias: 'f',
          describe: 'Path to a package.json file instead of a package spec',
          type: 'string',
        })
        .positional('spec', {
          describe: 'Package name and optional version (e.g., lodash@4.17.21). Ignored if --file is used.',
          type: 'string',
          demandOption: false // 明确指定为可选
        })
        .check((argv) => {
          // 确保要么提供 --file，要么提供 spec
          const specProvided = !argv.file && (argv.spec || (argv._ && argv._[1]));
          if (!argv.file && !specProvided) {
              throw new Error('Either a package spec or the --file option must be provided for debug command.');
          }
          return true;
        });
    },
    async (argv) => {
      const registryUrl = argv.registry;
      const downloadDir = argv.dir;
      var dependencies;
      try {
        if (argv.file) {
          const { resolveDependencies } = require('../src/dependencyResolver');
          dependencies = await resolveDependencies({ 
            filePath: argv.file, 
            registryUrl 
          });
          console.log('Resolved dependencies:');
          console.log(JSON.stringify(dependencies, null, 2));
        } else {
          // 正确获取 positional 参数
          const specToUse = argv.spec || (argv._ && argv._[1]);
          console.log("Debug - specToUse:", specToUse); // 调试信息
          
          const { resolveDependencies } = require('../src/dependencyResolver');
          dependencies = await resolveDependencies({ 
            packageSpec: specToUse, 
            registryUrl 
          });
          console.log('Resolved dependencies:');
          console.log(JSON.stringify(dependencies, null, 2));
        }
        // 保存 dependencies 为 dependencies.json
        fs.writeFileSync(`${downloadDir}/dependencies.json`, JSON.stringify(dependencies, null, 2));

      } catch (error) {
        console.error('An error occurred during the dependency resolution:', error.message);
        process.exit(1);
      }
    }
  )
  .demandCommand(1, 'Please provide a command.')
  .help()
  .alias('help', 'h')
  .argv;

// 如果没有通过 yargs 命令执行到这里，显示帮助
if (!process.argv.slice(2).length) {
  yargs.showHelp();
}