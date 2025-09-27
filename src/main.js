// src/main.js
const { resolveDependencies } = require('./dependencyResolver');
// 移除了 metadataFetcher 的引用，直接使用 resolved 字段
const { manageDownloads } = require('./downloadManager');
// const { createProgressBar } = require('./consoleOutput'); // 暂时不用多栏，用单栏
const cliProgress = require('cli-progress');

/**
 * 执行下载流程的主函数。
 * @param {Object} options - 配置选项。
 * @param {string} [options.packageSpec] - 包规范 (例如 'lodash@^4.17.0')。
 * @param {string} [options.filePath] - package.json 文件路径。
 * @param {string} registryUrl - npm registry URL。
 * @param {string} downloadDir - 本地下载目录。
 */
async function downloadPackages({ packageSpec, filePath, registryUrl, downloadDir }) {
  console.log(`Resolving dependencies for ${packageSpec || filePath}...`);
  const dependencies = await resolveDependencies({ packageSpec, filePath, registryUrl });
  console.log(`Found ${dependencies.length} dependencies.`);

  // 直接使用 resolved 字段构建下载包列表，跳过 fetchMetadata 步骤
  const packagesToDownload = dependencies
    .filter(dep => dep.resolved) // 只处理有 resolved URL 的依赖
    .map(dep => ({
      name: dep.name,
      version: dep.version,
      tarball: dep.resolved // 直接使用 resolved 字段作为下载链接
    }));

  console.log(`Found ${packagesToDownload.length} packages to download.`);

  if (packagesToDownload.length === 0) {
      console.log('No packages to download. Exiting.');
      return;
  }

  // 创建一个多栏进度条
  const multibar = new cliProgress.MultiBar({
    format: ' {bar} | {package} | {percentage}% | {value}/{total} MB | {transferred}',
    barCompleteChar: '\u25A0',
    barIncompleteChar: '\u25A1',
    hideCursor: true,
  }, cliProgress.Presets.shades_grey);

  const totalPackages = packagesToDownload.length;
  let completedPackages = 0;

  const downloadPromises = packagesToDownload.map(pkg => {
     return new Promise((resolve, reject) => {
         // 为每个包创建一个独立的单栏
         const bar = multibar.create(100, 0, { package: `${pkg.name}@${pkg.version}`, transferred: '0.00 MB' });

         // 下载逻辑
         (async () => {
             try {
                 const { downloadPackage } = require('./downloader'); // 动态导入，避免循环依赖
                 await downloadPackage(pkg, downloadDir, bar); // 将单个 bar 传给 downloader
                 completedPackages++;
                 console.log(`Progress: ${completedPackages}/${totalPackages}`); // 简单打印完成计数
                 resolve();
             } catch (error) {
                 console.error(`Failed to download ${pkg.name}@${pkg.version}: ${error.message}`);
                 reject(error);
             } finally {
                 // 下载完成后停止此栏
                 // bar.stop(); // cli-progress 不推荐在内部调用 stop，由 multibar 管理
                 bar.update(100, { package: `${pkg.name}@${pkg.version}`, transferred: '100%' }); // 确保显示完成
             }
         })();
     });
  });

  try {
    await Promise.all(downloadPromises);
  } finally {
    multibar.stop(); // 所有下载完成后，停止整个多栏
  }
}

module.exports = { downloadPackages };