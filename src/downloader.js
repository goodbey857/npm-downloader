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
 * @param {number} index - 包的索引，用于标识下载任务。
 */
async function downloadPackage(pkg, downloadDir, index) {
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

    // 使用 got.stream 获取 Node.js Readable 流，配置请求选项以处理网络连接问题
    const downloadStream = got.stream(tarball, {
      // 设置超时和重试选项来处理网络连接问题
      timeout: {
        request: 60000, // 60秒请求超时
        socket: 15000,  // 15秒socket超时
      },
      retry: {
        limit: 3,       // 最多重试3次
      },
      // 配置连接池来处理并发连接
      http2: false,     // 禁用HTTP/2可能有助于稳定连接
      headers: {
        'User-Agent': 'npm-downloader/1.0.0', // 设置用户代理
      },
    });

    // 从响应流对象获取总大小
    downloadStream.on('response', (response) => {
        totalBytes = parseInt(response.headers['content-length'], 10) || 0;
    });

    const writeStream = fs.createWriteStream(filePath);

    // 监听数据传输
    downloadStream.on('data', (chunk) => {
      downloadedBytes += chunk.length;
    });

    // 使用 pipeline 将响应流写入文件
    await pipeline(downloadStream, writeStream);

  } catch (error) {
    console.error(`
Failed to download ${name}@${version}: ${error.message}, tarball URL: ${tarball}`); // 此处的换行在模板字符串中是安全的
    throw error;
  }
}

module.exports = { downloadPackage };