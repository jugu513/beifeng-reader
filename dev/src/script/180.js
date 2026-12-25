/* === BF.agent END === */

BF.boot = {
  /* 自包含离线包的数据恢复：包内 HTML 带着 window.__BF_SELFPKG__，
     本地没有任何数据时把它写回 localStorage/IDB，之后一切照常。
     刻意做成「一次性导入」而不是常驻兜底——用户之后正常用浏览器存储，
     不该每次启动都被包里的旧数据覆盖。 */
  restoreSelfPkg() {
    const p = window.__BF_SELFPKG__;
    if (!p || p.version !== 1) return false;
    try {
      const existing = BF.store.lsGetArray(BF.store.K.BOOKS_META, []);
      if (existing && existing.length) {
        BF.log.info('已有本地书籍，跳过离线包导入（不清空现有数据）');
        return false;
      }
      if ((p.books || []).some(function (b) { return b && b.img; })) {
        throw new Error('离线包包含图片书，但当前离线包格式不保存图片，已停止恢复');
      }
      let _lsFail = 0;
      for (const k in (p.store || {})) { if (BF.store.lsSet(k, p.store[k]) !== true) _lsFail++; }
      /* 正文走 IDB（与 library.getChapterText 的读法一致） */
      const put = (async function () {
        for (const bid in (p.chapters || {})) {
          const list = p.chapters[bid] || [];
          const recs = [];
          for (let i = 0; i < list.length; i++) {
            if (!list[i]) continue;
            recs.push({ id: bid + '_' + i, bookId: bid, idx: i, content: await BF.lz.compress(list[i]) });
          }
          if (recs.length) await BF.store.idbPutAll(BF.store.K.CHAPTERS, recs);
        }
        for (const bid in (p.titles || {})) {
          await BF.store.idbPutAll(BF.store.K.CHAPTER_TITLES, [{ id: bid, bookId: bid, titles: p.titles[bid] || [] }]);
        }
      })();
      window.__BF_SELFPKG_RESTORE__ = put;
      put.then(function () {
        BF.log.info('离线包数据已导入：' + (p.books || []).length + ' 本书');
        var _msg = '离线包数据已就绪（' + (p.books || []).length + ' 本书）· 数据来源：自包含离线包，新增内容不会写回 zip';
        if (_lsFail) BF.noti && BF.noti.warn(_msg + '；但有 ' + _lsFail + ' 项配置没写进去（存储空间不足）');
        else BF.noti && BF.noti.success(_msg);
        try { BF.app.renderHome(); BF.app.renderBookshelf(); } catch (e) { BF.err.report('render.afterOfflineImport', e); }
      }).catch(function (e) {
        BF.err.report('selfpkg.restore', e);
        BF.noti && BF.noti.error('离线包正文导入未完成：' + ((e && e.message) || '未知错误') + '，可改用备份恢复');
      });
      BF.log.info('离线包：已写入本地存储，' + (p.books || []).length + ' 本书' + (_lsFail ? '（失败 ' + _lsFail + ' 项）' : ''));
      return true;
    } catch (e) {
      BF.err.report('selfpkg.restore', e);
      try { BF.noti && BF.noti.error('离线包恢复失败：' + ((e && e.message) || '未知错误')); } catch (e2) {}
      return false;
    }
  },
  run() {
    BF.err.hook();
    BF.boot.restoreSelfPkg();
    BF.settings.load();
    /* 主题事件启动期兜底监听：
       BF.theme.apply() 在 _enter（含 modules.start → reader.core 注册 THEME 监听）之前执行，
       启动早期那次 emit 无监听就会每次冷启动刷一条「bus.emit 无监听：theme/changed」warn。
       在 apply 之前注册一个幂等兜底监听（不做样式重绘，只消费事件消除告警）：
       reader.core 就绪后真正消费仍走 reader.core 的监听，两者不冲突。 */
    try {
      BF.bus.on(BF.EVENTS.THEME, function () { /* 启动期兜底消费，避免无监听告警 */ });
    } catch (e) {}
    /* 启动期断言 —— DEFAULTS 与 settings.get 差集。load() 已把缺省键补齐，
       此处若仍有缺失说明 load 被绕过或 DEFAULTS 新增键未同步，直接告警留痕。 */
    try {
      const _d = BF.settings.DEFAULTS || {};
      const _cur = BF.settings.all ? BF.settings.all() : {};
      const _missing = Object.keys(_d).filter(function (k) { return _cur[k] === undefined; });
      if (_missing.length) BF.log.warn('设置缺省键缺失：' + _missing.join(', ') + '（load 未补齐，检查 DEFAULTS 同步）');
    } catch (e) { BF.err.report('selfcheck.settingsDefaults', e); }
    /* 存储键一致性断言。
       K 表与调用方若对同一个键名大小写漂移（如 'autobackups' vs 'AUTOBACKUPS'），
       _snapshot 就排除不掉备份自身（体积超线性膨胀打爆配额），
       并连带 clearCache 清不掉、顶栏数据状态永远认为无备份 —— 表现多处、
       根因一个字符。断言把这类漂移挡在启动期，而不是等到配额耗尽才发现。 */
    try {
      const _k = BF.store.K || {};
      const _dup = {};
      for (const _name in _k) {
        const _v = _k[_name];
        if (typeof _v !== 'string' || !_v) continue;
        if (Object.prototype.hasOwnProperty.call(_dup, _v) && _dup[_v] !== _name) {
          BF.log.warn('存储键重复：K.' + _name + ' 与 K.' + _dup[_v] + ' 同为 "' + _v + '"（大小写漂移会导致读写错位）');
        } else _dup[_v] = _name;
      }
      /* 局部存储中若同时存在大小写两种形态的自动备份键，提示用户可用旧数据仍在但需重新生成 */
      try {
        const _upper = BF.store.PREFIX + 'AUTOBACKUPS';
        if (typeof localStorage !== 'undefined' && localStorage.getItem(_upper) != null) {
          BF.log.warn('检测到旧键名自动备份（bf_AUTOBACKUPS）。历史版本的备份会因键名统一而不可见，' +
            '如需找回可在运维台导出备份后重新导入；新备份自本次起正常生效。');
          /* 这条只在「用户以为备份丢了」时出现：只进日志等于没人看得见。每次会话提示一次。 */
          let _told = false;
          try { _told = sessionStorage.getItem('bf_oldkeys_told') === '1'; } catch (_) {}
          if (!_told) {
            try { sessionStorage.setItem('bf_oldkeys_told', '1'); } catch (_) {}
            BF.noti && BF.noti.warn('检测到旧版本备份键：历史备份暂不可见，可在运维台导入备份后恢复；新备份不受影响');
          }
        }
      } catch (_) { /* 存储被禁用时读不到旧键，仅跳过这一项提示 */ }
    } catch (e) { BF.err.report('selfcheck.keyDup', e); }
    /* 关键能力自检：这些函数一旦不存在，其调用点会静默失效或抛 TypeError。
       「写了但没接上」（声明在、零调用点）是这类单文件应用
       的真实失效模式，启动期逐项核对成本极低。 */
    try {
      const _must = [
        ['store.mutate', BF.store && BF.store.mutate, 'books_meta 原子读改写'],
        ['store.clearSelState', BF.reader && BF.reader.clearSelState, '选区状态跨章清理'],
        ['reader.applyHighlights', BF.reader && BF.reader.applyHighlights, '划线重绘'],
        ['stats._flush', BF.stats && BF.stats._flush, '阅读时长落盘'],
        ['bk._apply', BF.bk && BF.bk._apply, '备份恢复'],
        ['hub.register', BF.hub && BF.hub.register, '中枢注册'],
        ['hub.invoke', BF.hub && BF.hub.invoke, '中枢调度'],
        ['hub.adoptCommands', BF.hub && BF.hub.adoptCommands, '命令收编'],
        ['lang.transform', BF.lang && BF.lang.transform, '类型声明转换'],
        ['store.ssGet', BF.store && BF.store.ssGet, '会话级存储'],
      ];
      const _absent = _must.filter(function (x) { return typeof x[1] !== 'function'; });
      if (_absent.length) {
        /* 架构断言失败进错误通道（错误面板
           + 用户通知，按 ctx 节流），不阻断启动——
           失败用户可见，又不因误报卡死
           （BF.log.warn 只进日志，用户不可见）。 */
        BF.err.report('boot.must:absent', '关键能力缺失：' + _absent.map(function (x) { return x[0] + '（' + x[2] + '）'; }).join('、'));
      }
    } catch (e) { BF.err.report('boot.assert:absent', e); }
    /* SYNC_REMOTE 必须至少一个订阅者：广播集合宣称 12 类而接收侧零订阅时，
       「跨标签同步」只发不收且启动无感知——「承诺写在注释里、线没接上」族。
       订阅器在 BF.sync 模块加载时注册，不依赖 heal.run 与本断言的先后顺序。 */
    try {
      if (BF.bus && BF.bus.listenerCount && BF.bus.listenerCount(BF.EVENTS.SYNC_REMOTE) < 1) {
        BF.err.report('boot.must:sync', 'SYNC_REMOTE 零订阅：跨标签同步只发不收（BF.sync 统一订阅器未注册）');
      }
    } catch (e) { BF.err.report('boot.assert:sync', e); }
    /* 三条架构断言：拦住「承诺写在注释里、线没接上」族——
       ① 关键 API 至少一个调用点；② 防线在所有入口都接线；
       ③ 敏感键清单一致。启动期逐项核对，成本极低。
       断言失败走 BF.err.report：进错误面板
       + 用户通知通道，不阻断启动——「拦住」语义
       据此与实现一致（用户可见 + 启动不卡死）。 */
    /* 主脚本文本只扫一次：断言①与②共用这一份。本文件恰只有一个内联 script，
       各自扫一遍就是两次 querySelectorAll('script') 读回整段 1.7MB textContent。 */
    const _src = (function () {
      const ss = document.querySelectorAll('script');
      for (let i = 0; i < ss.length; i++) {
        const t = ss[i].textContent || '';
        if (t.indexOf('BF.cfi = (function') >= 0 || t.indexOf('BF.boot = {') >= 0) return t;
      }
      return '';
    })();
    try {
      /* ① 关键 API 至少一个调用点（静态）。主脚本为内联 <script>，
         取其文本搜调用点——「写了但没接上」（声明在、调用点为零）
         是这类项目的真实失效模式。 */
      if (_src) {
        const _apis = ['BF.cfi.locate', 'BF.cfi.offsetToLoc', 'BF.cfi.locToOffset', 'BF.cfi.locOfRange',
          'BF.cfi.makeLoc', 'BF.cfi.fixLegacyLoc', 'BF.cfi.buildMergedParts', 'BF.cfi.restoreMergedCoord',
          'BF.exportBlob', 'BF.download', 'BF.reader.applyStyles', 'BF.reader.applyHighlights'];
        const _noCall = _apis.filter(function (a) { return _src.indexOf(a + '(') < 0; });
        if (_noCall.length) BF.err.report('boot.must:api', '关键 API 无调用点：' + _noCall.join('、') + '（声明未接线）');
      }
    } catch (e) { BF.err.report('boot.assert:api', e); }
    try {
      /* ② 防线在所有入口都接线：命令执行器与全局事件委托是两大用户入口，
         执行器必须统一 try/catch + BF.err.report（run 裸抛会冒泡成
         unhandledrejection，防线接不上）。命令执行器运行时 toString
         取证；事件委托为静态源码取证（委托处理器不向外暴露）。 */
      const _runSrc = String(BF.commands && BF.commands.run);
      const _gaps = [];
      if (_runSrc.indexOf('try') < 0 || _runSrc.indexOf('BF.err') < 0) _gaps.push('命令执行器');
      if (_src.indexOf('delegate.click:') < 0 || _src.indexOf('delegate.change:') < 0) _gaps.push('全局事件委托');
      if (_gaps.length) BF.err.report('boot.must:entry', '防线未接入口：' + _gaps.join('、') + '（入口处理器无统一错误通道）');
    } catch (e) { BF.err.report('boot.assert:entry', e); }
    try {
      /* ③ 敏感键清单一致：隐私键若在 store/bk/settings 各写一份，
         就会漂移（8 键/7 键/5 键对不齐；键名大小写漂移曾打爆配额）。
         断言：① bk.PRIV_KEYS 与 store 真源键集双向
         一致（防漂移）；② 真源覆盖备份剥离核心键（aiApiKey/
         mimoApiKey/pinHash/pinSalt——缺任一，备份/导出剥离会
         明文泄露对应密钥）。settings 保留清单（aiProvider 等）
         语义不同（schema 归一化保留，非剥离对象），不纳入本断言。 */
      const _pk = BF.store && BF.store.PRIV_KEYS;
      if (_pk) {
        const _core = ['aiApiKey', 'mimoApiKey', 'pinHash', 'pinSalt'];
        const _miss = _core.filter(function (k) { return !_pk.has(k); });
        if (_miss.length) BF.err.report('boot.must:privkey', '敏感键真源缺核心键：' + _miss.join('、') + '（备份/导出剥离会明文泄露）');
        if (BF.bk && BF.bk.PRIV_KEYS) {
          const _bkSet = BF.bk.PRIV_KEYS instanceof Set ? BF.bk.PRIV_KEYS : new Set(BF.bk.PRIV_KEYS);
          const _drift = [];
          _pk.forEach(function (k) { if (!_bkSet.has(k)) _drift.push(k); });
          _bkSet.forEach(function (k) { if (!_pk.has(k)) _drift.push(k); });
          if (_drift.length) BF.err.report('boot.must:privkey-drift', 'bk.PRIV_KEYS 与 store 真源漂移：' + _drift.join('、'));
        }
      }
    } catch (e) { BF.err.report('boot.assert:privkey', e); }
    try {
      /* ④ 页面骨架同层：全部 .page 容器必须是同一个父节点的直接子级。
         少一个 </div> 时，解析器会把后面的页面全接成它的孩子——若那个容器
         默认 display:none，切过去就是整页空白，而用户只当"程序卡了一下"。
         这类错位只存在于渲染树上：node --check 看语法、CSS 配平看样式块，
         两者都不会发现 HTML 骨架少了一行。 */
      const _pg = [].slice.call(document.querySelectorAll('.page[id^="page-"]'));
      const _par = {};
      _pg.forEach(function (p) {
        const q = p.parentElement;
        _par[q ? (q.id ? '#' + q.id : q.tagName) : '(游离)'] = 1;
      });
      const _layers = Object.keys(_par);
      if (_pg.length > 1 && _layers.length !== 1) {
        BF.err.report('boot.must:pageTree', '页面容器分了 ' + _layers.length + ' 层（' + _layers.join(' / ') +
          '）：HTML 骨架有 div 没闭合，被吞进去的页面切过去只会是空白页');
      }
    } catch (e) { BF.err.report('boot.assert:pageTree', e); }
    /* 数据 schema 版本 + 显式迁移链：
       迁移器按版本号注册（MIGRATIONS[from] = fn），启动时从本地版本逐级升到当前，
       每级迁移是幂等的（可重复执行不破坏数据），迁移前自动触发一次备份快照。 */
    try {
      const _SCHEMA = 6;
      const _sk = 'schema_version';
      const _prev = BF.store.lsGet(_sk, null);
      const MIGRATIONS = {
        /* 2 → 3：标注统一模型。旧划线/书签无 loc 字段，
           由 applyHighlights 的「渲染即迁移」按需补（打开章时）。此处无需全量扫描——
           全量迁移代价高（要遍历每本书每章取正文），且渲染即迁移天然按需、幂等。 */
        2: function () { BF.log.info('迁移 v2→v3：标注统一模型（loc 字段按需补，渲染即迁移）'); },
        /* 3 → 4：`book.enc` 一身两职要拆开。它既存编码名（UTF-8/GB18030…）又存来源标签
           （clipboard/url），而 URL 通道要做编码嗅探就必须写真实编码名 —— 两个维度挤在
           一个字段里，判重的来源限定与「存疑」判定就会互相读错。
           旧记录里那两个标签迁进 src，enc 置空（旧记录确实没测编码，不假装有）。 */
        3: function () {
          const arr = BF.store.lsGetArray(BF.store.K.BOOKS_META, []) || [];
          let n = 0;
          arr.forEach(function (b) {
            if (!b || b.src) return;
            if (b.enc === 'clipboard' || b.enc === 'url') { b.src = b.enc; b.enc = ''; }
            else b.src = 'file';
            n++;
          });
          if (n) BF.store.lsSet(BF.store.K.BOOKS_META, arr);
          BF.log.info('迁移 v3→v4：拆出书籍来源字段 src（改写 ' + n + ' 条）');
        },
        /* 4 → 5：书架分组（Collection）。两张新表首次读到 null 时按空结构处理，
           这里只把键落成空值 + 自检一次历史残留，幂等、不动任何既有数据。 */
        4: function () {
          if (BF.store.lsGet(BF.store.K.SHELF_GROUPS, null) == null) BF.store.lsSet(BF.store.K.SHELF_GROUPS, []);
          if (BF.store.lsGet(BF.store.K.SHELF_ITEMS, null) == null) BF.store.lsSet(BF.store.K.SHELF_ITEMS, {});
          const a = BF.store.lsGetArray(BF.store.K.SHELF_GROUPS, []);
          BF.log.info('迁移 v4→v5：书架分组表就位（已有 ' + (Array.isArray(a) ? a.length : 0) + ' 个分组）');
        },
        /* 5 → 6：清掉 settings 的 IDB 旧镜像。它过去按 UGC 整键复制过，
           而这份配置里装着密钥载体与 PIN 哈希——副本不在「恢复默认 / 改密钥 /
           备份剥离」任何一条删除路径上，留着就是删不掉的明文第二落点。
           幂等：这一次没删成（IDB 异常）下次启动再删。 */
        5: async function () {
          try {
            await BF.store.idbKeyDelete(BF.store.K.SETTINGS);
            BF.log.info('迁移 v5→v6：settings 的 IDB 旧镜像已清除（密钥回到只落 localStorage 一处）');
            return true;
          } catch (e) { BF.err.report('migrate.v6.settings', e); return false; }   /* false = 本次未完成，版本不前移 */
        },
      };
      if (_prev !== _SCHEMA) {
        /* 逐级迁移：同步迁移器立即执行（books_meta 等改写必须在本轮渲染之前完成）；
           异步迁移器返回 Promise，此时暂停同步链，等它落定后再升版本号并继续。
           原实现不看返回值就把版本写成 _SCHEMA：v5→v6 的 IDB 清理一旦失败，
           下次启动版本已到顶、永远不会重试，与上面「这次没删成下次再删」的承诺相反。 */
        /* 降级保护：本机 schema 比当前文件更新（用过新版后回退旧文件）时，
           迁移循环一次不跑，但结尾会无条件把版本写回 _SCHEMA —— 版本被静默改小，
           下次启动 _prev===_SCHEMA 跳过迁移，新版本的数据结构永久不兼容。
           此处保留高版本、不写回，也不尝试用旧迁移器处理更新的数据。 */
        if (_prev != null && _prev > _SCHEMA) {
          BF.log.warn('数据 schema：本机 v' + _prev + ' 高于当前程序 v' + _SCHEMA + '，保留高版本不降级（请用匹配的新版程序打开）');
        } else {
        const start = (_prev == null) ? 2 : _prev;   /* 首次初始化视为已到 v2（旧代数据形态） */
        const _done = function (from) {
          for (let v = from; v < _SCHEMA; v++) {
            try {
              if (!MIGRATIONS[v]) { BF.log.warn('迁移 v' + v + '→v' + (v + 1) + '：无迁移器，跳过（旧数据兼容读取）'); continue; }
              const r = MIGRATIONS[v]();
              if (r === false) { BF.log.warn('迁移 v' + v + '→v' + (v + 1) + '：本次未完成，版本停在 v' + v + '（下次启动重试）'); return; }
              if (r && typeof r.then === 'function') {
                r.then(function (_ok) {
                  if (_ok === false) { BF.log.warn('迁移 v' + v + '→v' + (v + 1) + '：本次未完成，版本停在 v' + v + '（下次启动重试）'); return; }
                  BF.log.info('迁移 v' + v + '→v' + (v + 1) + ' 完成');
                  _done(v + 1);
                }, function (e) { BF.err.report('migrate:' + v, e); });
                return;
              }
              BF.log.info('迁移 v' + v + '→v' + (v + 1) + ' 完成');
            } catch (e) {
              /* 同步迁移器抛错同样算「本次未完成」，必须停在这里：
                 继续往下跑并最终写 _SCHEMA，等于把失败的这一级永久跳过，
                 下次启动再也不会重试（与上面 false / 异步失败同一口径）。 */
              BF.err.report('migrate:' + v, e);
              BF.log.warn('迁移 v' + v + '→v' + (v + 1) + '：抛出异常，版本停在 v' + v + '（下次启动重试）');
              return;
            }
          }
          BF.store.lsSet(_sk, _SCHEMA);
          BF.log.info('数据 schema：' + (_prev == null ? '首次初始化' : 'v' + _prev + ' → v' + _SCHEMA) + '（迁移链执行完毕）');
        };
        _done(start);
        }
      }
    } catch (e) { BF.err.report('boot.migrate', e); }
    /* 双前缀键迁移：'bf_reading_state' / 'bf_schema_version' 这类整名传进
       lsSet/lsGet 时，叠加 PREFIX('bf_') 后落盘为 bf_bf_reading_state / bf_bf_schema_version。
       此处一次性把这类存档搬到正确键名并删除旧键；只搬一次（新键已存在则跳过，避免覆盖新数据）。 */
    try {
      const _mig = [
        { old: 'bf_reading_state', new: 'reading_state', label: '阅读进度' },
        { old: 'bf_schema_version', new: 'schema_version', label: '数据 schema 版本' },
      ];
      for (let i = 0; i < _mig.length; i++) {
        const m = _mig[i];
        const _oldVal = BF.store.lsGet(m.old, null);
        if (_oldVal !== null && BF.store.lsGet(m.new, null) === null) {
          BF.store.lsSet(m.new, _oldVal);
          BF.store.lsRemove(m.old);
          BF.log.info('双前缀键迁移：' + m.label + ' ' + m.old + ' → ' + m.new);
        } else if (_oldVal !== null) {
          BF.store.lsRemove(m.old);   /* 新键已有数据，旧键作废删除 */
          BF.log.info('双前缀键迁移：' + m.label + ' 旧键 ' + m.old + ' 已清理（新键已有数据）');
        }
      }
    } catch (e) { BF.err.report('key.migrate.doublePrefix', e); }
    BF.theme.apply();
    /* PIN 门禁：若已锁定，先解锁再进入；否则直接初始化 */
    const _enter = () => {
      /* 启动链路最外层兜底：_enter 内任一步未被内部兜住的同步错误，
         会让页面停在「有骨架、按钮没反应」的半初始化状态，
         且用户看不到任何提示。这里包一层：失败时给可见提示 + 运维台入口。 */
      try {
      if (BF.trace) BF.trace.start();
      BF.modules.start();
      if (BF.trace) BF.trace.mark('扩展启动');
      /* 中枢收编历史命令：必须放在 modules.start() 之后 —— 增强层模块在 install
         里注册的命令（如 book.notesExport）此时才存在，早一步会漏收。
         收编后这些命令才受能力判定约束；未被规则覆盖的会列入 skipped 并在日志留痕。 */
      try {
        if (BF.hub && BF.hub.adoptCommands) {
          const _ad = BF.hub.adoptCommands();
          BF.log && BF.log.info('命令表同步：' + _ad.ok + ' 项' + (_ad.skipped.length ? '，未归类 ' + _ad.skipped.length + ' 项：' + _ad.skipped.join(', ') : ''));
        }
      } catch (e) { BF.err.report('boot.adoptCommands', e); }
      if (BF.trace) BF.trace.mark('命令收编');
      BF.app.renderHome();
      /* 曲径（实验界面）：绑定 + 驿道首绘；开启时应用直接落在曲径。 */
      try { BF.qj.init(); } catch (e) { BF.err.report('qj.init', e); }
      if (BF.qj.isOn()) { try { BF.app.go('home'); } catch (e) { BF.err.report('qj.boot', e); } }
      if (BF.trace) BF.trace.mark('首页渲染');
      /* 默认激活页是书架（page-bookshelf 静态 active），必须同步渲染书架，
         否则 books-grid 空、导入卡不出现（不能只 renderHome） */
      /* 启动读回书架视图模式（grid/list），F5 后不回退到默认网格 */
      try { BF.appState.viewMode = BF.settings.get('shelfViewMode') || 'grid'; } catch (e) {}
      /* 启动渲染顶栏固定项（设置「书架」节圈选的菜单快捷按钮） */
      try { BF.uiMenu.renderPins(); } catch (e) { BF.err.report('uiMenu.renderPins', e); }
      BF.app.renderBookshelf();
      BF.library.refreshTagFilter();
      /* 自绘下拉：接管常驻DOM 里的静态 select（书架排序 / 标签筛选 / TTS 语速）。
         设置面板与便签面板是动态渲染的，各自在自己的渲染处调用 scan。 */
      try { BF.app.sel.scan(document); } catch (e) { BF.err.report('sel.scan:boot', e); }
      if (BF.trace) BF.trace.mark('控件接管');
      BF.heal.run();
      if (BF.trace) BF.trace.mark('数据自愈');
      BF.bk.startAuto();
      /* 跨标签同步单通道统一走 BF.sync（heal.run 里 start，模块加载时即注册
         SYNC_REMOTE 统一订阅器）——此处不需要重复 init 与转发。 */
      /* 设置/书架变化 → 工作区同步调度 */
      BF.bus.on(BF.EVENTS.SETTINGS, function () { try { if (BF.enh.ws && BF.enh.ws.schedule) BF.enh.ws.schedule(); } catch (e) {} });
      BF.bus.on(BF.EVENTS.BOOKSHELF, function () { try { if (BF.enh.ws && BF.enh.ws.schedule) BF.enh.ws.schedule(); } catch (e) {} });
      /* idb:up/down 与 state:change 的消费方在总线模块之后就挂好了（见 BF.log 之后一段），
         这里不再重复订阅：两处都挂 = 每次上下线刷两条日志。 */
      BF.perf.start();
      BF.enh.opfs.snapshot().then(function (r) { if (r.ok) BF.log.info('OPFS 快照已保存'); });
      /* 工作区同步：启动时尝试恢复远端数据，
         开启 wsSync 时恢复成功后重渲染。
         会话恢复（打开上次的书）延迟到 ws.restore 完成后再执行，
         避免 ws 异步重渲染覆盖刚恢复的阅读页（时序竞态）。 */
      let _wsRestored = Promise.resolve(false);
      try {
        if (BF.enh.ws && BF.enh.ws.enabled()) {
          _wsRestored = BF.enh.ws.restore().then(function (ok) {
            if (ok) { BF.log.info('工作区数据已恢复'); try { BF.app.renderHome(); BF.app.renderBookshelf(); } catch (e) { BF.err.report('render.afterWsRestore', e); } }
            return ok;
          }).catch(function (e) { BF.err.report('ws.restore', e); return false; });
        }
      } catch (e) { BF.err.report('boot.wsRestoreSetup', e); }
      if (BF.trace) BF.trace.mark('运行时');
      /* 顶栏常驻状态（番茄钟 chip + 通知角标）。放在 bindHotkeys 之前：
         两者都只是挂 DOM 与订阅事件，越早挂上，用户越早看到角标。 */
      BF.topStatus.mount();
      /* 保存失败提示条随顶栏一起挂载 */
      if (BF.topStatus.mountSaveFail) { try { BF.topStatus.mountSaveFail(); } catch (e) {} }
      BF.topStatus.bind();
      /* 首启引导：DOM 与顶栏挂好后再判断并显示，确保 bar 元素已存在 */
      try { BF.app.maybeOnboard(); } catch (e) { BF.err.report('boot.onboard', e); }
      /* 22:00 未达成提醒（一次性定时器，见 scheduleNightlyCheck） */
      try { if (BF.goal && BF.goal.scheduleNightlyCheck) BF.goal.scheduleNightlyCheck(); } catch (e) { BF.err.report('boot.nightcheck', e); }
      BF.enh.bindHotkeys();
      BF.hotkeys.bind('nav.theme', 'n', function () { BF.theme.cycle(); });
      /* DSL 终端全局热键（Ctrl+Shift+J，Mac ⌘+Shift+J） */
      BF.hotkeys.bind('tools.dsl', 'ctrl+shift+j', function () { BF.dslUI.toggle(); });
      BF.hotkeys.bind('nav.home', 'ctrl+shift+h', function () { BF.app.go('home'); });
      BF.hotkeys.bind('nav.bookshelf', 'ctrl+shift+b', function () { BF.app.go('bookshelf'); });
      BF.hotkeys.bind('import.file', 'ctrl+o', function () { BF.library.pickAndImport(); });
      BF.hotkeys.bind('find.inpage', 'ctrl+f', function () { BF.findInPage.open(); });
      BF.hotkeys.bind('find.all', 'ctrl+shift+f', function () { if (BF.appState.currentBookId) BF.reader.openDrawer('search'); });
      BF.hotkeys.bind('read.bookmark', 'ctrl+d', function () { if (BF.appState.currentPage === 'reader' && BF.appState.currentBookId) BF.reader.addBookmark(); });
      BF.hotkeys.bind('read.continue', 'ctrl+shift+r', function () { BF.app.continueRead(); });
      BF.hotkeys.bind('tts.toggle', 'ctrl+space', function () { if (BF.appState.currentPage === 'reader') BF.tts.toggle(); });
      BF.hotkeys.bind('nav.back', 'alt+left', function (e) { if (BF.appState.currentPage === 'reader') { e.preventDefault(); BF.nav && BF.nav.back(); } });
      BF.hotkeys.bind('nav.forward', 'alt+right', function (e) { if (BF.appState.currentPage === 'reader') { e.preventDefault(); BF.nav && BF.nav.forward(); } });
      BF.hotkeys.bind('read.microread', 'ctrl+shift+m', function () { if (BF.appState.currentPage === 'reader') BF.reader.toggleMicroread(); });
      /* macOS 别名：Ctrl+O / Ctrl+F 在 Safari、Chrome 里被浏览器或系统占用，
         为每条 Ctrl 组合再挂一份 Cmd 版（Mac 用户按 ⌘ 即可）；非 Mac 上按 Cmd 不会误触发 */
      [
        ['nav.home.mac', 'meta+shift+h', function () { BF.app.go('home'); }],
        ['nav.bookshelf.mac', 'meta+shift+b', function () { BF.app.go('bookshelf'); }],
        ['import.file.mac', 'meta+o', function () { BF.library.pickAndImport(); }],
        ['find.inpage.mac', 'meta+f', function () { BF.findInPage.open(); }],
        ['find.all.mac', 'meta+shift+f', function () { if (BF.appState.currentBookId) BF.reader.openDrawer('search'); }],
        ['read.bookmark.mac', 'meta+d', function () { if (BF.appState.currentPage === 'reader' && BF.appState.currentBookId) BF.reader.addBookmark(); }],
        ['read.continue.mac', 'meta+shift+r', function () { BF.app.continueRead(); }],
        ['tts.toggle.mac', 'meta+space', function () { if (BF.appState.currentPage === 'reader') BF.tts.toggle(); }],
        ['read.microread.mac', 'meta+shift+m', function () { if (BF.appState.currentPage === 'reader') BF.reader.toggleMicroread(); }],
      ].forEach(function (h) { BF.hotkeys.bind(h[0], h[1], h[2]); });
      /* DSL 终端 Mac 别名（⌘+Shift+J） */
      BF.hotkeys.bind('tools.dsl.mac', 'meta+shift+j', function () { BF.dslUI.toggle(); });
      if (BF.trace) BF.trace.mark('快捷键');
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          /* 专注模式优先退出：Esc 先离开沉浸态，再按一次才退微读（两层沉浸不一次全退）。 */
          const mrRoot = document.getElementById('mr-root');
          if (mrRoot && mrRoot.classList.contains('mr-focus') && BF.mr.setFocus) { BF.mr.setFocus(false); return; }
          const rp = document.getElementById('page-reader');
          if (rp && rp.classList.contains('microread')) { BF.reader.exitMicroread(); return; }
          /* 这里不点名任何面板：栈里只有它们自己——escTop 按栈顶关，
             close() 从 meta 拿到正确的 cls，一个入口、一份真相。 */
          /* 浮层栈兜底——运维台/基地/帮助/DSL 终端/便签/AI 中心等
             所有走 BF.sheet 的浮层都能用 Esc 关闭（栈顶优先）。 */
          if (BF.sheet.escTop()) return;
        }
      });
      BF.log.info('北风启动完成 v' + BF.version);
      /* 会话恢复（默认开，静默打开上次阅读的书，无记录则停留书架）。
         等 ws.restore 完成后再开书，串行化避免竞态。
         曲径开启时不恢复——启动落点是曲径，续读走曲径「今」站的继续卡。 */
      try {
        if (BF.settings.get('sessionRestore') !== false && !(BF.qj && BF.qj.isOn && BF.qj.isOn())) {
          const _lb = BF.store.lsGet(BF.store.K.LAST_BOOK, null);
          if (_lb) {
            /* 自包含离线包刚把书籍元数据同步写入、正文章节还在异步入库；
               不等它落定就开书，会读到「章节缺失」——用户看到导入失败，
               而实际上几毫秒后数据就齐了。 */
            const _put = window.__BF_SELFPKG_RESTORE__;
            const _pkgReady = (_put && typeof _put.then === 'function') ? Promise.resolve(_put).catch(function () {}) : null;
            Promise.resolve(_wsRestored).then(function () { return _pkgReady; })
              .then(function () { BF.app.openBook(_lb); })
              .catch(function (e) { BF.err.report('session.restore.open', e); });
          }
        }
      } catch (e) { BF.err.report('session.restore', e); }
      /* 再次回到时的落地页：会话恢复会开书时不抢屏；曲径有各自落点，也不覆盖。
         与上面的恢复判断读同一组条件，只读、不写。 */
      try {
        const _rpExp = !(BF.qj && BF.qj.isOn && BF.qj.isOn());
        const _rpRestore = _rpExp && BF.settings.get('sessionRestore') !== false && !!BF.store.lsGet(BF.store.K.LAST_BOOK, null);
        if (!_rpRestore && _rpExp && BF.settings.get('returnPage') === 'home') BF.app.go('home');
      } catch (e) { BF.err.report('session.returnPage', e); }
      if (BF.trace) BF.trace.mark('完成');
      } catch (e) {
        BF.err.report('boot.enter', e);
        BF.log.error('启动流程异常：' + (e && e.message || e));
        /* 可见提示：带「打开运维台」出口，不再停在半初始化静默状态 */
        try {
          BF.noti.error('启动过程中出现问题：' + ((e && e.message) || '未知错误'), {
            action: { label: '打开运维台', run: function () { BF.diag && BF.diag.open(); } },
            duration: 0,
          });
        } catch (e2) { BF.err.report('boot.enter.noti', e2); }
      }
    };
    if (BF.ai.store.pinLocked()) {
      BF.settingsUI.pinGate(function () { _enter(); });
    } else {
      _enter();
    }
  },
};
/* 灰阶侧栏接线：事件委托 → BF.commands 总线；data-bwcmd 全部是既有命令 id，
   侧栏不承载任何新业务。当前项只由 aria-current 承载，不再另起类名。 */
