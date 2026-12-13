/**
 * typedef struct {
 *     string relation;    // 关系名称
 *     string rule[10];    // 规则数组
 * } Relation;
 */
// 用 BF 在主串 t 中查找模式串 s，找到返回起始下标，否则返回 -1。
int BF(string t, string s) {
    int i=0, j = 0;
    while (i < (int)t.size() && j < (int)s.size()) {
        if (t[i] == s[j]) { ++i; ++j; }
        else { i = i - j + 1; j = 0; }
    }
    return (j==(int)s.size()) ?i-j:-1;
}
// 找出模式串 s 在主串 t 中出现的全部位置。
void findAllMatches(string t, string s, int positions[], int &count) {
    const int MAXPOS = 4096;
    count = 0;
    if (s.empty()) return;
    int start = 0;
    while (start + (int)s.size() <= (int)t.size()) {
        int p = BF(t.substr(start), s);
        if (p < 0) break;
        if (count >= MAXPOS) break;
        positions[count++] = start + p;
        start = start + p + 1;
    }
}
// 按实体出现顺序匹配关系规则，并将所有匹配三元组写入 fout。
bool RelationExtraction(char* text, char* entity1, char* entity2,
    Relation* r, int relationCount, ofstream& fout) {
    string T(text), E1(entity1), E2(entity2);
    int p1[4096], n1 = 0, p2[4096], n2 = 0;
    findAllMatches(T, E1, p1, n1);
    findAllMatches(T, E2, p2, n2);
    if (n1 == 0 || n2 == 0) return false;
    bool found = false;
    for (int a = 0; a < n1; ++a) {
        for (int b = 0; b < n2; ++b) {
            int s = p1[a] + (int)E1.size();
            if (p2[b] <= s) continue;
            string between = T.substr(s, p2[b] - s);
            for (int k = 0; k < relationCount; ++k) {
                for (int i = 0; i < 10; ++i) {
                    const string& rule = r[k].rule[i];
                    if (rule.empty()) continue;
                    if (between == rule) {
                        fout << E1 << "-" << r[k].relation << "-" << E2 << endl;
                        found = true;
                        break;
                    }
                }
            }
        }
    }
    return found;
}
