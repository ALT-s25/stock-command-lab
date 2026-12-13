/**
 * 在顺序表中从头到尾顺序查找英文名为 sname 的股票。
 *
 * @param L            股票顺序表
 * @param sname        待查找的股票英文名
 * @return 找到返回该股票在表中的位序（从 1 开始）；未找到返回 -1。
 */
int SequentialSearch(SqList& L, string sname) {
    // 从 elem[1] 开始逐个比较英文名，找到就返回位序
    for (int i = 1; i <= L.length; i++) {
        if (L.elem[i].sname == sname) return i;
    }
    return -1;                       // 遍历完都没找到
}

/**
 * 计算等概率情况下顺序查找成功的平均查找长度 ASL。
 *
 * @param L            股票顺序表
 * @return 返回 ASL = (1+2+...+n)/n。
 */
double GetASL(SqList& L) {
    if (L.length <= 0) return 0.0;   // 空表，避免除以 0

    // 等概率下，查找第 i 个元素恰好要比较 i 次
    // ASL = (1 + 2 + ... + n) / n
    double sum = 0.0;
    for (int i = 1; i <= L.length; i++) sum += i;
    return sum / L.length;
}
