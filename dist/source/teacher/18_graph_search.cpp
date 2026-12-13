/* ============================================================================
 *  从某个实体出发，找出与它直接相连的股票，按固定顺序输出这些股票的各项属性
 * ==========================================================================*/

/**
 * 从实体 entityName 出发，输出与它直接相连的股票的推荐序列。
 */
void SearchByEntity(ALGraph& G, const string& entityName, ofstream& fout) {
    int target = LocateVex(G, entityName);
    if (target < 0) {                                  // 实体不存在
        fout << "Entity not found." << endl;
        return;
    }

    // 找"股票简称"在 Entity[] 里的下标，用来筛掉非股票顶点
    int stockType = -1;
    for (int i = 0; i < 10; i++)
        if (Entity[i] == "股票简称") { stockType = i; break; }

    // 属性输出顺序（题面要求）
    const char* order[9] = {
        "主营业务为", "具有注册地址", "位于城市", "位于省份",
        "属于行业二级类", "属于行业大类", "具有行业编码", "上市于", "所属机构"
    };

    for (int v = 0; v < G.vexnum; v++) {               // 按顶点顺序
        if (v == target) continue;
        if (stockType >= 0 && G.vertices[v].entity != stockType) continue;   // 只要股票

        // v 是否与 target 直接相连（一条弧就够）
        bool linked = false;
        for (ArcNode* p = G.vertices[v].firstarc; p != nullptr; p = p->nextarc) {
            if (p->adjvex == target) { linked = true; break; }
        }
        if (!linked) continue;

        // 按固定顺序输出 v 的 9 个属性，没有的跳过
        for (int k = 0; k < 9; k++) {
            for (ArcNode* p = G.vertices[v].firstarc; p != nullptr; p = p->nextarc) {
                if (Relationship[p->relationship] == order[k]) {
                    fout << G.vertices[v].info << "->" << order[k] << "->"
                         << G.vertices[p->adjvex].info << endl;
                }
            }
        }
    }
}
