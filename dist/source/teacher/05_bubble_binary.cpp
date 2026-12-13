/**
 * 用冒泡排序按股票英文名把顺序表 L 升序排列。
 *
 * @param L    股票顺序表（输出参数：排序后按英文名升序）
 */
void BubbleSort(SqList& L) {
    for (int i = 1; i <= L.length - 1; i++) {
        bool swapped = false;
        for (int j = 1; j <= L.length - i; j++) {
            if (L.elem[j].sname > L.elem[j + 1].sname) {
                // 交换整条记录：detail 指针跟着记录走，不复制行情数据
                stock t       = L.elem[j];
                L.elem[j]     = L.elem[j + 1];
                L.elem[j + 1] = t;
                swapped = true;
            }
        }
        if (!swapped) break;          // 本趟无交换，已经有序，提前结束
    }
}

/**
 * 在已按英文名升序排列的顺序表中折半查找 sname。
 *
 * @param L            已排序的股票顺序表
 * @param sname        待查找的股票英文名
 * @return 找到返回位序（从 1 开始）；未找到返回 -1。
 */
int BinarySearch(SqList& L, string sname) {
    int low = 1, high = L.length;
    while (low <= high) {
        int mid = (low + high) / 2;
        if (L.elem[mid].sname == sname) return mid;
        if (L.elem[mid].sname < sname) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}

/**
 * 计算折半查找成功时的平均查找长度 ASL。
 *
 * @param L            已排序的股票顺序表
 * @return 返回 ASL。
 */
double GetASL(SqList& L) {
    if (L.length <= 0) return 0.0;

    // 模拟折半查找每个元素：找到第 i 个元素要比较几次，
    // 这个次数就是判定树中该结点的层数。求和除以 n 即成功 ASL。
    long long total = 0;
    for (int target = 1; target <= L.length; target++) {
        int low = 1, high = L.length, cnt = 0;
        while (low <= high) {
            int mid = (low + high) / 2;
            cnt++;
            if (mid == target) break;
            if (mid < target) low = mid + 1;
            else high = mid - 1;
        }
        total += cnt;
    }
    return (double)total / L.length;
}