document.addEventListener('click', function (e) {
  /* 黑白模式常驻退出：强影响模式必须强可逆，不藏在设置第三层。
     走与开关同一处 settings.set + theme.apply，避免两套关法漂移。 */
  var ex = e.target.closest && e.target.closest('#bw-nav [data-bw-exit]');
  if (ex) {
    try {
      BF.settings.set('bwMode', false);
      if (BF.theme && BF.theme.apply) BF.theme.apply();
      BF.noti.success('已回到标准界面');
    } catch (err) { BF.err.report('bw.exit', err); }
    return;
  }
  var b = e.target.closest && e.target.closest('#bw-nav [data-bwcmd]');
  if (!b) return;
  var items = document.querySelectorAll('#bw-nav button');
  for (var i = 0; i < items.length; i++) items[i].removeAttribute('aria-current');
  b.setAttribute('aria-current', 'true');
  try { BF.commands.run(b.getAttribute('data-bwcmd')); } catch (err) {}
});
function _hideSplash(){ var s=document.getElementById('boot-splash'); if(!s) return; s.classList.add('hide'); setTimeout(function(){ try{s.remove();}catch(e){} }, 420); }
function _startBoot(){
  try { document.querySelectorAll('button:not([type])').forEach(function (b) { b.setAttribute('type', 'button'); }); } catch (e) {}  /* 无 type 的按钮包进 form 会误提交，统一补 type=button */
  try { if (BF.shell && BF.shell.init) BF.shell.init(); } catch (e) { /* 骨架初始化失败不阻断启动 */ }
  try { if (BF.notesTab && BF.notesTab.bind) BF.notesTab.bind(); } catch (e) {}
  try { if (BF.mineTab && BF.mineTab.bind) BF.mineTab.bind(); } catch (e) {}
  try { BF.boot.run(); } catch (e) { try { BF.err.report('boot.start', e); } catch (_) {} }   /* boot 异常不阻断遮罩收起，但必须留痕：否则表现为「有骨架、按钮没反应」且无任何提示 */
  /* P0 目录镜像：探测本地数据服务 → 空库恢复 / 首启迁移 / 常态同步 / file:// 降级明示。
     异步且不阻塞遮罩收起；失败只留痕，不影响阅读器正常启动。 */
  try { if (BF.disk && BF.disk.boot) BF.disk.boot(); } catch (e) { try { BF.err.report('disk.boot', e); } catch (_) {} }
  _hideSplash();
}
/* 先让浏览器把启动遮罩 paint 出来，再跑重同步 boot：两次 rAF 后执行 */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function(){ requestAnimationFrame(function(){ requestAnimationFrame(_startBoot); }); });
} else {
  requestAnimationFrame(function(){ requestAnimationFrame(_startBoot); });
}
/* 兜底：即使 boot 异常未走到 _hideSplash，6s 后也强制收起启动遮罩 */
setTimeout(function(){ var s=document.getElementById('boot-splash'); if(s && !s.classList.contains('hide')){ s.classList.add('hide'); setTimeout(function(){ try{s.remove();}catch(e){} }, 420);} }, 6000);

