// 修复版：只改了两处 —— 字段名兼容真实数据的 CODE/机构名称/行业大类/行业二级类，以及输出冒号后的空格
#include <iostream>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include <iomanip>

using namespace std;

typedef struct stockdetail {
    string date;
    double openprice;
    double closeprice;
    double highest;
    double lowest;
    double volume;
    double turnover;
    string changerate;
    string risefallrate;
    double risefallamount;
} stockdetail;

typedef struct stock {
    string stockcode;
    string indusname;
    string sname;
    string briname;
    string pricate;
    string seccate;
    string listexchange;
    string wholecompany;
    string launchdate;
    string provin;
    string city;
    string legalper;
    string addr;
    string url;
    string email;
    string callnum;
    string mainbus;
    string scopeofbus;

    stockdetail* detail = nullptr;
    int detail_count = 0;
} stock;

typedef struct {
    stock* elem = nullptr;
    int length = 0;
} SqList;

void InitList(SqList& L) {
    L.elem = new stock[301];
    L.length = 0;
}

void ReadDetail(stock& s, string detailDir) {
    s.detail = nullptr;
    s.detail_count = 0;

    string filename = detailDir + '/' + s.stockcode + ".txt";
    ifstream fin(filename);
    if (!fin.is_open()) return;

    vector<string> lines;
    string line;

    while (getline(fin, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (!line.empty()) lines.push_back(line);
    }
    fin.close();
    if (lines.empty()) return;

    vector<stockdetail> tmp;
    for (int i = 0; i < lines.size(); i++) {
        stringstream ss(lines[i]);
        string field;
        vector<string> fields;
        while (getline(ss, field, ';')) fields.push_back(field);
        if (fields.size() != 10) continue;

        stockdetail d;
        d.date = fields[0];
        d.openprice = stod(fields[1]);
        d.closeprice = stod(fields[2]);
        d.highest = stod(fields[3]);
        d.lowest = stod(fields[4]);
        d.volume = stod(fields[5]);
        d.turnover = stod(fields[6]);
        d.changerate = fields[7];
        d.risefallrate = fields[8];
        d.risefallamount = stod(fields[9]);
        tmp.push_back(d);
    }

    if (tmp.empty()) return;

    s.detail = new stockdetail[tmp.size()];
    s.detail_count = tmp.size();
    for (int i = 0; i < tmp.size(); i++) s.detail[i] = tmp[i];
}

void ReadFile(SqList& L, string infoFilename, string detailDir) {
    ifstream fin(infoFilename);
    string line;
    stock s;
    while (getline(fin, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (line == "#") {
            ReadDetail(s, detailDir);
            L.elem[++L.length] = s;
            s = stock();
            continue;
        }
        if (line.empty()) continue;
        int pos = line.find(':');
        if (pos == string::npos) continue;
        string key = line.substr(0, pos);
        string value = line.substr(pos + 1);

        if (key == "股票代码" || key == "CODE") s.stockcode = value;
        else if (key == "股票简称") s.indusname = value;
        else if (key == "英文名") s.sname = value;
        else if (key == "行业编码") s.briname = value;
        else if (key == "一级门类" || key == "行业大类") s.pricate = value;
        else if (key == "二级门类" || key == "行业二级类") s.seccate = value;
        else if (key == "上市交易所") s.listexchange = value;
        else if (key == "公司全称" || key == "机构名称") s.wholecompany = value;
        else if (key == "上市日期") s.launchdate = value;
        else if (key == "省份") s.provin = value;
        else if (key == "城市") s.city = value;
        else if (key == "法人") s.legalper = value;
        else if (key == "地址") s.addr = value;
        else if (key == "网址") s.url = value;
        else if (key == "邮箱") s.email = value;
        else if (key == "电话") s.callnum = value;
        else if (key == "主营业务") s.mainbus = value;
        else if (key == "经营范围") s.scopeofbus = value;
    }
    if (!s.stockcode.empty()) {
        ReadDetail(s, detailDir);
        L.elem[++L.length] = s;
    }
}

void Print(const SqList& L, int pos, ostream& out) {
    if (pos < 1 || pos > L.length) return;
    const stock& s = L.elem[pos];

    out << "股票代码: " << s.stockcode << endl;
    out << "股票简称: " << s.indusname << endl;
    out << "英文名: " << s.sname << endl;
    out << "行业编码: " << s.briname << endl;
    out << "一级门类: " << s.pricate << endl;
    out << "二级门类: " << s.seccate << endl;
    out << "上市交易所: " << s.listexchange << endl;
    out << "公司全称: " << s.wholecompany << endl;
    out << "上市日期: " << s.launchdate << endl;
    out << "省份: " << s.provin << endl;
    out << "城市: " << s.city << endl;
    out << "法人: " << s.legalper << endl;
    out << "地址: " << s.addr << endl;
    out << "网址: " << s.url << endl;
    out << "邮箱: " << s.email << endl;
    out << "电话: " << s.callnum << endl;
    out << "主营业务: " << s.mainbus << endl;
    out << "经营范围: " << s.scopeofbus << endl;

    out << fixed << setprecision(3);
    for (int i = 0; i < s.detail_count; i++) {
        out << "日期: " << s.detail[i].date
            << " 开盘价: " << s.detail[i].openprice
            << " 收盘价: " << s.detail[i].closeprice
            << " 最高价: " << s.detail[i].highest
            << " 最低价: " << s.detail[i].lowest
            << " 成交量: " << s.detail[i].volume
            << " 成交额: " << s.detail[i].turnover
            << " 换手率: " << s.detail[i].changerate
            << " 涨跌幅: " << s.detail[i].risefallrate
            << " 涨跌额: " << s.detail[i].risefallamount
            << endl;
    }
}

int main() {
    int pos;
    cin >> pos;
    SqList L;
    InitList(L);
    ReadFile(L, "stocks.txt", "detail");
    Print(L, pos, cout);
    return 0;
}
