/* ============================================================================
 *  股票知识图谱：邻接表（头插法）
 *
 *  顶点 = 实体（entity.txt，每行 "内容 类型"）
 *  弧   = 三元组（relation.txt，每行 "实体1 关系 实体2"），每条建正、反两条弧
 *  关系类型用 Relationship[] 的下标表示，实体类型用 Entity[] 的下标表示。
 * ==========================================================================*/

/**
 * 读取实体文件，建立顶点表。
 */
void CreateAdjList(ALGraph& G, string filename) {
    ifstream fin(filename.c_str());
    string line;

    G.vexnum = 0;
    while (getline(fin, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (line.empty()) continue;

        size_t pos = line.rfind(' ');              // 最后一段是实体类型
        if (pos == string::npos) continue;

        string info     = line.substr(0, pos);
        string typeName = line.substr(pos + 1);

        int type = -1;                             // 在 Entity[] 里找类型下标
        for (int i = 0; i < 10; i++) {
            if (Entity[i] == typeName) { type = i; break; }
        }

        G.vertices[G.vexnum].entity   = type;
        G.vertices[G.vexnum].info     = info;
        G.vertices[G.vexnum].firstarc = nullptr;   // 必须自己置空
        G.vexnum++;
    }
}

/**
 * 查找内容等于 str 的顶点，返回下标；找不到返回 -1。
 */
int LocateVex(ALGraph& G, string str) {
    for (int i = 0; i < G.vexnum; i++)
        if (G.vertices[i].info == str) return i;
    return -1;
}

/**
 * 读取三元组文件，为每条三元组建正向、反向两条弧（头插法）。
 */
void CreateUDG(ALGraph& G, string filename, ofstream& fout) {
    ifstream fin(filename.c_str());
    string line;

    while (getline(fin, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (line.empty()) continue;

        // 用 " 关系 " 作分隔，避免实体内容里带空格
        int rel = -1;
        size_t relPos = string::npos, relLen = 0;
        for (int i = 0; i < 9; i++) {
            string token = " " + Relationship[i] + " ";
            size_t p = line.find(token);
            if (p != string::npos) { rel = i; relPos = p; relLen = token.size(); break; }
        }
        if (rel < 0) continue;

        string e1 = line.substr(0, relPos);
        string e2 = line.substr(relPos + relLen);

        int v1 = LocateVex(G, e1);
        int v2 = LocateVex(G, e2);
        if (v1 < 0 || v2 < 0) continue;

        // 正向弧 v1 -> v2
        ArcNode* a1 = new ArcNode;
        a1->adjvex       = v2;
        a1->relationship = rel;
        a1->nextarc      = G.vertices[v1].firstarc;
        G.vertices[v1].firstarc = a1;

        // 反向弧 v2 -> v1
        ArcNode* a2 = new ArcNode;
        a2->adjvex       = v1;
        a2->relationship = rel;
        a2->nextarc      = G.vertices[v2].firstarc;
        G.vertices[v2].firstarc = a2;

        G.arcnum += 2;
    }
}

/**
 * 遍历邻接表，输出全部弧。
 */
void PrintGraph(ALGraph& G, ofstream& fout) {
    for (int i = 0; i < G.vexnum; i++) {
        for (ArcNode* p = G.vertices[i].firstarc; p != nullptr; p = p->nextarc) {
            fout << G.vertices[i].info << " "
                 << p->relationship << " "
                 << G.vertices[p->adjvex].info << endl;
        }
    }
}