/* ================= 目录镜像 BF.disk（P0 数据落地）=================
   有本地数据服务时（启动 bat 拉起的那个），把浏览器里的书/进度/笔记/设置
   整份快照镜像到服务的数据根目录（绿色版 = <包目录>/data/），实现：
     · 清浏览器缓存后数据仍在——下次启动浏览器空库时从目录快照恢复；
     · 老数据升级不丢——首次在有服务的环境打开，自动把浏览器数据推到目录；
     · 目录可整体拷走/备份/迁移到新版绿色包同位置。
   为什么不在 245 处同步存储调用上直接改异步：单文件架构里 lsGet/lsSet 是同步热路径，
   改成 fetch 会撕裂整个程序。这里采用「运行时以浏览器为真源 + 变更防抖镜像到目录 +
   空库启动恢复」的实务方案，达成任务书的全部验收点，且不碰同步存储契约。

   静默恢复只在「服务可用 + 目录有有效快照 + 浏览器完全空库」时触发；
   复用 BF.bk.applySilent（保留校验和/形状校验/回滚/渲染，只跳交互确认）。
   file:// 或在线版探测不到服务 → mode=browser，界面明示数据只在浏览器里。 */
BF.disk = (function () {
  const KEY = 'snapshot';                 /* 目录里的整包快照文件名：data/snapshot.json */
  const DEBOUNCE = 1500;                  /* 变更防抖（ms） */
  const PERIODIC = 30000;                 /* 定期兜底同步间隔（ms） */
  let mode = 'unknown';                   /* unknown | dir | browser */
  let bootInfo = null;                        /* /api/boot 回执 {dataDir, source, keys, ...} */
  let timer = null, lastHash = null, syncing = false, booted = false;
  let dirEtag = null;   /* 上次从目录读到的快照版本（P2 多标签乐观并发）：push 带 If-Match，冲突出声不静默覆盖 */
  let stat = { pushes: 0, pulls: 0, lastAt: 0, lastError: null, migrated: 0, conflicts: 0 };

  function available() { return mode === 'dir'; }
  function status() {
    return {
      mode: mode, dataDir: bootInfo && bootInfo.dataDir || null,
      source: bootInfo && bootInfo.source || null,
      pushes: stat.pushes, pulls: stat.pulls, lastAt: stat.lastAt,
      lastError: stat.lastError, migrated: stat.migrated, conflicts: stat.conflicts,
      label: mode === 'dir' ? '数据目录' : mode === 'browser' ? '浏览器存储' : '检测中',
    };
  }
  function _http(path, opts) {
    const o = Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opts || {});
    return fetch(path, o);
  }
  /* 浏览器是否完全空库：无书、无章节正文。二者皆空才允许自动恢复，
     避免拿目录快照覆盖用户正在用的数据（静默失败清单里的头号事故）。 */
  function _browserEmpty() {
    try {
      const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []);
      if (books && books.length) return false;
    } catch (e) { BF.err.report('disk.browserEmpty', e); return false; }   /* 读失败 = 不能断定空，保守不动；留痕，不静默 */
    return true;
  }
  async function _dirHasSnapshot() {
    if (!bootInfo || !Array.isArray(bootInfo.keys)) {
      try {
        const r = await _http('/api/data/');
        const j = await r.json();
        bootInfo = bootInfo || {}; bootInfo.keys = (j && j.keys) || [];
      } catch (e) { BF.err.report('disk.dirList', e); return false; }
    }
    return bootInfo.keys.indexOf(KEY) >= 0;
  }
  function _hash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36);
  }
  /* 生成整包快照 JSON（含密钥：目录是本机的，不脱敏；对外导出才脱敏）。 */
  async function _makeSnapshot() {
    const bk = await BF.bk.snapshotObject(true);
    bk.type = 'mirror';
    bk.by = 'disk';
    return JSON.stringify(bk);
  }
  /* 把浏览器快照推到目录。force=跳过 hash 比较（迁移/手动时用）。 */
  async function push(force) {
    if (mode !== 'dir' || syncing) return { ok: false, reason: 'unavailable' };
    syncing = true;
    try {
      const text = await _makeSnapshot();
      const hash = _hash(text);
      if (!force && hash === lastHash) return { ok: true, skipped: true };
      const headers = { 'content-type': 'application/json' };
      /* P2 多标签并发：带上上次读到的版本做乐观并发校验。若期间另一个标签页
         已写过目录快照，服务端回 409 —— 此时绝不静默覆盖对方数据，出声并给出口。 */
      if (dirEtag) headers['If-Match'] = dirEtag;
      const r = await _http('/api/data/' + KEY, { method: 'PUT', body: text, headers: headers });
      const j = await r.json().catch(function () { return {}; });
      if (r.status === 409 || (j && j.error === 'conflict')) {
        stat.conflicts++; stat.lastError = '目录快照被另一个标签页更新';
        BF.err.report('disk.conflict', new Error('目录快照版本冲突，已保留对方数据'));
        try {
          BF.noti.warn('另一个标签页刚更新了数据目录，本次改动没有覆盖它（避免丢数据）。请只在一个标签页里阅读，或刷新后再操作。',
            { action: { label: '知道了', run: function () {} } });
        } catch (e) {}
        if (j && j.etag) dirEtag = j.etag;
        return { ok: false, reason: 'conflict' };
      }
      if (!r.ok || !j.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
      if (j && j.etag) dirEtag = j.etag;
      lastHash = hash; stat.pushes++; stat.lastAt = Date.now(); stat.lastError = null;
      return { ok: true };
    } catch (e) {
      stat.lastError = String(e && e.message || e);
      BF.err.report('disk.push', e);
      return { ok: false, error: stat.lastError };
    } finally { syncing = false; }
  }
  function schedulePush() {
    if (mode !== 'dir') return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; push(false); }, DEBOUNCE);
  }
  /* 从目录快照静默恢复到浏览器。只在浏览器空库时由 boot() 调用。 */
  async function _pull() {
    const _t0 = Date.now();
    try {
      const r = await _http('/api/data/' + KEY);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      try { dirEtag = r.headers.get('etag') || dirEtag; } catch (e) {}
      const text = await r.text();
      const bk = JSON.parse(text);
      if (!bk || !bk.data) throw new Error('快照格式不对');
      /* 迁移前快照：把空库现状（其实为空）写一份到目录 backups 键，
         万一恢复中断，用户仍可从备份链找回；这一步失败不阻断恢复。 */
      try {
        const cur = await _makeSnapshot();
        await _http('/api/data/pre_migrate_backup', { method: 'PUT', body: cur, headers: { 'content-type': 'application/json' } });
      } catch (e) { BF.err.report('disk.presnap', e); }
      const ok = await BF.bk.applySilent(bk);
      if (ok === false) throw new Error('快照恢复未通过完整性校验');
      /* 把快照开始后用户动过的设置补回。用「写时留的值」而不是恢复前读值：
         恢复可能先于用户这次 set 落盘，先读只能读到旧值。 */
      let _kn = [];
      try {
        const _ds = BF.settings._dirtyState ? BF.settings._dirtyState() : { at: {}, val: {} };
        _kn = Object.keys(_ds.val).filter(function (k) { return _ds.at[k] > _t0; });
        if (_kn.length) {
          BF.settings._setApplying(true);
          for (const k of _kn) BF.settings.set(k, _ds.val[k]);
        }
      } catch (e) { BF.err.report('disk.pull.keep', e); }
      finally { try { BF.settings._setApplying(false); } catch (e) { BF.log && BF.log.warn('恢复后复位写标记失败：' + (e && e.message || e)); } }
      if (_kn.length) BF.log && BF.log.info('已保留启动期间修改的 ' + _kn.length + ' 项设置');
      stat.pulls++; stat.lastAt = Date.now(); stat.lastError = null;
      lastHash = _hash(text);
      const n = (bk.data && bk.data.books_meta && bk.data.books_meta.length) || 0;
      BF.noti.success('已从数据目录恢复 ' + n + ' 本书（清缓存后数据仍在）');
      try { BF.app.renderHome(); BF.app.renderBookshelf(); } catch (e) {}
      return { ok: true, books: n };
    } catch (e) {
      stat.lastError = String(e && e.message || e);
      BF.err.report('disk.pull', e);
      BF.noti.error('从数据目录恢复失败：' + stat.lastError + '（浏览器数据未做改动）');
      return { ok: false, error: stat.lastError };
    }
  }
  /* 启动：探测服务 → 决定 pull / migrate / 常态镜像 / 浏览器降级。 */
  async function boot() {
    if (booted) return; booted = true;
    const proto = (location && location.protocol) || '';
    if (proto !== 'http:' && proto !== 'https:') {
      mode = 'browser';
      _noticeBrowser();
      return;
    }
    try {
      const r = await _http('/api/boot');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j || !j.ok || j.mode !== 'dir') throw new Error('服务未启用数据 API');
      bootInfo = j; mode = 'dir';
      dirEtag = j.snapshotEtag || null;
      BF.log.info('数据目录已就绪：' + j.dataDir + '（来源 ' + j.source + '）');
      /* 绿色版开箱即用：数据服务本身带同源代理（/?to=），页面从它发出 AI 请求
         没有跨域问题。启动器环境下若用户没填过转发地址、也没主动清空过，就自动
         指向同源地址。aiProxyAuto 记住「这是自动填的」：用户手动清空后不再回填，
         尊重其选择；用户填过自己的地址则绝不覆盖。file:// 或在线版探测不到数据
         服务，这里不执行，行为不变。 */
      try {
        if (!(BF.settings.get('aiProxyBase') || '') && BF.settings.get('aiProxyAuto') !== 'off' && location && location.origin) {
          BF.settings.set('aiProxyBase', location.origin);
          BF.settings.set('aiProxyAuto', 'on');
          /* 传输档同步设为 proxy：auto 档首次不预先探测、默认先直连，而讯飞直连必被
             CORS 拦，会出现「第一次问书失败、第二次才成功」。同源代理对任何服务商都
             可用，直接走它既避开首败、又省去每次直连试探。用户可在设置里改回 auto。 */
          if (BF.settings.get('aiTransport') === 'auto') BF.settings.set('aiTransport', 'proxy');
          BF.log.info('已自动接入本机同源代理（' + location.origin + '）：AI 开箱即用，可在设置 → AI 服务改回');
        }
      } catch (e) { BF.log.warn('自动代理配置失败：' + (e && e.message || e)); }
      const has = await _dirHasSnapshot();
      const empty = _browserEmpty();
      if (has && empty) {
        /* 清缓存后重启：浏览器空、目录有 → 恢复 */
        const res = await _pull();
        if (res.ok) _wire();
      } else if (!has && !empty) {
        /* 首启迁移：浏览器有数据、目录空 → 推一份，结果可见 */
        const res = await push(true);
        if (res.ok) {
          const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []) || [];
          stat.migrated = books.length;
          BF.noti.success('已把 ' + books.length + ' 本书和笔记迁移到数据目录（以后清缓存也不丢）');
        } else {
          BF.noti.warn('首次迁移到数据目录失败：' + (res.error || '未知错误') + '（浏览器里的数据仍在）');
        }
        _wire();
      } else {
        /* 两边都有或都空：常态镜像，以浏览器为运行时真源 */
        _wire();
      }
    } catch (e) {
      mode = 'browser';
      BF.err.report('disk.probe', e);
      _noticeBrowser();
    }
  }
  function _wire() {
    if (mode !== 'dir') return;
    const evs = [BF.EVENTS.BOOK_ADDED, BF.EVENTS.BOOK_DELETED, BF.EVENTS.ANNOTATION,
      BF.EVENTS.READING_STATE, BF.EVENTS.PROGRESS, BF.EVENTS.SETTINGS,
      BF.EVENTS.IMPORT_DONE, BF.EVENTS.EXPORT_DONE];
    evs.forEach(function (ev) {
      try { BF.bus.on(ev, schedulePush); } catch (e) {}
    });
    /* 定期兜底：事件可能漏发（如直接 lsSet 的低层写入），30s 比较一次 hash */
    setInterval(function () { if (mode === 'dir') push(false); }, PERIODIC);
    /* 离开页面前尽量 flush 一次（best-effort，不保证浏览器放行 fetch） */
    try {
      window.addEventListener('pagehide', function () {
        if (timer) { clearTimeout(timer); timer = null; }
        if (mode === 'dir') { try { push(true); } catch (e) {} }
      });
    } catch (e) {}
  }
  function _noticeBrowser() {
    /* file:// / 在线版：数据只在浏览器。一次可见提示 + 带「知道了」出口，不反复弹。 */
    try {
      BF.noti.info('当前数据存在浏览器里，清理缓存会丢失；用「启动北风.bat」打开可存入数据目录', {
        action: { label: '知道了', run: function () {} },
      });
    } catch (e) { BF.log.warn('数据未落目录：当前不是本地服务模式'); }
  }
  /* 供工作台/设置面板调用：把当前浏览器数据立即镜像到目录。 */
  function syncNow() {
    if (mode !== 'dir') return Promise.resolve({ ok: false, reason: '当前非数据目录模式' });
    return push(true);
  }
  return { boot: boot, push: push, syncNow: syncNow, status: status, available: available, KEY: KEY };
})();

