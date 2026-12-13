/**
 * 在 3 阶 B 树中查找关键字 key。
 */
Result SearchBTree(BTree T, string key) {
    Result r;
    BTNode* p = T;
    BTNode* q = nullptr;          // 最后一个非空结点（失败时的叶结点）
    int i = 1;
    bool found = false;

    while (p != nullptr && !found) {
        i = 1;
        while (i <= p->keynum && key > p->K[i]) i++;   // 结点内顺序比较
        if (i <= p->keynum && key == p->K[i]) found = true;
        else { q = p; p = p->ptr[i - 1]; }             // 沿对应子树继续
    }

    r.pt  = found ? p : q;
    r.i   = i;
    r.tag = found ? 1 : 0;
    return r;
}

/**
 * 把关键字 key 及其对应的股票记录 rec 插入 3 阶 B 树，必要时分裂结点。
 */
bool InsertBTree(BTree& T, string key, stock* rec) {
    // ---------- 空树：直接建根 ----------
    if (T == nullptr) {
        T = new BTNode;
        T->parent = nullptr;
        T->keynum = 0;
        for (int j = 0; j <= m; j++) { T->ptr[j] = nullptr; T->recptr[j] = nullptr; }
        T->keynum  = 1;
        T->K[1]    = key;
        T->recptr[1] = rec;
        return true;
    }

    // ---------- 先查，已存在就不插 ----------
    Result r = SearchBTree(T, key);
    if (r.tag == 1) return false;

    BTNode* p  = r.pt;            // 插入位置所在结点
    int i      = r.i;             // 插入位置
    BTNode* ap = nullptr;         // 分裂出来的右兄弟，先挂到第 i 棵子树
    string  k  = key;             // 待插入（或待上移）的关键字
    stock*  rc = rec;

    while (true) {
        // 1. 把 (k, rc, ap) 插到 p 的第 i 个位置
        for (int j = p->keynum; j >= i; j--) {
            p->K[j + 1]      = p->K[j];
            p->recptr[j + 1] = p->recptr[j];
        }
        for (int j = p->keynum; j >= i; j--) {
            p->ptr[j + 1] = p->ptr[j];
        }
        p->K[i]      = k;
        p->recptr[i] = rc;
        p->ptr[i]    = ap;
        p->keynum++;

        if (p->keynum < m) return true;          // 没满，结束

        // 2. 关键字数达到 m，分裂：中间关键字上移
        int s = (m + 1) / 2;                     // m=3 时 s=2
        BTNode* q = new BTNode;
        q->parent = p->parent;
        q->keynum = 0;
        for (int j = 0; j <= m; j++) { q->ptr[j] = nullptr; q->recptr[j] = nullptr; }

        q->keynum = p->keynum - s;               // 右半部分关键字
        for (int j = 1; j <= q->keynum; j++) {
            q->K[j]      = p->K[s + j];
            q->recptr[j] = p->recptr[s + j];
        }
        for (int j = 0; j <= q->keynum; j++) {   // 右半部分子树
            q->ptr[j] = p->ptr[s + j];
            if (q->ptr[j]) q->ptr[j]->parent = q;
        }
        string upKey = p->K[s];                  // 上移的关键字
        stock* upRec = p->recptr[s];
        p->keynum = s - 1;                       // 左半部分保留

        // 3. 根分裂：造新根
        if (p->parent == nullptr) {
            BTNode* root = new BTNode;
            root->parent = nullptr;
            root->keynum = 0;
            for (int j = 0; j <= m; j++) { root->ptr[j] = nullptr; root->recptr[j] = nullptr; }
            root->keynum  = 1;
            root->K[1]    = upKey;
            root->recptr[1] = upRec;
            root->ptr[0]  = p;
            root->ptr[1]  = q;
            p->parent = root;
            q->parent = root;
            T = root;
            return true;
        }

        // 4. 非根：把上移关键字继续插入双亲
        p  = p->parent;
        k  = upKey;
        rc = upRec;
        ap = q;
        i  = 1;
        while (i <= p->keynum && k > p->K[i]) i++;
    }
}

/**
 * 计算 B 树成功查找的平均查找长度（按"访问结点个数"计）。
 */
double GetASL(BTree T) {
    if (T == nullptr) return 0.0;

    vector<BTNode*> cur, next;
    cur.push_back(T);
    long long total = 0;          // 所有关键字查找长度之和
    long long keys  = 0;          // 关键字总数
    int depth = 1;

    while (!cur.empty()) {
        next.clear();
        for (size_t i = 0; i < cur.size(); i++) {
            total += (long long)depth * cur[i]->keynum;   // 本结点每个关键字都要访问 depth 个结点
            keys  += cur[i]->keynum;
            for (int j = 0; j <= cur[i]->keynum; j++)
                if (cur[i]->ptr[j]) next.push_back(cur[i]->ptr[j]);
        }
        cur.swap(next);
        depth++;
    }
    return keys > 0 ? (double)total / keys : 0.0;
}
