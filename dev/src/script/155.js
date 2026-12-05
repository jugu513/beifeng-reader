/* ================= 书籍信息弹窗（可编辑元数据） ================= */
BF.enh.showBookInfo = function (id) {
  const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []);
  const b = books.find(x => x && x.id === id);
  if (!b) return;
  const tagStr = (b.tags || []).join(' ');
  /* 字段长度上限（第23轮）：元数据是展示用的短字段，不设上限时
     从书名输入框粘进一整章正文会把书卡撑破、书架布局被顶歪。 */
  const MAX_TITLE = 120, MAX_AUTHOR = 80;
  const esc = function (v) { return BF.dom.escAttr(v || ''); };

  BF.modal.custom('书籍信息 · 可编辑',
    '<div style="line-height:2.0;font-size:13px;color:var(--text-dim)">' +
    '<div>章节：' + (b.totalChapters || 0) + ' 章 · 大小：' + (b.size ? BF.util.fmtBytes(b.size) : '—') + ' · 字数：' + (b.statsUnknown ? '未知' : BF.util.fmtNum(b.wordCount || 0)) + '</div>' +
    '<div>进度：' + ((b.currentChapter || 0) + 1) + '/' + (b.totalChapters || 1) + ' 章 · 收藏：' + (b.starred ? '★' : '—') + (b.pinned ? ' · 置顶' : '') + '</div>' +
    '<div>导入：' + (b.importedAt ? new Date(b.importedAt).toLocaleString('zh-CN') : '—') + ' · 最近读：' + (b.lastRead ? new Date(b.lastRead).toLocaleString('zh-CN') : '—') + '</div>' +
    '<div>便签：' + (function () { try { return (BF.store.lsGetArray(BF.store.K.NOTES, []) || []).filter(n => n && n.bookId === id).length; } catch (e) { return 0; } })() + ' 条（AI 研读中心可查看）</div>' +
    '<div style="margin-top:10px">书名：<input class="input" id="bi-title" maxlength="' + MAX_TITLE + '" style="width:100%;margin-top:4px" value="' + esc(b.title) + '"/></div>' +
    '<div style="margin-top:6px">作者：<input class="input" id="bi-author" maxlength="' + MAX_AUTHOR + '" style="width:100%;margin-top:4px" value="' + esc(b.author) + '" placeholder="作者（可选）"/></div>' +
    '<div style="margin-top:6px">标签：<input class="input" id="bi-tags" style="width:100%;margin-top:4px" value="' + esc(tagStr) + '" placeholder="多个标签用空格分隔"/></div>' +
    '<div id="bi-msg" role="status" aria-live="polite" style="min-height:16px;margin-top:6px;font-size:11px;color:var(--danger-ink)"></div>' +
    '</div>' +
    '<div class="dlg-foot">' +
    '<button class="btn btn-sm" data-modal-cancel>取消</button>' +
    '<button class="btn btn-sm primary" data-modal-ok>保存</button>' +
    '</div>',
    function (box, dismiss) {
      const tEl = box.querySelector('#bi-title');
      const aEl = box.querySelector('#bi-author');
      const gEl = box.querySelector('#bi-tags');
      const msg = box.querySelector('#bi-msg');
      const okBtn = box.querySelector('[data-modal-ok]');
      const say = function (m) { if (msg) msg.textContent = m || ''; };
      /* 记下初始值用于「未保存改动」判断——用户改了又点取消时给一次确认，
         避免辛苦改的元数据被一次误点清空。 */
      const _orig = { title: b.title || '', author: b.author || '', tags: tagStr };
      const changed = function () {
        return !!tEl && !!aEl && !!gEl && (
          tEl.value.trim() !== _orig.title || aEl.value.trim() !== _orig.author || gEl.value.trim() !== _orig.tags
        );
      };

      /* save 返回 mutate 的 promise：成功才关窗刷新，失败留窗、报错、保留草稿可重试。
         旧实现先 dismiss() 关窗再 save()，写失败（配额满/书被删）时弹窗已消失、
         用户改的内容全丢且看不到任何失败提示——这里是 bug 级修复。 */
      const save = function () {
        const t = tEl && tEl.value.trim().slice(0, MAX_TITLE);
        const a = aEl && aEl.value.trim().slice(0, MAX_AUTHOR);
        const g = gEl && gEl.value.trim();
        /* 书名为空拦截：书名是书架唯一可辨标识，清空会让书变成无名卡。 */
        if (!t) { say('书名不能为空'); if (tEl) tEl.focus(); return Promise.resolve(false); }
        const _author = a || '';
        const _tags = g ? g.split(/\s+/).filter(Boolean) : [];
        /* 保存期间禁用按钮，防连点造成两次 mutate（两次书架重绘 + 双通知）。 */
        if (okBtn) { okBtn.disabled = true; okBtn.textContent = '保存中…'; }
        say('');
        return BF.store.mutate(BF.store.K.BOOKS_META, function (arr) {
          arr = arr || [];
          const _b = arr.find(function (x) { return x && x.id === id; });
          if (!_b) return false;
          _b.title = t;
          _b.author = _author;
          _b.tags = _tags;
          return arr;
        }).then(function (ok) {
          if (okBtn) { okBtn.disabled = false; okBtn.textContent = '保存'; }
          if (ok === false) { say('保存失败：书可能已被删除，弹窗已保留你的修改'); return false; }
          try { BF.app.renderBookshelf(); BF.app.renderHome(); } catch (e) {}
          dismiss(); BF.modal.hide();
          BF.noti.success('书籍信息已更新');
          return true;
        }, function (err) {
          if (okBtn) { okBtn.disabled = false; okBtn.textContent = '保存'; }
          say('保存失败：本地存储不可用，弹窗已保留你的修改');
          BF.log && BF.log.warn('书籍信息写入异常：' + (err && err.message));
          return false;
        });
      };

      box.querySelector('[data-modal-cancel]').onclick = function () {
        /* 有未保存改动时先确认（调研：取消只丢当前编辑，但要有意识地丢）。 */
        if (changed()) {
          BF.ask.confirm({
            title: '放弃修改？',
            body: '书籍信息有未保存的改动，确定放弃吗？',
            confirmText: '放弃', danger: 2, op: 'bookinfo.discard',
          }).then(function (yes) { if (yes) { dismiss(); BF.modal.hide(); } });
          return;
        }
        dismiss(); BF.modal.hide();
      };
      okBtn.onclick = function () { save(); };
      /* 回车提交书名/作者/标签输入（表单惯例），Esc 仍由 modal 统一处理。 */
      [tEl, aEl, gEl].forEach(function (el) {
        if (!el) return;
        el.addEventListener('keydown', function (event) {
          if (event.key === 'Enter') { event.preventDefault(); save(); }
        });
      });
    });
};
