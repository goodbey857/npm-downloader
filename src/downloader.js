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

  // 重试次数计数器
  let retries = 0;
  const maxRetries = 3;

  while (retries <= maxRetries) {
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
          limit: 0,       // 禁用 got 内置重试，我们自己实现重试逻辑
        },
        // 配置连接池来处理并发连接
        http2: false,     // 禁用HTTP/2可能有助于稳定连接
        headers: {
          'User-Agent': 'npm-downloader/1.0.0', // 设置用户代理
        },
      });

      const writeStream = fs.createWriteStream(filePath);

      // 使用 pipeline 将响应流写入文件
      await pipeline(downloadStream, writeStream);

      // 下载成功，返回成功信息
      return { success: true, name, version, tarball };
    } catch (error) {
      retries++;
      
      // 如果达到最大重试次数，记录失败信息并抛出错误
      if (retries > maxRetries) {
        console.error(`
          Failed to download ${name}@${version} after ${maxRetries} retries. URL: ${tarball}`);
        throw new Error(`Failed to download ${name}@${version}: ${error.message}, URL: ${tarball}`);
      }
      
      // 记录重试信息
      console.warn(`Retry ${retries}/${maxRetries} for ${name}@${version}. URL: ${tarball}`);
      
      // 等待一段时间再重试，增加延迟时间以减少服务器压力
      await new Promise(resolve => setTimeout(resolve, 1000 * retries));
    }
  }
}

module.exports = { downloadPackage };