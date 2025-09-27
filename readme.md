# npm-downloader
一个npm包离线下载工具，用于下载npm包到本地， 搭建内网npm私服

## 使用方法

1. 下载npm包及其依赖包到本地
```bash
npm install npm-downloader -g
npm-downloader download <package-name>@<version>
```
> version为可选参数，不指定则默认下载最新版本

2. 指定package.json文件下载npm包及其依赖包到本地
```bash
npm install npm-downloader -g
npm-downloader download -f <package.json>
```

3. 指定镜像源下载npm包及其依赖包到本地
```bash
npm install npm-downloader -g
npm-downloader download <package-name>@<version> -r <registry-url>
```

4. 仅生成package-lock.json文件，不下载npm包及其依赖包到本地
```bash
npm install npm-downloader -g
npm-downloader debug <package-name>@<version>
```

5. 从package.json解析并生成package-lock.json文件，不下载npm包及其依赖包到本地
```bash
npm install npm-downloader -g
npm-downloader debug -f <package.json>
```


> 默认下载到当前目录下的`npm-packages`文件夹中，可以通过`-d`参数指定下载目录



