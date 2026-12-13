/**
 * 按股票的英文名把记录 e 插入二叉排序树（按 sname 比较，更小走左、更大走右）。
 *
 * @param T            （输出参数）树的根指针，插入后可能改变
 * @param e            待插入的股票记录
 */
void InsertBST(BSTree& T, stock e) {
    if (T == nullptr) {
        T = new BSTNode;
        T->data   = e;              // 记录整体存进结点（detail 指针随记录走）
        T->lchild = nullptr;
        T->rchild = nullptr;
        return;
    }
    if (e.sname < T->data.sname)        InsertBST(T->lchild, e);
    else if (e.sname > T->data.sname)   InsertBST(T->rchild, e);
    // 相等：树里已有这只股票，不重复插入
}

/**
 * 在二叉排序树中查找英文名为 sname 的股票。
 *
 * @param T            树的根指针
 * @param sname        待查找的股票英文名
 * @return 找到返回对应结点指针；未找到返回 nullptr。
 */
BSTNode* SearchBST(BSTree& T, string sname) {
    if (T == nullptr) return nullptr;               // 走到空，说明没有
    if (sname == T->data.sname) return T;           // 命中
    if (sname < T->data.sname)  return SearchBST(T->lchild, sname);
    return SearchBST(T->rchild, sname);
}

/**
 * 计算二叉排序树成功查找的平均查找长度。
 *
 * @param T            树的根指针
 * @param count        树中结点总数
 * @return 返回 ASL = 各结点查找长度之和 / count。
 */
double GetASL(BSTree& T, int count) {
    if (T == nullptr || count <= 0) return 0.0;

    // 按层遍历：第 d 层的每个结点，查找长度都是 d
    vector<BSTNode*> cur, next;
    cur.push_back(T);
    long long total = 0;
    int level = 1;
    while (!cur.empty()) {
        next.clear();
        for (size_t i = 0; i < cur.size(); i++) {
            total += level;
            if (cur[i]->lchild) next.push_back(cur[i]->lchild);
            if (cur[i]->rchild) next.push_back(cur[i]->rchild);
        }
        cur.swap(next);
        level++;
    }
    return (double)total / count;
}
