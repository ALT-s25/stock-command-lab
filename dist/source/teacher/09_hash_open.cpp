/* ============================================================================
 *  散列表：线性探测（开放地址法）
 *
 *  散列函数：Hash(key) = ( Σ int(c_i) × i² ) % 397      i 从 0 开始
 *      表长 m = 400，除数取小于 400 的最大质数 397。
 *      注意 i 从 0 开始：第 0 个字符乘的是 0² = 0，等于不参与计算。
 *
 *  表的结构：stock* key 是"stock 数组"（不是指针数组），
 *      所以空槽不能用 nullptr 判断，而是看这个位置的 sname 是不是空串
 *      （new stock[400] 会把每个 stock 都默认构造出来，sname 天然是 ""）。
 *
 *  线性探测：算出地址 h 后，若 h 被占就看 h+1、h+2……（到表尾绕回 0），
 *      直到遇到空槽（插入）或找到目标（查找）。
 * ==========================================================================*/

/**
 * 散列函数：根据股票英文名计算桶下标。
 */
int Hash(string sname) {
    long long sum = 0;
    for (size_t i = 0; i < sname.size(); i++) {
        long long code = (unsigned char)sname[i];   // 该字符的 ASCII 码
        sum += code * (long long)(i * i);           // 第 i 个字符乘 i²
    }
    return (int)(sum % 397);                        // 结果落在 0 ~ 396
}

/**
 * 用线性探测法把股票 s 插入散列表。
 */
void HTInsert(HashTable& HT, stock s) {
    const int M = 400;                    // 表长

    if (HT.key == nullptr) {              // 万一主程序没分配，这里兜底
        HT.key = new stock[M];
        HT.length = 0;
    }

    int pos = Hash(s.sname);              // 从散列地址开始
    while (!HT.key[pos].sname.empty()) {  // 被占了就往后挪一格
        pos = (pos + 1) % M;              // 到表尾绕回 0
    }

    HT.key[pos] = s;                      // 值拷贝：string 深拷贝，detail 指针共享
    HT.length++;
}

/**
 * 在散列表中用线性探测查找英文名为 key 的股票。
 */
int SearchHash(HashTable HT, string key) {
    const int M = 400;

    int pos = Hash(key);
    int step = 0;
    while (!HT.key[pos].sname.empty() && step < M) {   // 遇到空槽说明肯定没有
        if (HT.key[pos].sname == key) return pos;
        pos = (pos + 1) % M;
        step++;
    }
    return -1;
}

/**
 * 计算开放地址法散列查找成功时的平均查找长度。
 */
double GetASL(HashTable HT) {
    const int M = 400;

    long long total = 0;
    int n = 0;                                     // 表里实际存了多少条
    for (int i = 0; i < M; i++) {
        if (HT.key[i].sname.empty()) continue;     // 空槽跳过
        n++;

        // 从这条记录的散列地址出发，重新走一遍线性探测，数走了几步
        string name = HT.key[i].sname;
        int pos = Hash(name);
        int cnt = 1;
        while (HT.key[pos].sname != name) {        // 找到它自己为止
            pos = (pos + 1) % M;
            cnt++;
        }
        total += cnt;
    }
    return n > 0 ? (double)total / n : 0.0;
}
