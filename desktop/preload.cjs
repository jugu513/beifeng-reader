/* 最小安全桥：渲染层与主进程隔离，只暴露只读的平台信息。
   页面功能全部走同源 /api/*，不依赖 Node 能力，因此这里不开放任何文件或进程接口。 */
'use strict';
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('beifengDesktop', Object.freeze({
  available: true,
  platform: process.platform,
  engine: 'electron',
}));
