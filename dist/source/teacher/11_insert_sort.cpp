/* ============================================================================
 *  筛选 + 直接插入排序（带 KCN / RMN 统计）
 *
 *  SortRecord 只记"哪只股票"和"它的第几条行情"，不复制股票数据。
 *
 *  计数口径（与参考实现一致）：
 *    KCN：内层 while 每判断一次条件 +1（包括最后让循环停下的那次）
 *    RMN：取出待插入记录 1 次 + 每次后移 1 次 + 最后放回 1 次
 *         即每个元素固定 2 次 + 后移次数
 * ==========================================================================*/

/**
 * 筛选出指定日期有交易记录的股票，结果存入排序表 SL。
 */
void FilterStocksByDate(SqList& L, SortList& SL, const string& targetDate) {
    if (SL.elem == nullptr) SL.elem = new SortRecord[L.length + 1];   // 兜底分配
    SL.length = 0;

    for (int i = 1; i <= L.length; i++) {
        stock& s = L.elem[i];
        for (int j = 0; j < s.detail_count; j++) {
            if (s.detail[j].date == targetDate) {      // 这只股票当天有行情
                SL.length++;
                SL.elem[SL.length].stockPtr    = &L.elem[i];
                SL.elem[SL.length].detailIndex = j;
                break;                                 // 同一天只会有一条
            }
        }
    }
}

/**
 * 对 SL 按成交量从小到大做直接插入排序，并统计比较和移动次数。
 *
 * 实现就是最朴素的"取出来、往前找位置、再放回去"：
 *
 *      for i = 2..n:
 *          temp = a[i]                 // 1 次移动
 *          j = i-1
 *          while j >= 1 and a[j] > temp:
 *              比较一次                // KCN++
 *              a[j+1] = a[j]           // 后移一次，RMN++
 *              j--
 *          a[j+1] = temp               // 放回，RMN++
 *
 * 注意：没有"先比较 a[i] 与 a[i-1] 再决定要不要移动"的优化，
 *       所以每个元素都会先被取出来一次，移动次数比"带 if 优化"的写法多。
 */
void InsertSort(SortList& SL, int& kcn, int& rmn) {
    for (int i = 2; i <= SL.length; i++) {
        SortRecord temp = SL.elem[i];                        // 取出待插入的记录
        rmn++;
        double key = temp.stockPtr->detail[temp.detailIndex].volume;

        int j = i - 1;
        while (j >= 1) {
            kcn++;                                           // 比较 elem[j] 与 key
            double vj = SL.elem[j].stockPtr->detail[SL.elem[j].detailIndex].volume;
            if (vj <= key) break;                            // 找到位置（相等也不动，稳定）
            SL.elem[j + 1] = SL.elem[j];                     // 比它大的往后挪
            rmn++;
            j--;
        }
        SL.elem[j + 1] = temp;                               // 放回
        rmn++;
    }
}
