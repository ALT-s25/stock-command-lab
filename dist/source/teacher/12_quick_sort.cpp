/* ============================================================================
 *  按城市+日期筛选，再用快速排序按成交量升序排列
 *
 *  为了少写几遍那串又长又臭的取值表达式，先包一个 Vol()。
 * ==========================================================================*/

// 取第 i 条记录的成交量
static double Vol(SortList& SL, int i) {
    return SL.elem[i].stockPtr->detail[SL.elem[i].detailIndex].volume;
}

/**
 * 筛选出指定城市、指定日期有交易记录的股票。
 */
void FilterStocksByCityAndDate(SqList& L, SortList& SL,
                               const string& targetCity, const string& targetDate) {
    if (SL.elem == nullptr) SL.elem = new SortRecord[L.length + 1];
    SL.length = 0;

    for (int i = 1; i <= L.length; i++) {
        if (L.elem[i].city != targetCity) continue;
        for (int j = 0; j < L.elem[i].detail_count; j++) {
            if (L.elem[i].detail[j].date == targetDate) {
                SL.length++;
                SL.elem[SL.length].stockPtr    = &L.elem[i];
                SL.elem[SL.length].detailIndex = j;
                break;
            }
        }
    }
}

/**
 * 一趟划分：以 elem[low] 为枢轴，小的挪左边、大的挪右边，返回枢轴最终位置。
 *
 * 计数：
 *   kcn 每比较一次 +1（`(kcn++, 条件)` 就是"先加一次比较，再看条件"）
 *   rmn 每赋值一次 +1（暂存、填坑、放回都算，low==high 时的自赋值也算）
 */
int Partition(SortList& SL, int low, int high, int& kcn, int& rmn) {
    SL.elem[0] = SL.elem[low];          // elem[0] 当临时格子
    rmn++;
    double pivot = Vol(SL, low);

    while (low < high) {
        while (low < high && (kcn++, Vol(SL, high) >= pivot)) high--;
        SL.elem[low] = SL.elem[high];   // 右边找到小的，填到左坑
        rmn++;

        while (low < high && (kcn++, Vol(SL, low) <= pivot)) low++;
        SL.elem[high] = SL.elem[low];   // 左边找到大的，填到右坑
        rmn++;
    }

    SL.elem[low] = SL.elem[0];          // 枢轴归位
    rmn++;
    return low;
}

// 递归排 [low, high]
static void QSort(SortList& SL, int low, int high, int& kcn, int& rmn) {
    if (low >= high) return;
    int p = Partition(SL, low, high, kcn, rmn);
    QSort(SL, low, p - 1, kcn, rmn);
    QSort(SL, p + 1, high, kcn, rmn);
}

/**
 * 快速排序：按成交量升序。
 */
void QuickSort(SortList& SL, int& kcn, int& rmn) {
    QSort(SL, 1, SL.length, kcn, rmn);
}
