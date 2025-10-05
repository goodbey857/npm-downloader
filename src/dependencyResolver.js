// src/dependencyResolver.js
const Arborist = require('@npmcli/arborist');
const fs = require('fs');
const path = require('path');

/**
 * 解析给定包或 package.json 文件的依赖树。
 * @param {Object} options - 配置选项。
 * @param {string} [options.packageSpec] - 包规范 (例如 'lodash@^4.17.0')。
 * @param {string} [options.filePath] - package.json 文件路径。
 * @param {string} registryUrl - npm registry URL。
 * @returns {Promise<Array<{name: string, version: string}>>} - 依赖包列表。
 */
async function resolveDependencies({ packageSpec, filePath, registryUrl }) {
  if (!packageSpec && !filePath) {
    throw new Error('Either packageSpec or filePath must be provided.');
  }

  // --- 修改逻辑 ---
  // 如果是 filePath 模式，先解析 package.json，然后对每个依赖递归调用 resolveDependencies
  if (filePath && fs.existsSync(filePath)) {
    const packageJsonContent = fs.readFileSync(filePath, 'utf8');
    const packageJson = JSON.parse(packageJsonContent);
    const allDeps = [];

    // 遍历 package.json 中的 dependencies devDependencies peerDependencies optionalDependencies 并递归解析
    // const dependencies = packageJson.dependencies || {};
    const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies, ...packageJson.peerDependencies, ...packageJson.optionalDependencies };

    for (const [name, versionRange] of Object.entries(dependencies)) {
        // 构造包规范并递归解析
        const spec = `${name}@${versionRange}`;
        const nestedDeps = await resolveDependencies({ packageSpec: spec, registryUrl });
        allDeps.push(...nestedDeps);
    }

    // 过滤重复项（虽然 Arborist 通常能很好处理）
    const uniqueDeps = allDeps.filter((dep, index, self) =>
      index === self.findIndex(d => d.name === dep.name && d.version === dep.version)
    );
    
    return uniqueDeps;
  }
  // --- end 修改逻辑 ---

  // 原有的 packageSpec 逻辑
  if (packageSpec) {
    const tempDir = path.join(process.cwd(), 'tmp_arborist');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    try {
      const manifest = { dependencies: {} };
      // 解析 packageSpec
      // 修复：处理 scoped packages (如 @scope/package@version)
      let packageName, packageVersion;
      if (packageSpec.startsWith('@')) {
        // 处理 scoped 包名，格式可能是 @scope/name 或 @scope/name@version
        const atIndex = packageSpec.lastIndexOf('@');
        if (atIndex > 1) { // 确保 @ 不在开头位置
          packageName = packageSpec.substring(0, atIndex);
          packageVersion = packageSpec.substring(atIndex + 1);
        } else {
          // 没有版本号，如 @scope/name
          packageName = packageSpec;
          packageVersion = '*'; // 默认获取 latest
        }
      } else {
        // 处理普通包名，格式可能是 name@version 或 name
        const parts = packageSpec.split('@');
        if (parts.length > 1) {
          packageName = parts[0];
          packageVersion = parts.slice(1).join('@'); // 保留可能包含 @ 的版本号 (e.g., user/pkg@tag)
        } else {
          packageName = parts[0];
          packageVersion = '*'; // 默认获取 latest
        }
      }
      manifest.dependencies[packageName] = packageVersion;

      // 写入临时 package.json
      fs.writeFileSync(path.join(tempDir, 'package.json'), JSON.stringify(manifest, null, 2));

      // 配置 Arborist
      const opts = {
        path: tempDir,
        registry: registryUrl,
        // 根据需要可能配置更多选项，例如是否包含 devDependencies
        include: ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']
      };

      const arb = new Arborist(opts);
      console.log(`Debug: About to build ideal tree for manifest:`, manifest); // 调试信息
      // 使用 buildIdealTree 来构建理想状态的依赖树，不依赖实际的 node_modules
      const idealTree = await arb.buildIdealTree();
      console.log(`Debug: Ideal tree root name: ${idealTree.name}, isProjectRoot: ${idealTree.isProjectRoot}`); // 调试信息
      console.log(`Debug: Ideal tree children count: ${idealTree.children.size}`); // 调试信息
      if(idealTree.children.size > 0) {
          console.log(`Debug: First child name: ${[...idealTree.children.values()][0].name}`); // 调试信息
      }

      const dependencies = [];
      // 递归遍历树以收集所有节点
      const visitNode = (node) => {
        // 注意：顶级的 idealTree (tmp_arborist) 是 isProjectRoot, 我们要跳过它
        // 我们的依赖是 idealTree.children, 所以递归访问 children 就好
        // 如果一个节点不是 isProjectRoot, 那么它就是一个依赖包
        if (!node.isProjectRoot) {
            console.log(`Debug: Visiting dependency node: ${node.name}@${node.version}`); // 调试信息
            dependencies.push({
              name: node.name,
              version: node.version,
              resolved: node.resolved // 包含解析后的具体版本或 URL (对于 git 包等)
            });
        }

        // 递归访问当前节点的所有子依赖
        for (const child of node.children.values()) {
          visitNode(child);
        }
      };

      // 从 idealTree 的 children 开始遍历，即从直接依赖开始
      for (const child of idealTree.children.values()) {
        visitNode(child);
      }

      console.log(`Debug: Final dependencies list:`, dependencies); // 调试信息
      return dependencies;
    } catch (error) {
      throw new Error(`Failed to resolve dependencies for spec '${packageSpec}': ${error.message}`);
    } finally {
      // 清理临时目录 (注意: 在生产环境中，可能需要更安全的临时目录管理)
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    }
  }

  throw new Error(`File path ${filePath} does not exist.`);
}

module.exports = { resolveDependencies };