// src/dependencyResolver.js
const Arborist = require('@npmcli/arborist');
const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * 解析给定包或 package.json 文件的依赖树。
 * @param {Object} options - 配置选项。
 * @param {string} [options.packageSpec] - 包规范 (例如 'lodash@^4.17.0')。
 * @param {string} [options.filePath] - package.json 文件路径。
 * @param {string} registryUrl - npm registry URL。
 * @returns {Promise<Array<{name: string, version: string}>>} - 依赖包列表。
 */
const cacheDependencies =  new Set()
async function resolveDependencies({ packageSpec, filePath, registryUrl, options}) {
  if (!packageSpec && !filePath) {
    throw new Error('Either packageSpec or filePath must be provided.');
  }

  // 如果是 packageSpec 模式，创建临时 package.json 并转换为 filePath 模式
  if (packageSpec && packageSpec.length > 0) {
    // 使用系统临时目录
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arborist-'));

    try {
      const manifest = { dependencies: {} };

      // 解析 packageSpec
      const parsedPackages = parsePackageSpec(packageSpec);
      // 处理包规范列表
      parsedPackages.forEach(({ name, version }) => {
        manifest.dependencies[name] = version;
      });

      // 写入临时 package.json
      const tempPackageJsonPath = path.join(tempDir, 'package.json');
      fs.writeFileSync(tempPackageJsonPath, JSON.stringify(manifest, null, 2));

      // 直接调用 filePath 模式的逻辑
      return await resolveDependenciesFromFile(tempPackageJsonPath, registryUrl, options);
    } catch (error) {
      throw new Error(`Failed to resolve dependencies for spec '${packageSpec}': ${error.message}`);
    } finally {
      // 清理临时目录
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    }
  }

  // 如果是 filePath 模式
  if (filePath) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File path ${filePath} does not exist.`);
    }

    return await resolveDependenciesFromFile(filePath, registryUrl, options);
  }

  throw new Error(`Invalid arguments provided.`);
}

/**
 * 从 package.json 文件解析依赖树
 * @param {string} filePath - package.json 文件路径
 * @param {string} registryUrl - npm registry URL
 * @returns {Promise<Array<{name: string, version: string}>>} - 依赖包列表
 */
async function resolveDependenciesFromFile(filePath, registryUrl, options) {
  try {
    // 使用文件所在目录作为 Arborist 的路径
    const dirPath = path.dirname(filePath);

    // 配置 Arborist
    const opts = {
      path: dirPath,
      registry: registryUrl,
      preferDedupe: true, // 尽可能去重依赖
      dryRun: true, // 不实际安装依赖
    };

    const arb = new Arborist(opts);

    // 构建依赖树
    let tree = await arb.buildIdealTree();

    // 收集所有依赖
    const dependencies = [];
    const otherPackages = [];
    const visitNode = (node) => {
      if (!node.isProjectRoot) {
        // 收集devDependencies
        if (options.dev && node.package?.devDependencies && Object.keys(node.package.devDependencies).length > 0) {
          const devDeps = Object.entries(node.package.devDependencies);
          devDeps.forEach(([name, version]) => {
            if(!cacheDependencies.has(`${name}@${version}`)){
              cacheDependencies.add(`${name}@${version}`);
              otherPackages.push({ name, version });
            }
          });
        }
        // 收集peerDependencies
        if (options.peer && node.package?.peerDependencies && Object.keys(node.package.peerDependencies).length > 0) {
          const peerDeps = Object.entries(node.package.peerDependencies);
          peerDeps.forEach(([name, version]) => {
            if(!cacheDependencies.has(`${name}@${version}`)){
              cacheDependencies.add(`${name}@${version}`);
              otherPackages.push({ name, version });
            }
          });
        }
        // 收集optionalDependencies
        if (options.optional && node.package?.optionalDependencies && Object.keys(node.package.optionalDependencies).length > 0) {
          const optionalDeps = Object.entries(node.package.optionalDependencies);
          optionalDeps.forEach(([name, version]) => {
            if(!cacheDependencies.has(`${name}@${version}`)){
              cacheDependencies.add(`${name}@${version}`);
              otherPackages.push({ name, version });
            }
          });
        }
        // 收集常规依赖
        dependencies.push({
          name: node.name,
          version: node.version,
          resolved: node.resolved
        });
        cacheDependencies.add(`${node.name}@${node.version}`);

      }

      for (const child of node.children.values()) {
        visitNode(child);
      }
    };

    // 从根节点的子节点开始遍历
    for (const child of tree.children.values()) {
      visitNode(child);
    }



    if (otherPackages.length > 0) {
      for(const pkg of otherPackages) {
        console.log(`Resolving peer dependency: ${pkg.name}@${pkg.version}`);
      }
      const peerDependencies = await resolveDependencies({ packageSpec: otherPackages, registryUrl, options});
      dependencies.push(...peerDependencies);
    }

    return dependencies;
  } catch (error) {
    throw new Error(`Failed to resolve dependencies for file '${filePath}': ${error.message}`);
  }
}

// 辅助函数：解析包规范列表
function parsePackageSpec(packageSpec) {

  // 如果输入是数组，递归处理每个元素
  if (Array.isArray(packageSpec)) {
    return packageSpec.map(spec => parsePackageSpec(spec));
  }
  if (typeof packageSpec !== 'string') {
    return packageSpec;
  }

  // 单个包规范的处理
  let packageName, packageVersion;

  if (packageSpec.startsWith('@')) {
    // 处理 scoped 包名
    const atIndex = packageSpec.lastIndexOf('@');
    if (atIndex > 1) {
      packageName = packageSpec.substring(0, atIndex);
      packageVersion = packageSpec.substring(atIndex + 1);
    } else {
      packageName = packageSpec;
      packageVersion = '*';
    }
  } else {
    // 处理普通包名
    const parts = packageSpec.split('@');
    if (parts.length > 1) {
      packageName = parts[0];
      packageVersion = parts.slice(1).join('@');
    } else {
      packageName = parts[0];
      packageVersion = '*';
    }
  }

  return { name: packageName, version: packageVersion };
}

module.exports = { resolveDependencies };