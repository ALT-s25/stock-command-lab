/* ============================================================================
 *  字典树（Trie）—— 按股票英文名建树，支持前缀查找
 *
 *  结点长这样：
 *
 *      struct TNode {
 *          stock* herbPtr;        // 走到这里正好是某个英文名的结尾时，指向那只股票
 *          TNode* child[128];     // 按字符 ASCII 码做下标，0~127
 *      };
 *
 *  例：插入 "AB" 和 "AC" 之后
 *
 *          root
 *           └─ child['A'] ─► [A]
 *                             ├─ child['B'] ─► [AB] herbPtr → 股票1
 *                             └─ child['C'] ─► [AC] herbPtr → 股票2
 *
 *  - 根结点不代表任何字符；
 *  - 从根往下走 k 步，路径拼起来就是长度为 k 的前缀；
 *  - herbPtr 只有"某个英文名恰好在这里结束"时才有值，中间结点是 nullptr。
 * ==========================================================================*/

/**
 * 根据顺序表 L 中所有股票的英文名构建字典树。
 */
TNode* BuildTree(SqList& L) {
    // 1. 建根结点（根不存字符，只作为入口）
    TNode* root = new TNode;
    root->herbPtr = nullptr;
    for (int c = 0; c < 128; c++) root->child[c] = nullptr;

    // 2. 把每只股票的英文名逐字符插进去
    for (int i = 1; i <= L.length; i++) {
        const string& s = L.elem[i].sname;   // 第 i 只股票的英文名
        TNode* p = root;

        for (size_t j = 0; j < s.size(); j++) {
            unsigned char ch = (unsigned char)s[j];   // 取 ASCII 码当下标
            if (ch >= 128) continue;                  // 数据保证是 ASCII，保险起见

            if (p->child[ch] == nullptr) {            // 这条边还不存在，造个新结点
                TNode* nd = new TNode;
                nd->herbPtr = nullptr;
                for (int c = 0; c < 128; c++) nd->child[c] = nullptr;
                p->child[ch] = nd;
            }
            p = p->child[ch];                         // 往下走一格
        }

        // 3. 英文名走完了，在这里挂上股票指针
        p->herbPtr = &L.elem[i];
    }

    return root;
}

/**
 * 在字典树中查找英文前缀 prefix 对应的结点。
 */
TNode* SearchPrefixNode(TNode* root, string prefix) {
    if (root == nullptr) return nullptr;

    TNode* p = root;
    for (size_t j = 0; j < prefix.size(); j++) {
        unsigned char ch = (unsigned char)prefix[j];
        if (ch >= 128) return nullptr;

        if (p->child[ch] == nullptr) return nullptr;  // 这条边不存在 → 前缀不存在
        p = p->child[ch];
    }
    return p;       // 走完整个前缀，返回落脚的结点
}

/**
 * 计算字典树成功查找的平均查找长度（所有英文名长度之和 / 股票数）。
 */
double GetASL(SqList& L) {
    if (L.length <= 0) return 0.0;

    long long total = 0;
    for (int i = 1; i <= L.length; i++)
        total += (long long)L.elem[i].sname.size();

    return (double)total / L.length;
}
