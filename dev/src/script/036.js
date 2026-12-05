/* ================= 16. 书架 ================= */
BF.library = BF.library || {};
BF.library.__tagFilter = '';
BF.library.__groupFilter = '';
/* 阅读状态筛选档（all / reading / new / done），all 即不筛。瞬态，不进备份。 */
BF.library.__stateFilter = 'all';
/* 当前分组筛选的档名快照：悬空对账时分组对象已没了，文案得有名字可说 */
BF.library.__groupFilterName = '';
