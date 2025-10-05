// src/main.js
const { resolveDependencies } = require('./dependencyResolver');
const { default: ora } = require('ora');
const pLimit = require('p-limit').default;
const fs = require('fs-extra');
const path = require('path');
const { Worker, isMainThread, workerData } = require('worker_threads');

/**
 * 执行下载流程的主函数。
 * @param {Object} options - 配置选项。
 * @param {string} [options.packageSpec] - 包规范 (例如 'lodash@^4.17.0')。
 * @param {string} [options.filePath] - package.json 文件路径。
 * @param {string} registryUrl - npm registry URL。
 * @param {string} downloadDir - 本地下载目录。
 */
async function downloadPackages({ packageSpec, filePath, registryUrl, downloadDir }) {
  // 添加加载指示器
  const spinner = ora({
    text: `Resolving dependencies for ${packageSpec || filePath}...`,
    spinner: 'clock'
  }).start();

  try {
    const dependencies = await resolveDependencies({ packageSpec, filePath, registryUrl });
    spinner.succeed(`Found ${dependencies.length} dependencies.`);
    
    // 直接使用 resolved 字段构建下载包列表，跳过 fetchMetadata 步骤
    const packagesToDownload = dependencies
      .filter(dep => dep.resolved) // 只處理有 resolved URL 的依賴
      .map(dep => ({
        name: dep.name,
        version: dep.version,
        tarball: dep.resolved // 直接使用 resolved 字段作為下載鏈接
      }));

    console.log(`Found ${packagesToDownload.length} packages to download.`);

    if (packagesToDownload.length === 0) {
        console.log('No packages to download. Exiting.');
        return;
    }

    // 使用 p-limit 控制并发数量，避免网络错误
    const limit = pLimit(8); // 限制同时下载 8 个包
    const failedPackages = []; // 记录失败的包

    
    const downloadPromises = packagesToDownload.map((pkg, index) => {
      return limit(async () => {
        const startTime = Date.now();
        
        try {
          const { downloadPackage } = require('./downloader'); // 动态导入，避免循环依赖
          await downloadPackage(pkg, downloadDir, index); // 传递索引用于进度显示
          console.log(`\nDownloaded ${pkg.name}@${pkg.version} successfully in ${((Date.now() - startTime) / 1000).toFixed(2)}s`);
        } catch (error) {
          // 记录失败的包信息
          const failedPkg = {
            name: pkg.name,
            version: pkg.version,
            tarball: pkg.tarball,
            error: error.message,
            timestamp: new Date().toISOString()
          };
          failedPackages.push(failedPkg);
          console.error(`Failed to download ${pkg.name}@${pkg.version}: ${error.message}`);
        }
      });
    });

    // 显示进度指示器
    const progressSpinner = ora({
      text: `Downloading packages... (0/${packagesToDownload.length})`,
      spinner: 'clock'
    }).start();

    const sab = new SharedArrayBuffer(4); // 4 bytes for Int32
    const arr = new Int32Array(sab);
    arr[0] = 0; // Initialize counter to 0

    const updateProgress = () => {
      Atomics.add(arr, 0, 1);
      progressSpinner.text = `Downloading packages... (${arr[0]}/${packagesToDownload.length})`;
    };

    // 随时更新进度
    downloadPromises.forEach(promise => {
      promise.then(updateProgress).catch(updateProgress);
    });

    // 等待所有下载完成
    await Promise.all(downloadPromises);
    
    // 停止进度指示器
    progressSpinner.succeed('All download tasks completed!');

    
    // 如果有失败的包，记录到文件并显示
    if (failedPackages.length > 0) {
      const failedLogPath = path.join(downloadDir, 'failed_packages.json');
      await fs.writeJson(failedLogPath, failedPackages, { spaces: 2 });
      console.warn(`\n⚠️  ${failedPackages.length} packages failed to download. Failed package details saved to: ${failedLogPath}`);
      
      // 在控制台显示失败的包信息
      console.warn('\nFailed packages:');
      failedPackages.forEach((pkg, index) => {
        console.warn(`${index + 1}. ${pkg.name}@${pkg.version}`);
        console.warn(`   URL: ${pkg.tarball}`);
        console.warn(`   Error: ${pkg.error}\n`);
      });
    } else {
      // console.log('\n✅ All packages downloaded successfully!');
    }
  } catch (error) {
    spinner.fail(`Error during download process: ${error.message}`);
    throw error;
  }
}

module.exports = { downloadPackages };