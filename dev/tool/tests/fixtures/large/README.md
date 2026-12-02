# 超大样本

不落 50MB 实体到仓库。用下面命令现场生成：

```bash
python3 -c "s=open('../normal/01-utf8.txt',encoding='utf-8').read();open('50mb.txt','w',encoding='utf-8').write(s*(50*1024*1024//len(s.encode('utf-8'))+1))"
```

验收：50MB TXT 走 Worker 分章（BF.smart.chapters），UI 不冻结、有进度；128MB 上限内。
