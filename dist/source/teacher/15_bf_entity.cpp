/* ============================================================================
 *  基于规则的实体识别（BF 朴素匹配）
 *
 *  规则串 T 里的 '*' 表示"一个汉字/一个字符"，连续的 k 个 '*' 表示实体长度为 k。
 *  例：
 *      "****隶属于"   → 左边界为空，实体在"隶属于"前面，长 4
 *      "在***上市"    → 左边界"在"，实体夹在中间，长 3
 *      "属于行业大类***" → 右边界为空，实体在"属于行业大类"后面
 *
 *  做法：把规则拆成 左字面量 left / 星号个数 k / 右字面量 right，
 *        再用 BF 找 left（或 right）在主串里的出现位置，切出中间的实体。
 * ==========================================================================*/

/**
 * 从主串 S 的 pos 位置开始，用 BF 查找模式串 T。
 */
int BF(const char* S, const char* T, int pos) {
    int n = (int)strlen(S);
    int m = (int)strlen(T);
    if (m == 0) return pos;             // 空模式串，直接算命中
    if (pos >= n) return -1;

    int i = pos, j = 0;
    while (i < n && j < m) {
        if (S[i] == T[j]) { i++; j++; }
        else { i = i - j + 1; j = 0; }  // 失配：主串回到起点的下一位
    }
    return (j == m) ? i - m : -1;
}

/* ---------------- UTF-8 小工具（一个汉字占 3 字节） ---------------- */

// 从 pos 开始这个字符占几个字节
static int CharLen(const string& s, int pos) {
    unsigned char c = (unsigned char)s[pos];
    if (c < 0x80) return 1;
    if ((c & 0xE0) == 0xC0) return 2;
    if ((c & 0xF0) == 0xE0) return 3;
    return 4;
}

// 从 pos 往后数 k 个字符，返回新的字节下标
static int AdvanceChars(const string& s, int pos, int k) {
    for (int t = 0; t < k && pos < (int)s.size(); t++) pos += CharLen(s, pos);
    return pos;
}

// 从 pos 往前数 k 个字符，返回新的字节下标
static int RetreatChars(const string& s, int pos, int k) {
    for (int t = 0; t < k && pos > 0; t++) {
        pos--;
        while (pos > 0 && ((unsigned char)s[pos] & 0xC0) == 0x80) pos--;  // 跳过续字节
    }
    return pos;
}

/**
 * 按规则 T 从文本 S 中识别出所有实体，逐行写入 fout。
 */
bool EntityRecognition(const char* S, const char* T, ofstream& fout) {
    string text(S), rule(T);

    size_t first = rule.find('*');
    if (first == string::npos) return false;          // 规则里没有通配符，不算实体规则
    size_t last = rule.rfind('*');

    string left  = rule.substr(0, first);              // 星号左边的字面量
    int    k     = (int)(last - first + 1);            // 星号个数 = 实体长度
    string right = rule.substr(last + 1);              // 星号右边的字面量

    bool found = false;

    if (!left.empty()) {
        // ---------- 情况 1：左边有字面量 → 先找左边界，再往后切 k 个字符 ----------
        int start = 0;
        while (true) {
            int p = BF(text.c_str(), left.c_str(), start);
            if (p < 0) break;

            int es = p + (int)left.size();             // 实体起点
            int ee = AdvanceChars(text, es, k);        // 实体终点

            if (ee - es > 0 && text.compare(ee, right.size(), right) == 0) {
                fout << text.substr(es, ee - es) << endl;
                found = true;
            }
            start = p + CharLen(text, p);              // 从下一个字符继续找
        }
    } else if (!right.empty()) {
        // ---------- 情况 2：左边没字面量、右边有 → 找右边界，往前退 k 个字符 ----------
        int start = 0;
        while (true) {
            int q = BF(text.c_str(), right.c_str(), start);
            if (q < 0) break;

            int ee = q;                                // 实体终点
            int es = RetreatChars(text, ee, k);        // 实体起点

            if (ee - es > 0) {
                fout << text.substr(es, ee - es) << endl;
                found = true;
            }
            start = q + CharLen(text, q);
        }
    } else {
        // ---------- 情况 3：规则只有星号，没有字面量 ----------
        if ((int)text.size() > 0) {
            int ee = AdvanceChars(text, 0, k);
            if (ee > 0) { fout << text.substr(0, ee) << endl; found = true; }
        }
    }

    return found;
}
