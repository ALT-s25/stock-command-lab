/* ============================================================================
 *  按行业编码 + 日期筛选，再建大根堆，取出成交量 Top3
 *
 *  HeapRecord 只存"哪只股票 + 第几条行情"，堆里只移动 12 字节的小结构。
 *
 *  大根堆规则（题面明确要求）：
 *    - 比较左右孩子时大的优先，相等取左孩子；
 *    - 当前记录与较大孩子相等时不再下沉。
 * ==========================================================================*/

/**
 * 按行业编码和日期筛选股票，把符合条件的记录存入堆表 H。
 */
void FilterStocks(SqList& L, HeapList& H,
                  const string& targetInd, const string& targetDate) {
    if (H.elem == nullptr) H.elem = new HeapRecord[L.length + 1];   // 兜底分配
    H.length = 0;

    for (int i = 1; i <= L.length; i++) {
        if (L.elem[i].briname != targetInd) continue;      // 行业编码不对，跳过

        for (int j = 0; j < L.elem[i].detail_count; j++) {
            if (L.elem[i].detail[j].date == targetDate) {  // 这天有行情
                H.length++;
                H.elem[H.length].stockPtr    = &L.elem[i];
                H.elem[H.length].detailIndex = j;
                break;                                     // 同一天只有一条
            }
        }
    }
}

/**
 * 向下调整以 s 为根的子树，使其满足大根性质。
 *
 * 教材经典的"暂存 + 逐层下沉"写法：
 *   rc = elem[s]（1 次移动）→ 每下沉一层搬一次孩子（1 次移动）
 *   → 最后把 rc 放到最终位置（1 次移动）
 */
void HeapAdjust(HeapList& H, int s, int heapSize, int& kcn, int& rmn) {
    HeapRecord rc = H.elem[s];                                  // 暂存要下沉的记录
    rmn++;
    double key = rc.stockPtr->detail[rc.detailIndex].volume;

    for (int j = 2 * s; j <= heapSize; j *= 2) {                // j 是左孩子
        if (j < heapSize) {
            kcn++;                                              // 比较左右孩子
            double vl = H.elem[j].stockPtr->detail[H.elem[j].detailIndex].volume;
            double vr = H.elem[j + 1].stockPtr->detail[H.elem[j + 1].detailIndex].volume;
            if (vl < vr) j++;                                   // 右边更大才取右；相等取左
        }

        kcn++;                                                  // 比较 rc 与较大的孩子
        double vj = H.elem[j].stockPtr->detail[H.elem[j].detailIndex].volume;
        if (key >= vj) break;                                   // 相等也不下沉

        H.elem[s] = H.elem[j];                                  // 孩子上移
        rmn++;
        s = j;
    }

    H.elem[s] = rc;                                             // 放到最终位置
    rmn++;
}

/**
 * 把无序的堆表 H 建成大根堆。
 *
 * 从最后一个非叶结点 length/2 开始，逐个向前做向下调整。
 */
void CreatHeap(HeapList& H, int& kcn, int& rmn) {
    for (int s = H.length / 2; s >= 1; s--) {
        HeapAdjust(H, s, H.length, kcn, rmn);
    }
}
