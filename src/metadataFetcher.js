// src/metadataFetcher.js
const fetch = require('make-fetch-happen'); // 使用 make-fetch-happen 以获得更健壮的 HTTP 客户端
const semver = require('semver'); // 引入 semver 用于版本范围解析

/**
 * 从 registry 获取包的元数据，提取 .tgz 下载链接。
 * @param {Array<{name: string, version: string}>} dependencies - 依赖包列表。
 * @param {string} registryUrl - npm registry URL。
 * @returns {Promise<Array<{name: string, version: string, tarball: string}>>} - 包含下载链接的列表。
 */
async function fetchMetadata(dependencies, registryUrl) {
  const results = [];

  for (const dep of dependencies) {
    const { name, version } = dep;
    let fullVersion = version;

    // 检查版本是否是需要解析的范围或标签
    const needsResolution = version === 'latest' ||
                            semver.validRange(version) !== null || // 检查是否为有效范围 (e.g., ^1.0.0, ~1.0.1)
                            /^[0-9]+/.test(version); // 粗略检查是否以数字开头，可能包含范围操作符

    if (needsResolution) {
      try {
        const packageInfoUrl = `${registryUrl}${encodeURIComponent(name)}`;
        const response = await fetch(packageInfoUrl);
        if (!response.ok) {
          throw new Error(`Failed to fetch package info for ${name}: ${response.statusText}`);
        }
        const packageInfo = await response.json();

        if (version === 'latest') {
            fullVersion = packageInfo['dist-tags'].latest;
        } else if (semver.validRange(version)) {
            const range = semver.validRange(version);
            const allVersions = Object.keys(packageInfo.versions);
            fullVersion = semver.maxSatisfying(allVersions, range);
            if (!fullVersion) {
                throw new Error(`No version satisfies range ${version} for package ${name}`);
            }
        } else {
            // 如果版本不是 'latest' 也不是有效范围，但以数字开头，可能是指定版本但格式不标准，尝试直接获取
            // 这里可以加入更复杂的逻辑，但暂时假设它是一个具体版本号
            // 或者再次尝试用 semver.coerce 强制转换
            const coercedVersion = semver.coerce(version);
            if (coercedVersion && packageInfo.versions[coercedVersion.version]) {
                fullVersion = coercedVersion.version;
            } else {
                // 如果强制转换也失败，或者版本不在列表中，尝试原版本号 (可能 registry 支持)
                 if (!packageInfo.versions[version]) {
                     console.warn(`Version ${version} for package ${name} not found in registry, attempting direct fetch...`);
                     fullVersion = version; // 继续尝试，但可能失败
                 }
            }
        }

        if (!fullVersion) {
            console.warn(`Could not determine exact version for ${name}@${version}, skipping.`);
            continue;
        }
      } catch (error) {
        console.warn(`Could not resolve exact version for ${name}@${version}, skipping. Error: ${error.message}`);
        continue; // 跳过无法解析的包
      }
    }

    try {
      const metadataUrl = `${registryUrl}${encodeURIComponent(name)}/${fullVersion}`;
      const response = await fetch(metadataUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch metadata for ${name}@${fullVersion}: ${response.statusText}`);
      }
      const metadata = await response.json();

      if (metadata && metadata.dist && metadata.dist.tarball) {
        results.push({
          name: metadata.name,
          version: metadata.version,
          tarball: metadata.dist.tarball,
          integrity: metadata.dist.integrity, // 可选：用于校验
          shasum: metadata.dist.shasum      // 可选：用于校验
        });
      } else {
        console.warn(`No tarball found for ${name}@${fullVersion}`);
      }
    } catch (error) {
      console.warn(`Could not fetch metadata for ${name}@${fullVersion}, skipping. Error: ${error.message}`);
      continue; // 跳过获取元数据失败的包
    }
  }

  return results;
}

module.exports = { fetchMetadata };