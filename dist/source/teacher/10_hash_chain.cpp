/* ============================================================================
 *  散列表：链地址法（拉链法）
 *
 *  散列函数与开放地址法那道题完全一样：
 *      Hash(key) = ( Σ int(c_i) × i² ) % 397      i 从 0 开始
 *
 *  结构：LinkList* H 是"桶头指针数组"，H[i] 是第 i 个桶的链表头。
 *
 *      两种主程序写法这里都能兼容：
 *        ① 空桶用 nullptr 表示           H[i] == nullptr
 *        ② 带"头结点"（dummy）的写法      H[i] 是头结点，data 为空，真正的数据在 H[i]->next
 *
 *      区分办法：dummy 的 data.sname 一定是空串，而真实股票的英文名不可能是空串。
 * ==========================================================================*/

/**
 * 散列函数：根据股票英文名计算它落在哪个桶。
 */
int Hash(string sname) {
    long long sum = 0;
    for (size_t i = 0; i < sname.size(); i++) {
        long long code = (unsigned char)sname[i];   // 该字符的 ASCII 码
        sum += code * (long long)(i * i);           // 第 i 个字符乘 i²
    }
    return (int)(sum % 397);                        // 0 ~ 396
}

/**
 * 把股票 s 插入散列表 H 中 Hash(s.sname) 对应的桶链表（头插法）。
 */
void ListInsert(LinkList* H, stock s) {
    int h = Hash(s.sname);

    LNode* nd = new LNode;
    nd->data = s;            // 值拷贝：string 深拷贝，detail 指针共享
    nd->next = nullptr;

    if (H[h] == nullptr) {                    // 空桶：直接挂上去
        H[h] = nd;
    } else if (H[h]->data.sname.empty()) {    // 桶里有头结点，插在它后面
        nd->next = H[h]->next;
        H[h]->next = nd;
    } else {                                  // 没有头结点，直接头插
        nd->next = H[h];
        H[h] = nd;
    }
}

/**
 * 先计算 key 的桶下标，再在这个桶的链表中查找英文名为 key 的股票。
 */
int SearchHL(LinkList* H, string key) {
    int h = Hash(key);

    LNode* p = H[h];
    if (p != nullptr && p->data.sname.empty()) p = p->next;   // 跳过头结点

    while (p != nullptr) {
        if (p->data.sname == key) return h;                    // 找到，返回桶下标
        p = p->next;
    }
    return -1;
}

/**
 * 计算链地址法散列查找成功时的平均查找长度。
 */
double GetASL(LinkList* H, int bucketCount) {
    long long total = 0;      // 所有记录的比较次数之和
    long long n = 0;          // 记录总数

    for (int i = 0; i < bucketCount; i++) {
        LNode* p = H[i];
        if (p != nullptr && p->data.sname.empty()) p = p->next;   // 跳过头结点

        int pos = 1;          // 在链中的位序
        for (; p != nullptr; p = p->next) {
            total += pos;     // 第 pos 个记录要比较 pos 次
            pos++;
            n++;
        }
    }
    return n > 0 ? (double)total / n : 0.0;
}
