// src/downloadManager.js
const pLimit = require('p-limit');
const { downloadPackage } = require('./downloader'); // 引入下载执行模块

/**
 * 管理下载任务的并发执行。
 * @param {Array<{name: string, version: string, tarball: string}>} packages - 需要下载的包列表。
 * @param {string} downloadDir - 本地下载目录。
 * @param {number} [concurrency=5] - 并发下载数。
 * @param {Object} progressBar - cli-progress 进度条实例。
 */
async function manageDownloads(packages, downloadDir, concurrency = 5, progressBar) {
  const limit = pLimit(concurrency); // 创建一个限制并发数的函数

  // 为每个下载任务创建一个异步函数
  const downloadTasks = packages.map(pkg => {
    return limit(() => downloadPackage(pkg, downloadDir, progressBar));
  });

  try {
    // 等待所有下载任务完成
    await Promise.all(downloadTasks);
    if (progressBar) {
      progressBar.stop(); // 所有任务完成后停止进度条
    }
    console.log('\nAll packages downloaded successfully.');
  } catch (error) {
    if (progressBar) {
      progressBar.stop(); // 出错时也停止进度条
    }
    throw new Error(`Download process failed: ${error.message}`);
  }
}

module.exports = { manageDownloads };