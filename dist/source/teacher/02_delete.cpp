/**
 * 按股票简称在顺序表中查找并删除该股票。
 *
 * @param L            股票顺序表（删除后其余元素前移，length 减 1）
 * @param indusname    待删除股票的简称
 * @return 成功返回新分配的 stock*（其中 detail 是新拷贝，调用方需释放 detail 和对象本身）；
 *         失败返回 nullptr。
 */
stock* DeleteStock(SqList& L, string indusname) {
    // 1. 在 elem[1..length] 中找第一支简称匹配的股票
    int i = 1;
    while (i <= L.length && L.elem[i].indusname != indusname) i++;
    if (i > L.length) return nullptr;              // 没找到，删除失败

    // 2. 把要删的这条深拷贝出来（字符串成员由拷贝构造函数完成深拷贝）
    stock* result = new stock(L.elem[i]);

    //    detail 是裸指针，默认拷贝只复制指针，必须自己 new 一份数组
    if (L.elem[i].detail_count > 0) {
        result->detail = new stockdetail[L.elem[i].detail_count];
        for (int k = 0; k < L.elem[i].detail_count; k++)
            result->detail[k] = L.elem[i].detail[k];
        result->detail_count = L.elem[i].detail_count;
    } else {
        result->detail = nullptr;
        result->detail_count = 0;
    }

    // 3. 释放原表中这条记录的行情数组（内容已拷进 result，不释放就泄漏）
    delete[] L.elem[i].detail;

    // 4. 后面的元素整体前移一位，length 减 1
    for (int k = i; k < L.length; k++)
        L.elem[k] = L.elem[k + 1];
    L.length--;

    // 5. 前移后末尾会多出一份浅拷贝（它的 detail 与别人重复指向同一数组），
    //    清空它，避免这份残留副本被误用或二次 delete。
    L.elem[L.length + 1] = stock();

    return result;
}
