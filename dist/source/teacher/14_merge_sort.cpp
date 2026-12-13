/* ============================================================================
 *  按行业汇总每日成交量，再对"日期-成交量"表做归并排序
 * ==========================================================================*/

/**
 * 把 DL[left..mid] 和 DL[mid+1..right] 归并成一个有序表。
 *
 * 计数约定：
 *   KCN：每做一次"两个子表当前元素"的比较 +1
 *   RMN：每把元素写回 DL 一次 +1（写 temp 不另计）
 */
void Merge(SqListDailyVolume& DL, DailyVolume* tempArray,
           int left, int mid, int right, int& kcn, int& rmn) {
    int i = left;          // 左子表指针
    int j = mid + 1;       // 右子表指针
    int k = left;          // tempArray 的写指针

    while (i <= mid && j <= right) {
        kcn++;                                          // 比较两边当前元素
        if (DL.elem[i].volume <= DL.elem[j].volume)     // 相等取左边，保证稳定
            tempArray[k++] = DL.elem[i++];
        else
            tempArray[k++] = DL.elem[j++];
    }
    while (i <= mid)     tempArray[k++] = DL.elem[i++];  // 左边剩余
    while (j <= right)   tempArray[k++] = DL.elem[j++];  // 右边剩余

    for (k = left; k <= right; k++) {                   // 拷回原表
        DL.elem[k] = tempArray[k];
        rmn++;
    }
}

/**
 * 对 DL[left..right] 递归归并排序（按成交量升序）。
 */
void MergeSort(SqListDailyVolume& DL, DailyVolume* tempArray,
               int left, int right, int& kcn, int& rmn) {
    if (left >= right) return;                          // 只剩一个元素，天然有序

    int mid = (left + right) / 2;
    MergeSort(DL, tempArray, left, mid, kcn, rmn);      // 排左半
    MergeSort(DL, tempArray, mid + 1, right, kcn, rmn); // 排右半
    Merge(DL, tempArray, left, mid, right, kcn, rmn);   // 合并
}

/**
 * 汇总指定行业所有股票的每日成交量，按日期累加后按成交量升序排序，结果写入 DL。
 */
void industryDailyVolume(SqList& L, SqListDailyVolume& DL,
                         string briname, int& kcn, int& rmn) {
    // 先算最多需要多少个槽：该行业所有股票的行情条数之和
    int maxRec = 0;
    for (int i = 1; i <= L.length; i++)
        if (L.elem[i].briname == briname) maxRec += L.elem[i].detail_count;

    if (DL.elem == nullptr) DL.elem = new DailyVolume[maxRec + 1];
    DL.length = 0;

    // ---------- 1. 按日期累加成交量（首次遇到某日期就追加到表尾） ----------
    for (int i = 1; i <= L.length; i++) {
        if (L.elem[i].briname != briname) continue;

        for (int j = 0; j < L.elem[i].detail_count; j++) {
            const string& d = L.elem[i].detail[j].date;

            int pos = -1;
            for (int t = 1; t <= DL.length; t++) {
                if (DL.elem[t].date == d) { pos = t; break; }
            }
            if (pos == -1) {                       // 新日期
                DL.length++;
                DL.elem[DL.length].date   = d;
                DL.elem[DL.length].volume = L.elem[i].detail[j].volume;
            } else {                               // 已有该日期，累加
                DL.elem[pos].volume += L.elem[i].detail[j].volume;
            }
        }
    }

    // ---------- 2. 归并排序 ----------
    if (DL.length > 1) {
        DailyVolume* tempArray = new DailyVolume[DL.length + 1];
        MergeSort(DL, tempArray, 1, DL.length, kcn, rmn);
        delete[] tempArray;
    }
}
