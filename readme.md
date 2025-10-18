# npm-downloader
一个npm包离线下载工具，用于下载npm包到本地， 搭建内网npm私服

## 使用方法

1. 下载npm包及其依赖包到本地
```bash
npm install npm-downloader -g
npm-downloader <package-name>@<version>
```
> version为可选参数，不指定则默认下载最新版本

2. 指定package.json文件下载npm包及其依赖包到本地
```bash
npm install npm-downloader -g
npm-downloader -f <package.json>
```

3. 指定镜像源下载npm包及其依赖包到本地
```bash
npm install npm-downloader -g
npm-downloader <package-name>@<version> -r <registry-url>
```

> 默认下载到当前目录下的`npm-packages`文件夹中，可以通过`-d`参数指定下载目录