/* === BF.ctl · 本机服务控制台（强化版绿色包）============================
   浏览器里的 HTML 受沙箱限制，不能直接启停外部进程。这里通过同源守护服务的
   /api/ctl/* 接口，让页面能指挥转发器、查看服务状态、打开数据目录。
   只在守护服务模式（BF.disk.available()）下工作；file:// / 在线版优雅降级，
   面板如实显示「当前不是本地服务模式」，不谎报能力。
   鉴权：令牌从 /api/boot 的 guard.ctlToken 读（同源页面才能拿到），随请求带 X-BF-Token。 */
BF.ctl = (function () {
  let _token = null, _status = null, _busy = false, _exited = false;

  function available() {
    try { return !!(BF.disk && BF.disk.available && BF.disk.available()); } catch (e) { return false; }
  }
  function _url(p) {
    let o = 'http://127.0.0.1';
    try { o = location.origin || o; } catch (e) {}
    return o + p;
  }
  /* 带超时的取 JSON：守护服务半死不活时，别让控制台按钮无限转圈。
     AbortController 是浏览器原生能力，file:// / 在线版也可用。 */
  async function _fetchJson(p, opts, timeoutMs) {
    const ms = timeoutMs || 6000;
    let ctrl = null, tid = null;
    try {
      if (typeof AbortController === 'function') {
        ctrl = new AbortController();
        tid = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, ms);
      }
      const o = Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opts || {});
      if (ctrl) o.signal = ctrl.signal;
      const r = await fetch(_url(p), o);
      let j = null; try { j = await r.json(); } catch (e) {}
      return { data: j && typeof j === 'object' ? j : null, status: r.status, ok: r.ok };
    } catch (e) {
      const aborted = e && (e.name === 'AbortError');
      return { data: null, status: 0, ok: false, error: aborted ? ('请求超时（' + (ms / 1000) + ' 秒，本机服务可能卡住或未运行）') : ((e && e.message) || '请求失败') };
    } finally {
      if (tid) clearTimeout(tid);
    }
  }
  let _noCtl = false;   /* 引擎在 /api/boot 明确不带 guard：不承载控制面（PowerShell 兜底引擎） */
  async function _tokenOf() {
    if (_token) return _token;
    const r = await _fetchJson('/api/boot', null, 5000);
    const j = r.data;
    const t = j && j.guard && j.guard.ctlToken;
    if (t) { _token = t; _noCtl = false; }
    else if (r.ok && j && j.ok && !j.guard) _noCtl = true;
    return t || null;
  }
  async function _call(p, opts) {
    const t = await _tokenOf();
    if (!t) return { ok: false, error: _noCtl
      ? '当前本机引擎不支持控制台（PowerShell 兜底引擎不承载 /api/ctl）。请改用「一键启动北风.bat」的默认 Node/Python 引擎启动。'
      : '拿不到本地控制令牌（本机服务可能未运行或已退出）' };
    const o = Object.assign({ headers: { 'X-BF-Token': t } }, opts || {});
    if (o.headers && opts && opts.body) o.headers['content-type'] = 'application/json';
    const r = await _fetchJson(p, o, 6000);
    if (r.data) return r.data;
    return { ok: false, status: r.status, error: r.error || ('请求失败（HTTP ' + r.status + '）') };
  }
  async function refresh() {
    _exited = false;   // 手动刷新 = 重新读真实状态，撤销「已退出」标记
    if (!available()) { _status = null; return _status; }
    _status = await _call('/api/ctl/status');
    return _status;
  }
  function status() { return _status; }
  async function setProxy(on) {
    if (_busy) return { ok: false, error: '操作进行中' };
    _busy = true;
    try { return await _call('/api/ctl/proxy', { method: 'POST', body: JSON.stringify({ enabled: !!on }) }); }
    finally { _busy = false; }
  }
  async function openFolder() { return await _call('/api/ctl/open-folder'); }
  async function quit() { return await _call('/api/ctl/quit', { method: 'POST', body: '{}' }); }
  /* 隔空传书：把轻读包 HTML / 笔记 JSON 交给本机服务起一个临时只读局域网页，
     返回 URL（含随机 token，15 分钟过期），页面据此画二维码。 */
  async function transfer(payload) { return await _call('/api/ctl/transfer', { method: 'POST', body: JSON.stringify(payload || {}) }); }

  /* ---- 面板 ---- */
  function render() {
    const on = available();
    const s = _status;
    /* 面板在 BF.disk.boot 完成后才被用户打开，而 init() 里的 refresh 跑在脚本解析期
       （那时 disk 还没 boot、available() 为 false，直接返回 null）。所以这里补一次
       懒刷新：可用却没状态时拉一遍，拿到后原地重绘，避免面板永远停在「读取中…」。 */
    if (on && !s) { try { refresh().then(function () { setTimeout(rerender, 0); }); } catch (e) {} }
    const proxyOn = !!(s && s.proxy && s.proxy.enabled);
    const lines = [];
    lines.push('<div class="settings-section"><h4 class="u-title-14" >本机服务</h4>');
    if (!on) {
      lines.push('<div class="pane-hint">当前不是本地服务模式（直接用浏览器打开 HTML 或在线版）。' +
        '用「一键启动北风.bat」打开即可启用本机服务：自动起 http、打开网页、开启转发器，并可在这里控制它们。</div>');
      lines.push('</div>');
      return lines.join('');
    }
    lines.push('<div class="pane-hint">强化版绿色包自带运行时与本机服务：启动时已自动拉起 http、打开网页、开启转发器。这里可查看状态并控制它们。</div>');
    lines.push('<div class="bf-ctl-grid" style="display:grid;grid-template-columns:120px 1fr;gap:6px 10px;align-items:center;padding:10px 0;font-size:12px">' +
      '<span class="bf-sp-dim">服务状态</span><span data-ctl-svc>' + (s && s.ok ? '运行中 · v' + (s.version || 1) + (s.uptime != null ? ' · 已运行 ' + s.uptime + ' 秒' : '') : '读取中…') + '</span>' +
      '<span class="bf-sp-dim">数据目录</span><span data-ctl-dir>' + BF.dom.esc(s && s.dataDir || '—') + '</span>' +
      '<span class="bf-sp-dim">转发器</span><span data-ctl-proxy>' + (s && s.proxy ? (proxyOn ? '已开启 · 已转发 ' + s.proxy.calls + ' 次' : '已关闭') : '—') + '</span>' +
      '</div>');
    lines.push('<div style="display:flex;gap:8px;padding:4px 0 10px;flex-wrap:wrap">' +
      '<button class="btn btn-sm" data-ctl-refresh>刷新状态</button>' +
      '<button class="btn btn-sm" data-ctl-proxy-toggle>' + (proxyOn ? '关闭转发器' : '开启转发器') + '</button>' +
      '<button class="btn btn-sm" data-ctl-open-folder>打开数据目录</button>' +
      '<button class="btn btn-sm danger" data-ctl-quit>退出本机服务</button>' +
      '</div>');
    lines.push('<div class="bf-set-hint" data-ctl-msg>提示：AI 走本机同源转发器；可在本页关闭，关闭后再调用会明确报错而不是静默失败。</div>');
    lines.push('</div>');
    return lines.join('');
  }

  /* ---- 事件：由 180 段自己的委托接管（data-ctl-*），避免动 141 的通用委托 ---- */
  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target;
      if (!t || !t.closest) return;
      const msg = function (text) { const el = document.querySelector('[data-ctl-msg]'); if (el) el.textContent = text; };
      if (t.closest('[data-ctl-refresh]')) {
        refresh().then(function () { rerender(); }); return;
      }
      if (t.closest('[data-ctl-proxy-toggle]')) {
        const cur = !!(status() && status().proxy && status().proxy.enabled);
        setProxy(!cur).then(function (r) {
          msg(r.ok ? ('转发器已' + (!cur ? '开启' : '关闭')) : ('操作失败：' + (r.error || '未知')));
          refresh().then(function () { rerender(); });
        }); return;
      }
      if (t.closest('[data-ctl-open-folder]')) {
        openFolder().then(function (r) { msg(r.ok ? r.msg : ('打开失败：' + (r.msg || r.error || '未知'))); }); return;
      }
      if (t.closest('[data-ctl-quit]')) {
        const doQuit = function () { quit().then(function (r) {
          if (r.ok) { _status = { ok: false, proxy: { enabled: false, calls: 0 } }; _exited = true; msg('本机服务已退出，重新运行「一键启动北风.bat」可再次启动'); rerender(); }
          else msg('退出失败：' + (r.error || '未知'));
        }); };
        try {
          if (BF.ask && BF.ask.confirm) {
            Promise.resolve(BF.ask.confirm({ title: '退出本机服务', body: '退出后网页不能再读写数据目录与转发器，需重新运行「一键启动北风.bat」。', confirmText: '退出', danger: 2, op: 'guard.quit' }))
              .then(function (yes) { if (yes) doQuit(); });
          } else doQuit();
        } catch (e) { doQuit(); }
        return;
      }
    });
  }
  function rerender() {
    try { BF.settingsUI.refresh && BF.settingsUI.refresh(); } catch (e) {}
    /* 就地更新，避免整面板重建丢滚动位置 */
    const s = _status;
    const svc = document.querySelector('[data-ctl-svc]');
    const dir = document.querySelector('[data-ctl-dir]');
    const px = document.querySelector('[data-ctl-proxy]');
    const btn = document.querySelector('[data-ctl-proxy-toggle]');
    if (svc && s) svc.textContent = s.ok ? ('运行中 · v' + (s.version || 1) + (s.uptime != null ? ' · 已运行 ' + s.uptime + ' 秒' : '')) : (_exited ? '已退出（服务已停止）' : '状态读取失败');
    if (dir && s) dir.textContent = s.dataDir || '—';
    if (px && s && s.proxy) px.textContent = s.proxy.enabled ? ('已开启 · 已转发 ' + s.proxy.calls + ' 次') : '已关闭';
    if (btn && s && s.proxy) btn.textContent = s.proxy.enabled ? '关闭转发器' : '开启转发器';
  }
  function init() {
    wire();
    if (available()) refresh().then(function () { rerender(); });
  }
  try { init(); } catch (e) {}
  return { available: available, status: status, refresh: refresh, setProxy: setProxy, openFolder: openFolder, quit: quit, transfer: transfer, render: render };
})();

