// src/downloader.js
const fs = require('fs-extra'); // 使用 fs-extra 以获得 ensureDir 等便捷方法
const path = require('path');
const { pipeline } = require('stream/promises'); // 使用 Node.js 内置的 pipeline 进行流操作
// const got = require('got'); // got v12+ 是 ESM-only, CJS require 会失败

// 动态导入 ESM 模块 got
let gotInstance;
async function getGot() {
  if (!gotInstance) {
    const gotModule = await import('got');
    gotInstance = gotModule.default;
  }
  return gotInstance;
}

/**
 * 下载单个包的 .tgz 文件。
 * @param {Object} pkg - 包信息对象，包含 name, version, tarball URL。
 * @param {string} downloadDir - 本地下载目录。
 * @param {Object} bar - cli-progress 的 SingleBar 实例。
 */
async function downloadPackage(pkg, downloadDir, bar) {
  const { name, version, tarball } = pkg;
  const fileName = `${name}-${version}.tgz`;
  // 构造本地文件路径，遵循 npm 包存储的常见结构
  const filePath = path.join(downloadDir, name, fileName);

  let totalBytes = 0;
  let downloadedBytes = 0;

  try {
    // 确保目标目录存在
    await fs.ensureDir(path.dirname(filePath));

    // 动态获取 got 实例
    const got = await getGot();

    // 使用 got.stream 获取 Node.js Readable 流
    const gotInstance = await getGot(); // 动态获取 got 实例
    const downloadStream = gotInstance.stream(tarball);

    // 从响应流对象获取总大小
    // 对于 stream，可能需要在 'response' 事件中获取 headers
    downloadStream.on('response', (response) => {
        totalBytes = parseInt(response.headers['content-length'], 10) || 0;
    });

    const writeStream = fs.createWriteStream(filePath);

    // 监听数据传输，更新进度
    downloadStream.on('data', (chunk) => {
      downloadedBytes += chunk.length;
      if (totalBytes > 0) {
        const percentage = Math.min(100, (downloadedBytes / totalBytes) * 100); // 防止超过100%
        bar.update(percentage, { package: `${name}@${version}`, transferred: `${(downloadedBytes / 1024 / 1024).toFixed(2)} MB / ${(totalBytes / 1024 / 1024).toFixed(2)} MB` });
      } else {
          bar.update(0, { package: `${name}@${version}`, transferred: `${(downloadedBytes / 1024 / 1024).toFixed(2)} MB / ? MB` });
      }
    });

    // 使用 pipeline 将响应流写入文件
    await pipeline(downloadStream, writeStream);

    // 下载完成后更新进度条
    if (totalBytes > 0) {
        bar.update(100, { package: `${name}@${version}`, transferred: `${(downloadedBytes / 1024 / 1024).toFixed(2)} MB / ${(totalBytes / 1024 / 1024).toFixed(2)} MB` });
    } else {
        bar.update(100, { package: `${name}@${version}`, transferred: `${(downloadedBytes / 1024 / 1024).toFixed(2)} MB / (Unknown Total) - Complete` });
    }

  } catch (error) {
    console.error(`
Failed to download ${name}@${version}: ${error.message}`); // 此处的换行在模板字符串中是安全的
    if (bar) {
        bar.update(0, { package: `${name}@${version}`, transferred: `Error: ${error.message}` });
    }
    throw error;
  }
}

module.exports = { downloadPackage };