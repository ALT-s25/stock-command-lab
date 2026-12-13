/**
 * 按简称找到股票，把它的公司全称改为 newcompany，并返回修改后的股票对象。
 *
 * @param L            股票顺序表（输出参数：对应记录的 wholecompany 会被修改）
 * @param indusname    待修改股票的简称
 * @param newcompany   修改后的公司全称
 * @return 成功返回一个 new 出来的 stock*；失败返回 nullptr。
 */
stock* ModifyStock(SqList& L, string indusname, string newcompany) {
    // 1. 按简称找第一条匹配的记录
    int i = 1;
    while (i <= L.length && L.elem[i].indusname != indusname) i++;
    if (i > L.length) return nullptr;              // 没找到，修改失败

    // 2. 就地改表里的那条（L 是输出参数，必须真的改到表里）
    L.elem[i].wholecompany = newcompany;

    // 3. 把改完的这条拷贝一份返回
    //    detail 是裸指针，默认拷贝只复制指针；返回对象若和表里共用同一块数组，
    //    调用方释放返回值时会把表里的数据一起释放掉（double free）。
    stock* result = new stock(L.elem[i]);
    if (L.elem[i].detail_count > 0) {
        result->detail = new stockdetail[L.elem[i].detail_count];
        for (int k = 0; k < L.elem[i].detail_count; k++)
            result->detail[k] = L.elem[i].detail[k];
        result->detail_count = L.elem[i].detail_count;
    } else {
        result->detail = nullptr;
        result->detail_count = 0;
    }
    return result;
}