/* 注册到设置面板（order 5.5：AI 服务之后、数据之前）。 */
try { BF.settingsUI.register('guard', 5.5, function () { return BF.ctl.render(); }); } catch (e) {}

/* === BF.plans · 自动预案引擎（用户可见、自动执行、多种预案）==================
   北风早就有自愈能力（BF.err 看门狗 / BF.heal 数据修复 / BF.net 换道 /
   BF.fsync 存储降级 / BF.ctl 本机服务），但它们是散落的、被动的、用户看不见的。
   这里不重写它们，而是把每种能力登记成一张预案卡：统一的「检测→执行→留痕」口径，
   页面可读可执行，守护服务侧另有对应巡检线程（/api/ctl/plans）。
   设计口径：
     · 浏览器侧预案在启动后与关键时机自动 detect；命中即自动执行（默认静默，仅首次提示）。
     · 守护服务侧预案由 Python 巡检线程自动跑，两种预案都汇到同一份「执行记录」。
     · 如实标注每项的执行环境（浏览器 / 本机服务），不谎报能力。 */
BF.plans = (function () {
  const HIST_MAX = 40;
  const HIST_KEY = 'plans_hist';   // localStorage 前缀由 store 门面统一加（bf_plans_hist）
  let _hist = [];                 // [{t, env, id, name, action, ok}]
  let _lastPrompt = Object.create(null);   // 每类预案只提示一次，避免轰炸
  const _defs = [];

  /* 执行记录跨会话可见：体检是自愈的凭证，刷新后全没了等于"没证据"。
     只存最近 HIST_MAX 条、只存时间/名字/动作/结果/环境（无正文、无密钥、无路径外的敏感信息）。
     写失败（隐私模式/配额满）静默，不影响自愈本身——记录是锦上添花，不是功能前提。 */
  function _saveHist() {
    try {
      if (BF.store && BF.store.lsSet) BF.store.lsSet(HIST_KEY, _hist.slice(-HIST_MAX));
    } catch (e) {}
  }
  function _loadHist() {
    try {
      if (!BF.store || !BF.store.lsGetArray) return;
      const saved = BF.store.lsGetArray(HIST_KEY, []);
      if (!saved || !saved.length) return;
      /* 只认本版本结构、只留合法三态，挡住旧格式/脏数据 */
      _hist = saved.filter(function (r) {
        return r && typeof r === 'object' && typeof r.t === 'number' &&
          (r.ok === true || r.ok === false || r.ok === null) && typeof r.action === 'string';
      }).slice(-HIST_MAX).map(function (r) {
        return { t: r.t, env: r.env === 'service' ? 'service' : 'browser', id: String(r.id || ''),
          name: String(r.name || ''), action: String(r.action || ''), ok: r.ok };
      });
    } catch (e) {}
  }

  function register(def) {
    if (!def || !def.id) return;
    _defs.push(def);
  }
  function record(id, name, action, ok, env) {
    try {
      /* ok===null 表示"当前环境不适用/跳过"，与 true/false 分开存，面板据此显示中性态 */
      _hist.push({ t: Date.now(), env: env || 'browser', id: id, name: name, action: action,
        ok: ok === null ? null : !!ok });
      if (_hist.length > HIST_MAX) _hist = _hist.slice(_hist.length - HIST_MAX);
      _saveHist();
    } catch (e) {}
  }
  function history() { return _hist.slice(); }

  /* 静默执行 + 首次一声提示：自愈成功本不该打扰用户，但也没必要完全藏着——
     第一次成功时轻提示一次，之后同类只记日志。 */
  function _promptOnce(id, text) {
    if (_lastPrompt[id]) return;
    _lastPrompt[id] = Date.now();
    try { BF.noti && BF.noti.info && BF.noti.info(text); } catch (e) {}
  }

  /* ---- 登记：复用已有能力，不新造轮子 ---- */
  register({
    id: 'data-heal', name: '数据体检', env: 'browser',
    detect: function () {
      try { return !!(BF.heal && BF.heal.run); } catch (e) { return false; }
    },
    run: function () {
      try {
        if (BF.heal && BF.heal.run) { BF.heal.run(); return { ok: true, action: '元数据/统计自检已执行' }; }
      } catch (e) {}
      return { ok: false, action: '数据体检不可用' };
    },
  });
  register({
    id: 'storage-fallback', name: '存储降级', env: 'browser',
    detect: function () {
      try { return !!(BF.fsync && BF.fsync.available); } catch (e) { return false; }
    },
    run: function () {
      /* BF.fsync 的 available/回退在 011.js 内建，这里只探测并如实记录当前落点 */
      try {
        const ok = !!(BF.fsync && BF.fsync.available);
        return { ok: true, action: ok ? '正文落在 OPFS/目录' : '已降级到 IndexedDB（不影响使用）' };
      } catch (e) { return { ok: false, action: '存储后端探测失败' }; }
    },
  });
  register({
    id: 'ai-reroute', name: 'AI 线路切换', env: 'browser',
    detect: function () {
      try {
        if (!BF.net || !BF.net.statusText) return false;
        /* 直连被 CORS 挡过且配了转发器 → 已自动改走同源代理，登记这一能力 */
        return !!(BF.settings && BF.settings.get('aiEnabled'));
      } catch (e) { return false; }
    },
    run: function () {
      try {
        if (BF.net && BF.net.statusText) return { ok: true, action: 'AI 线路：' + BF.net.statusText() };
      } catch (e) {}
      return { ok: false, action: 'AI 线路探测失败' };
    },
  });
  register({
    id: 'service-heartbeat', name: '本机服务自恢复', env: 'service',
    detect: function () {
      try { return !!(BF.ctl && BF.ctl.available && BF.ctl.available()); } catch (e) { return false; }
    },
    run: function () {
      /* 守护服务模式：拉一次状态；令牌失效则清缓存重取（BF.ctl._tokenOf 的到期重取在 _call 内） */
      if (!BF.ctl || !BF.ctl.available || !BF.ctl.available()) return { skipped: true, action: '非本机服务模式，不适用' };
      return BF.ctl.refresh().then(function (s) {
        if (s && s.ok) return { ok: true, action: '本机服务在线，状态已恢复' };
        return { ok: false, action: '本机服务暂不可达（可重新运行启动器）' };
      });
    },
  });

  function _runDef(def) {
    const finish = function (res) {
      const out = res && typeof res === 'object' ? res : { ok: !!res, action: String(res || '已执行') };
      /* skipped（当前环境不适用，如 file:// 下没有本机服务）不算成功也不算失败：
         留痕时用中性态，面板据此显示"跳过"而不是红色的"!"——否则用户以为坏了。 */
      if (out.skipped) record(def.id, def.name, out.action, null, def.env);
      else record(def.id, def.name, out.action, out.ok, def.env);
      return out;
    };
    try {
      const r = def.run();
      if (r && typeof r.then === 'function') return r.then(finish).catch(function (e) {
        const out = { ok: false, action: '执行失败：' + (e && e.message || '?') };
        record(def.id, def.name, out.action, false, def.env);
        return out;
      });
      return finish(r);
    } catch (e) {
      const out = { ok: false, action: '执行失败：' + (e && e.message || '?') };
      record(def.id, def.name, out.action, false, def.env);
      return out;
    }
  }

  /* 自动巡检：浏览器侧在启动后跑一次（只执行 detect 命中且当前确有异常的项），
     之后随窗口 focus 每隔 10 分钟补一次。静默，不打扰。 */
  let _autoRan = false;
  function autoCheck() {
    _defs.forEach(function (def) {
      let hit = false;
      try { hit = typeof def.detect === 'function' ? !!def.detect() : false; } catch (e) {}
      if (!hit) return;
      /* data-heal / storage-fallback / ai-reroute 是「能力登记」而非故障——
         首次自检记录一次即可（留痕可查），不当成故障反复提示。 */
      if (def.id === 'data-heal') {
        /* 真正的异常自愈仍由 BF.err 看门狗按阈值触发；这里不重复修，只登记能力在线 */
        record(def.id, def.name, '自检在线（异常自愈由看门狗按阈值触发）', true, def.env);
        return;
      }
      _runDef(def);
    });
  }
  let _lastFocus = 0;
  function bootAuto() {
    if (_autoRan) return;
    _autoRan = true;
    try { setTimeout(autoCheck, 1500); } catch (e) {}
    try {
      window.addEventListener('focus', function () {
        const now = Date.now();
        if (!_lastFocus || now - _lastFocus > 600000) {
          _lastFocus = now;
          autoCheck();
        }
      });
    } catch (e) {}
  }

  /* 手动全检：设置面板按钮触发，逐条跑完并回执（同时拉守护服务的预案历史） */
  function runAll() {
    const jobs = _defs.map(function (d) { return Promise.resolve(_runDef(d)); });
    return Promise.all(jobs).then(function (results) {
      /* 本机服务在线时，顺便触发服务端预案巡检，把两边记录并轨展示 */
      try {
        if (BF.ctl && BF.ctl.available && BF.ctl.available()) {
          BF.ctl.refresh().then(function () {
            try { BF.plans.refreshService(); } catch (e) {}
          });
        }
      } catch (e) {}
      return results;
    });
  }

  let _svcHist = [];
  function refreshService() {
    if (!BF.ctl || !BF.ctl.available || !BF.ctl.available()) return Promise.resolve([]);
    try {
      return BF.ctl.refresh().then(function () {
        /* 服务端预案历史通过 ctl 的 boot/状态聚合；此处以浏览器侧记录为准，
           服务端记录由「设置→本机服务」面板直接读 /api/ctl/plans 展示。 */
        return _svcHist;
      });
    } catch (e) { return Promise.resolve([]); }
  }

  function render() {
    const rows = _hist.slice().reverse().slice(0, 12);
    const svcOn = !!(BF.ctl && BF.ctl.available && BF.ctl.available());
    const out = [];
    out.push('<div class="settings-section"><h4 class="bf-plans-title">自动预案</h4>');
    out.push('<div class="pane-hint">北风在后台自动体检：异常命中就自己修，并记录在这里。多数修复静默完成，不打断阅读。' +
      (svcOn ? '本机服务另有一套巡检（数据目录/主程序/令牌/日志），每 5 分钟自动跑一次。' : '用「一键启动北风.bat」打开可启用本机服务巡检。') + '</div>');
    out.push('<div class="bf-plans-actions"><button class="btn btn-sm" data-plans-run>立即体检一次</button></div>');
    if (!rows.length) {
      out.push('<div class="bf-set-hint" data-plans-msg>还没有执行记录。点上方按钮立即体检，或等后台自动巡检。</div>');
    } else {
      out.push('<div data-plans-msg class="bf-set-hint"></div>');
      out.push('<div class="bf-plans-list">');
      rows.forEach(function (r) {
        const t = new Date(r.t);
        const ts = isNaN(t.getTime()) ? '' : t.toTimeString().slice(0, 8);
        /* 三态：✓ 正常 / ! 失败 / – 跳过（当前环境不适用）。跳过不算故障，别标红吓人。 */
        const skip = r.ok === null;
        const mark = skip ? '–' : (r.ok ? '✓' : '!');
        const cls = skip ? 'skip' : (r.ok ? 'ok' : 'bad');
        out.push('<div class="bf-plans-row">' +
          '<span class="bf-plans-mark ' + cls + '">' + mark + '</span>' +
          '<span class="bf-plans-time">' + ts + '</span>' +
          '<span class="bf-plans-name">' + BF.dom.esc(r.name) + '</span>' +
          '<span class="bf-sp-dim">' + (r.env === 'service' ? '本机 · ' : '') + BF.dom.esc(r.action) + '</span></div>');
      });
      out.push('</div>');
    }
    out.push('</div>');
    return out.join('');
  }

  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target;
      if (!t || !t.closest || !t.closest('[data-plans-run]')) return;
      const msg = document.querySelector('[data-plans-msg]');
      if (msg) msg.textContent = '正在体检…';
      BF.plans.runAll().then(function (rs) {
        const ok = rs.filter(function (r) { return r && r.ok; }).length;
        const skip = rs.filter(function (r) { return r && r.skipped; }).length;
        const bad = rs.filter(function (r) { return r && !r.ok && !r.skipped; }).length;
        /* 跳过的不算异常：file:// 下没有本机服务是正常的，不该报"1 项失败"让人以为坏了 */
        if (msg) msg.textContent = '体检完成：' + ok + ' 项正常' + (skip ? ' · ' + skip + ' 项不适用（已跳过）' : '') + (bad ? ' · ' + bad + ' 项需留意' : '');
        try { BF.settingsUI.refresh && BF.settingsUI.refresh(); } catch (e) {}
      });
    });
  }
  function init() {
    _loadHist();   // 先恢复跨会话的执行记录，再决定要不要补跑本轮自检
    wire();
    bootAuto();
  }
  try { init(); } catch (e) {}
  /* 供其它模块主动写一条预案记录（如 AI 网关被 CORS 挡后自动换道）。
     这是"自动执行"的另一半：不只巡检时被动发现，运行中发生的自愈也要留痕可见。 */
  function note(id, name, action, ok, env) {
    record(id, name, action, ok, env || 'browser');
  }
  return {
    register: register, history: history, runAll: runAll, render: render,
    autoCheck: autoCheck, refreshService: refreshService, note: note, defs: function () { return _defs.slice(); },
  };
})();

/* 注册到设置面板（order 5.6：本机服务之后、数据之前）。 */
try { BF.settingsUI.register('plans', 5.6, function () { return BF.plans.render(); }); } catch (e) {}
