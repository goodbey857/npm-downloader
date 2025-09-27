// src/consoleOutput.js
const cliProgress = require('cli-progress');

/**
 * 创建一个多栏进度条实例。
 * @returns {Object} cli-progress 的 MultiBar 实例。
 */
function createProgressBar() {
  const multibar = new cliProgress.MultiBar({
    format: ' {bar} | {package} | {percentage}% | {value}/{total} MB | {transferred}',
    barCompleteChar: '\u25A0', // 实心方块
    barIncompleteChar: '\u25A1', // 空心方块
    hideCursor: true, // 隐藏光标
  }, cliProgress.Presets.shades_grey);

  return multibar;
}

/**
 * 为单个下载任务创建一个进度条。
 * @param {Object} multibar - cli-progress 的 MultiBar 实例。
 * @param {string} packageName - 包名。
 * @param {string} packageVersion - 包版本。
 * @returns {Object} cli-progress 的 SingleBar 实例。
 */
function createSingleProgressBar(multibar, packageName, packageVersion) {
  const bar = multibar.create(100, 0, { package: `${packageName}@${packageVersion}`, transferred: '0.00 MB' });
  return bar;
}

module.exports = { createProgressBar, createSingleProgressBar };