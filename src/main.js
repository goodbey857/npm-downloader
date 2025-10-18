// src/main.js
const { resolveDependencies } = require('./dependencyResolver');
const { DownloaderHelper } = require('node-downloader-helper');
const fs = require('fs');
const cliProgress = require('cli-progress');

/**
 * 执行下载流程的主函数。
 * @param {Object} options - 配置选项。
 * @param {string} [options.packageSpec] - 包规范 (例如 'lodash@^4.17.0')。
 * @param {string} [options.filePath] - package.json 文件路径。
 * @param {string} registryUrl - npm registry URL。
 * @param {string} downloadDir - 本地下载目录。
 */
async function downloadPackages({ packageSpec, filePath, registryUrl, downloadDir,options }) {

  try {
    const dependencies = await resolveDependencies({ packageSpec, filePath, registryUrl,options });
    // downloadDir不存在就同步创建
    if (!fs.existsSync(downloadDir)) {
      fs.mkdirSync(downloadDir);
    }
    // const urls = dependencies.map(dep => dep.resolved)
    let opts = {
      retry: { maxRetries: 3, delay: 30000 },   //重试3次，每次间隔30秒
      override: "skip",                     //如果文件已存在则不覆盖
    }
    let count = 0;     //计数
    let errorCount = 0; //报错计数
    for(let dep of dependencies){
      const bar = new cliProgress.SingleBar({
        format: `Downloading ${count + errorCount +1 } of ${dependencies.length} dependencies:${dep.name}@${dep.version}  [{bar}] {percentage}% | {value}/{total} bytes `,
        barCompleteChar: '=',
        barIncompleteChar: '-',
        fps: 5,
        stream: process.stdout,
        barsize: 55,
        position: 'center'
      });
      const dl = new DownloaderHelper(dep.resolved, downloadDir, opts);
      dl.on('download', (event) => bar.start(event.totalSize, event.downloadedSize));
      dl.on('progress', (event) => bar.update(event.downloaded));
      dl.on('end', (event) => {
        count++;
        bar.update(event.downloadedSize);
        bar.stop();
      });
      dl.on('error', (err) => errorCount++);
      await dl.start().catch(err => console.error(err));
    }

    console.log(`\nDownload completed: ${count} succeeded, ${errorCount} failed.`);
    
  } catch (error) {
    throw error;
  }
}

module.exports = { downloadPackages };