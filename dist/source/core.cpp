#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstring>
#include <functional>
#include <iostream>
#include <map>
#include <memory>
#include <numeric>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>
#include "json.hpp"
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define API EMSCRIPTEN_KEEPALIVE
#else
#define API
#endif
using json=nlohmann::json;
using namespace std;

// Records are represented by their input ordinal. Moving an ordinal represents
// moving the teacher's SortRecord/HeapRecord, not moving/copying price histories.
struct SortTrace {
 vector<double> input;
 vector<int> a, logical, sorted, results;
 int comparisons=0,moves=0,hole=-1,held=-1,heapSize=0,eventCount=0,stride=1,extractionCount=0,maxFrames=0,sampleEvery=1;
 bool tracing=true,windowed=false;
 int traceOffset=0,traceLimit=192;
 string algorithm,direction,task,phase="sort";
 json frames=json::array(), recursion=json::array(),chapters=json::array();
 int totalChapters=0;
 SortTrace(const json& req){
  input=req.at("values").get<vector<double>>();
  if(input.size()>4000)throw runtime_error("排序输入不得超过 4000 项");
  for(auto v:input)if(!isfinite(v))throw runtime_error("排序数据必须是有限数值");
  a.resize(input.size());iota(a.begin(),a.end(),0);logical=a;heapSize=a.size();
  tracing=req.value("trace",true);algorithm=req.value("algorithm",string("insert"));
  direction=req.value("direction",algorithm=="heap"?string("desc"):string("asc"));
  if(direction!="asc"&&direction!="desc")throw runtime_error("排序方向必须为 asc 或 desc");
  extractionCount=algorithm=="heap"?max(0,min(int(a.size()),req.value("topK",3))):int(a.size());
  task=algorithm=="heap"&&extractionCount<(int)a.size()?"top-k":"full-sort";
  stride=max(1,int(input.size()*input.size()/6000));
  maxFrames=req.value("maxFrames",0);if(maxFrames&&(maxFrames<2||maxFrames>12000))throw runtime_error("动画帧上限必须为 2 到 12000，或 0 表示原有策略");
  windowed=req.count("traceOffset")||req.count("traceLimit");traceOffset=req.value("traceOffset",0);traceLimit=req.value("traceLimit",192);
  if(windowed&&(traceOffset<0||traceOffset>1000000000||traceLimit<1||traceLimit>12000))throw runtime_error("轨迹窗口偏移必须非负，长度必须为 1 到 12000");
 }
 double val(int slot)const{return input[a[slot]];}
 bool before(double x,double y)const{return direction=="asc"?x<y:x>y;}
 bool beforeOrEqual(double x,double y)const{return !before(y,x);}
 vector<double> vals(const vector<int>& ids)const{vector<double> out;for(int x:ids)out.push_back(input[x]);return out;}
 int beginChapter(string kind,string label,int lo,int hi,json extra=json::object()){
  int id=totalChapters++;if(chapters.size()>=512)return -1;
  json item={{"id",id},{"kind",kind},{"label",label},{"event",eventCount+1},{"startEvent",eventCount+1},{"endEvent",eventCount+1},{"startOffset",eventCount},{"endOffset",eventCount+1},{"range",{lo,hi}}};
  for(auto i=extra.begin();i!=extra.end();++i)item[i.key()]=i.value();chapters.push_back(move(item));return id;
 }
 void endChapter(int id){if(id>=0){chapters[id]["endEvent"]=eventCount;chapters[id]["endOffset"]=eventCount;}}
 void emit(string kind,vector<int> active={},json extra=json::object(),bool force=false){
  ++eventCount;if(!tracing)return;
  if(windowed){
   const int ordinal=eventCount-1;
   if(ordinal<traceOffset||ordinal-traceOffset>=traceLimit)return;
  }else if(maxFrames){
   if(maxFrames==2&&kind!="init"&&kind!="done")return;
   while(frames.size()>=(size_t)(maxFrames-1)&&kind!="init"){
    sampleEvery*=2;json compact=json::array();
    for(const auto& old:frames)if(old.value("kind",string())=="init"||old.value("event",0)%sampleEvery==0)compact.push_back(old);
    if(compact.size()==frames.size()&&frames.size()==1)break;
    frames=move(compact);
   }
   if(kind!="init"&&kind!="done"&&eventCount%sampleEvery)return;
   if(kind=="done"&&frames.size()>=(size_t)maxFrames)frames.erase(frames.end()-1);
  }else if(!force&&stride>1&&(kind=="compare"||kind=="move")&&eventCount%stride)return;
  json f={{"kind",kind},{"values",vals(a)},{"order",logical},{"actualOrder",a},{"active",active},{"sorted",sorted},{"hole",hole},{"held",held>=0?json{{"value",input[held]},{"id",held}}:json(nullptr)},{"comparisons",comparisons},{"moves",moves},{"heapSize",heapSize},{"result",results},{"phase",phase},{"direction",direction},{"task",task},{"heapType",algorithm=="heap"?json(direction=="desc"?"max":"min"):json(nullptr)},{"codeLine",0},{"lo",0},{"hi",int(a.size())-1},{"event",eventCount}};
  if(algorithm=="quick")f["recursion"]=recursion;
  f["sourceFocus"]=algorithm+"."+kind;f["stage"]=phase;
  for(auto i=extra.begin();i!=extra.end();++i)f[i.key()]=i.value();
  frames.push_back(move(f));
 }
 void insertion(){
  for(int i=1;i<(int)a.size();i++){
   int chapter=beginChapter("insert-round","插入第 "+to_string(i+1)+" 项",0,i,{{"sourceFocus","insert.hold"},{"inputSlot",i}});
   int temp=a[i];held=temp;hole=i;logical[i]=-1;++moves;emit("hold",{i},{{"codeLine",49},{"lo",0},{"hi",i}},true);
   int j=i-1;
   while(j>=0){++comparisons;emit("compare",{j},{{"codeLine",54},{"hi",i}});if(beforeOrEqual(val(j),input[temp]))break;
    a[j+1]=a[j];logical[j+1]=a[j];logical[j]=-1;hole=j;++moves;emit("move",{j,j+1},{{"codeLine",57},{"hi",i}});--j;}
   a[j+1]=temp;logical[j+1]=temp;held=-1;hole=-1;++moves;sorted.resize(i+1);iota(sorted.begin(),sorted.end(),0);emit("place",{j+1},{{"codeLine",61},{"hi",i}},true);
   endChapter(chapter);
  }
 }
 int partition(int low,int high,int node){
  int chapter=beginChapter("quick-partition","分区 ["+to_string(low)+", "+to_string(high)+"]",low,high,{{"sourceFocus","quick.hold"},{"nodeId",node}});
  const int start=low,end=high,temp=a[low];held=temp;hole=low;logical[low]=-1;++moves;
  auto detail=[&](){return json{{"lo",low},{"hi",high},{"range",{start,end}},{"pivot",input[temp]},{"nodeId",node}};};
  emit("hold",{low},detail(),true);
  while(low<high){
   while(low<high){++comparisons;emit("compare",{high},detail());if(before(val(high),input[temp]))break;--high;}
   a[low]=a[high];++moves;
   if(low!=high){logical[low]=a[high];logical[high]=-1;hole=high;}
   emit("move",{low,high},detail());
   while(low<high){++comparisons;emit("compare",{low},detail());if(before(input[temp],val(low)))break;++low;}
   a[high]=a[low];++moves;
   if(low!=high){logical[high]=a[low];logical[low]=-1;hole=low;}
   emit("move",{low,high},detail());
  }
  a[low]=temp;logical[low]=temp;held=-1;hole=-1;++moves;sorted.push_back(low);
  recursion[node]["pivot"]=low;recursion[node]["state"]="partitioned";emit("partition",{low},detail(),true);endChapter(chapter);return low;
 }
 void quick(int lo,int hi,int parent=-1,int depth=0){
  if(lo>hi)return;int node=recursion.size();recursion.push_back({{"id",node},{"lo",lo},{"hi",hi},{"parent",parent},{"depth",depth},{"pivot",-1},{"state","active"}});
  if(lo==hi){sorted.push_back(lo);recursion[node]["pivot"]=lo;recursion[node]["state"]="done";emit("place",{lo},{{"range",{lo,hi}},{"lo",lo},{"hi",hi},{"nodeId",node}},true);return;}
  emit("split",{},{{"range",{lo,hi}},{"lo",lo},{"hi",hi},{"nodeId",node}},true);
  int p=partition(lo,hi,node);quick(lo,p-1,node,depth+1);quick(p+1,hi,node,depth+1);recursion[node]["state"]="done";
 }
 void adjust(int root,int size){
  int chapter=phase=="build"?beginChapter("heap-build","调整建堆根槽 "+to_string(root),0,size-1,{{"sourceFocus","heap.hold"},{"root",root}}):-1;
  int rc=a[root];held=rc;hole=root;logical[root]=-1;++moves;emit("hold",{root},{{"codeLine",41}},true);
  int s=root;
  for(int j=2*s+1;j<size;j=2*s+1){
   if(j+1<size){++comparisons;emit("compare",{j,j+1},{{"compareKind","children"},{"codeLine",47}});if(before(val(j+1),val(j)))++j;}
   ++comparisons;emit("compare",{s,j},{{"compareKind","held"},{"codeLine",54}});if(!before(val(j),input[rc]))break;
   a[s]=a[j];logical[s]=a[j];logical[j]=-1;hole=j;++moves;emit("move",{s,j},{{"codeLine",57}});s=j;
  }
  a[s]=rc;logical[s]=rc;held=-1;hole=-1;++moves;emit("place",{s},{{"codeLine",62}},true);
  endChapter(chapter);
 }
 void heap(int topK){
  phase="build";for(int s=int(a.size())/2-1;s>=0;--s)adjust(s,heapSize);emit("built",{},{{"codeLine",73}},true);phase="extract";
  for(int k=0;k<topK&&heapSize;k++){
   int chapter=beginChapter("heap-extract","提取第 "+to_string(k+1)+" 项并调整堆",0,heapSize-1,{{"sourceFocus","heap.pick"},{"rank",k+1}});
   results.push_back(a[0]);logical[0]=-1;hole=0;emit("pick",{0},{{"rank",k+1}},true);
   --heapSize;if(heapSize){a[0]=a[heapSize];logical[0]=a[0];logical[heapSize]=-1;hole=-1;emit("replaceRoot",{0,heapSize},{},true);adjust(0,heapSize);}else{logical[0]=-1;hole=-1;}
   endChapter(chapter);
  }
 }
 void mergeSort(int left,int right){
  if(left>=right)return;int mid=(left+right)/2;
  emit("split",{},{{"lo",left},{"mid",mid},{"hi",right}},true);mergeSort(left,mid);mergeSort(mid+1,right);
  int chapter=beginChapter("merge-round","合并 ["+to_string(left)+", "+to_string(right)+"]",left,right,{{"sourceFocus","merge.mergeCompare"},{"mid",mid}});
  vector<int> l(a.begin()+left,a.begin()+mid+1),r(a.begin()+mid+1,a.begin()+right+1),out;
  int i=0,j=0;
  auto detail=[&](){return json{{"lo",left},{"mid",mid},{"hi",right},{"left",vals(l)},{"right",vals(r)},{"out",vals(out)},{"leftOrder",l},{"rightOrder",r},{"outOrder",out},{"li",i},{"ri",j}};};
  while(i<(int)l.size()&&j<(int)r.size()){
   ++comparisons;emit("mergeCompare",{left+i,mid+1+j},detail());
   if(beforeOrEqual(input[l[i]],input[r[j]]))out.push_back(l[i++]);else out.push_back(r[j++]);emit("mergePick",{},detail());
  }
  while(i<(int)l.size()){out.push_back(l[i++]);emit("mergePick",{},detail());}
  while(j<(int)r.size()){out.push_back(r[j++]);emit("mergePick",{},detail());}
  for(int k=left;k<=right;k++){a[k]=out[k-left];logical[k]=a[k];++moves;emit("mergeWrite",{k},detail());}
  emit("place",{},detail(),true);
  endChapter(chapter);
 }
 json run(const json& req){
  emit("init",{}, {},true);
  if(algorithm=="insert")insertion();else if(algorithm=="quick")quick(0,int(a.size())-1);else if(algorithm=="merge")mergeSort(0,int(a.size())-1);else if(algorithm=="heap")heap(extractionCount);else throw runtime_error("未知排序算法");
  phase="done";if(algorithm!="heap"){results=a;sorted.resize(a.size());iota(sorted.begin(),sorted.end(),0);}emit("done",{}, {},true);
  json output={{"frames",frames},{"result",results},{"values",vals(results)},{"comparisons",comparisons},{"moves",moves},{"totalEvents",eventCount},{"traceEvery",windowed?1:maxFrames?sampleEvery:stride},{"traceTruncated",tracing&&frames.size()<(size_t)eventCount},{"maxFrames",maxFrames},{"algorithm",algorithm},{"direction",direction},{"task",task},{"heapType",algorithm=="heap"?json(direction=="desc"?"max":"min"):json(nullptr)},{"inputLength",input.size()},{"outputLength",results.size()},{"topK",extractionCount},{"traceWindow",windowed},{"capturedEvents",frames.size()}};
  output["traceContinuity"]=windowed?"contiguous-window":frames.size()==(size_t)eventCount?"contiguous":"sampled";
  output["chapters"]=chapters;output["totalChapters"]=totalChapters;output["chaptersTruncated"]=totalChapters>(int)chapters.size();
  if(windowed){int start=min(traceOffset,eventCount),end=start+frames.size();output["windowStart"]=start;output["windowEnd"]=end;output["hasMore"]=tracing&&end<eventCount;output["hasPrevious"]=start>0;output["requestedOffset"]=traceOffset;output["traceLimit"]=traceLimit;}
  return output;
 }
};

struct SearchTrace {
 vector<string> keys;string target,algorithm;vector<int> visited,order,matches;
 int comparisons=0,found=-1,hashIndex=-1,hitSlot=-1;double asl=0;
 json frames=json::array(),nodes=json::array(),edges=json::array(),buckets=json::array();
 bool tracing=true;int root=-1;
 SearchTrace(const json& req){keys=req.at("keys").get<vector<string>>();target=req.value("target",string());algorithm=req.value("algorithm",string("sequential"));tracing=req.value("trace",true);if(keys.size()>4000)throw runtime_error("查找输入不得超过4000项");order.resize(keys.size());iota(order.begin(),order.end(),0);}
 void emit(string kind,vector<int> active={},json extra=json::object()){
  if(!tracing)return;json f={{"kind",kind},{"sourceFocus",algorithm+"."+kind},{"stage",kind},{"active",active},{"visited",visited},{"comparisons",comparisons},{"nodeId",-1},{"range",{0,int(keys.size())-1}}};for(auto i=extra.begin();i!=extra.end();++i)f[i.key()]=i.value();frames.push_back(move(f));
 }
 void visit(int index,int node=-1,json extra=json::object()){++comparisons;if(index>=0)visited.push_back(index);extra["nodeId"]=node;emit("compare",index>=0?vector<int>{index}:vector<int>{},extra);}
 static int hash(const string& s){long long sum=0;for(size_t i=0;i<s.size();i++)sum+=(unsigned char)s[i]*(long long)(i*i);return int(sum%397);}
 void seq(){asl=keys.empty()?0:(keys.size()+1)/2.0;for(int i=0;i<(int)keys.size();i++){visit(i);if(keys[i]==target){found=i;break;}}}
 void binary(){
  for(int i=0;i<(int)order.size()-1;i++){bool swapped=false;for(int j=0;j<(int)order.size()-1-i;j++)if(keys[order[j]]>keys[order[j+1]]){swap(order[j],order[j+1]);swapped=true;}if(!swapped)break;}
  int low=0,high=int(order.size())-1;while(low<=high){int mid=(low+high)/2;visit(order[mid],mid,{{"range",{low,high}},{"mid",mid},{"position",mid}});if(keys[order[mid]]==target){found=order[mid];break;}if(keys[order[mid]]<target)low=mid+1;else high=mid-1;}
  long long total=0;for(int t=0;t<(int)order.size();t++){int l=0,h=order.size()-1;while(l<=h){++total;int m=(l+h)/2;if(m==t)break;if(m<t)l=m+1;else h=m-1;}}asl=keys.empty()?0:double(total)/keys.size();
 }
 void bst(){
  struct N{int rec,left=-1,right=-1,depth=1;};vector<N> ns;
  for(int r=0;r<(int)keys.size();r++){if(ns.empty()){ns.push_back({r});root=0;continue;}int p=0;while(true){if(keys[r]==keys[ns[p].rec])break;int next=keys[r]<keys[ns[p].rec]?ns[p].left:ns[p].right;if(next<0){int id=ns.size(),dep=ns[p].depth+1;if(keys[r]<keys[ns[p].rec])ns[p].left=id;else ns[p].right=id;ns.push_back({r,-1,-1,dep});break;}p=next;}}
  long long total=0;for(int i=0;i<(int)ns.size();i++){auto&n=ns[i];vector<int> children;if(n.left>=0)children.push_back(n.left);if(n.right>=0)children.push_back(n.right);nodes.push_back({{"id",i},{"keys",{keys[n.rec]}},{"recordIndices",{n.rec}},{"children",children},{"left",n.left},{"right",n.right},{"depth",n.depth}});for(int child:children)edges.push_back({{"source",i},{"target",child}});total+=n.depth;}
  asl=keys.empty()?0:double(total)/keys.size();int p=root;while(p>=0){auto&n=ns[p];visit(n.rec,p);if(keys[n.rec]==target){found=n.rec;break;}p=target<keys[n.rec]?n.left:n.right;}
 }
 void btree(){
  struct N{vector<int> rec;vector<int> child;int parent=-1;};vector<N> ns;
  auto loc=[&](int p,const string&key){int i=0;while(i<(int)ns[p].rec.size()&&key>keys[ns[p].rec[i]])++i;return i;};
  for(int r=0;r<(int)keys.size();r++){
   if(root<0){root=0;ns.push_back({{r},{-1,-1},-1});continue;}
   int p=root,i=0;bool duplicate=false;
   while(true){i=loc(p,keys[r]);if(i<(int)ns[p].rec.size()&&keys[r]==keys[ns[p].rec[i]]){duplicate=true;break;}if(ns[p].child[i]<0)break;p=ns[p].child[i];}
   if(duplicate)continue;int key=r,right=-1;
   while(true){i=loc(p,keys[key]);ns[p].rec.insert(ns[p].rec.begin()+i,key);ns[p].child.insert(ns[p].child.begin()+i+1,right);if(right>=0)ns[right].parent=p;if(ns[p].rec.size()<3)break;
    int up=ns[p].rec[1],parent=ns[p].parent;N rn{{ns[p].rec[2]},{ns[p].child[2],ns[p].child[3]},parent};int q=ns.size();ns.push_back(rn);for(int c:rn.child)if(c>=0)ns[c].parent=q;ns[p].rec.resize(1);ns[p].child.resize(2);
    if(parent<0){int nr=ns.size();ns.push_back({{up},{p,q},-1});ns[p].parent=ns[q].parent=nr;root=nr;break;}key=up;right=q;p=parent;
   }
  }
  vector<int> depth(ns.size());function<void(int,int)> dep=[&](int p,int d){if(p<0)return;depth[p]=d;for(int c:ns[p].child)dep(c,d+1);};dep(root,1);long long total=0,count=0;
  for(int p=0;p<(int)ns.size();p++){vector<string>ks;vector<int>ch;for(int r:ns[p].rec)ks.push_back(keys[r]);for(int c:ns[p].child)if(c>=0){ch.push_back(c);edges.push_back({{"source",p},{"target",c}});}nodes.push_back({{"id",p},{"keys",ks},{"recordIndices",ns[p].rec},{"children",ch},{"depth",depth[p]}});total+=(long long)depth[p]*ns[p].rec.size();count+=ns[p].rec.size();}asl=count?double(total)/count:0;
  int p=root;while(p>=0){++comparisons;int i=loc(p,target);for(int r:ns[p].rec)visited.push_back(r);emit("compare",ns[p].rec,{{"nodeId",p},{"keyPosition",i},{"comparisonUnit","node"}});if(i<(int)ns[p].rec.size()&&keys[ns[p].rec[i]]==target){found=ns[p].rec[i];break;}p=ns[p].child[i];}
 }
 void trie(){
  struct N{map<unsigned char,int> children;int rec=-1,depth=0;string prefix,label;};vector<N> ns(1);root=0;long long total=0;
  for(int r=0;r<(int)keys.size();r++){int p=0;total+=keys[r].size();for(unsigned char ch:keys[r]){if(ch>=128)continue;if(!ns[p].children.count(ch)){int id=ns.size();string pref=ns[p].prefix+char(ch);int d=ns[p].depth+1;ns[p].children[ch]=id;ns.push_back({{},-1,d,pref,string(1,char(ch))});}p=ns[p].children[ch];}ns[p].rec=r;}
  asl=keys.empty()?0:double(total)/keys.size();
  int p=0;bool exists=true;vector<int> path={0};string prefix;
  for(unsigned char ch:target){++comparisons;if(ch>=128){emit("compare",{},{{"nodeId",p},{"prefix",prefix},{"charIndex",comparisons-1},{"exists",false},{"unsupportedCharacter",true}});exists=false;break;}prefix+=char(ch);int next=ns[p].children.count(ch)?ns[p].children[ch]:-1;emit("compare",next>=0&&ns[next].rec>=0?vector<int>{ns[next].rec}:vector<int>{},{{"nodeId",next>=0?next:p},{"prefix",prefix},{"charIndex",comparisons-1},{"exists",next>=0}});if(next<0){exists=false;break;}p=next;path.push_back(p);}
  if(exists){function<void(int)> collect=[&](int id){if(ns[id].rec>=0)matches.push_back(ns[id].rec);for(auto e:ns[id].children)collect(e.second);};collect(p);if(!matches.empty())found=matches[0];}
  // Only the searched prefix's ancestors and siblings are needed for the
  // interactive diagram. NodeCount keeps the full actual trie size visible.
  set<int> visible(path.begin(),path.end());for(int id:path)for(auto e:ns[id].children)visible.insert(e.second);
  for(int id:visible){auto&n=ns[id];vector<int>ch;for(auto e:n.children)if(visible.count(e.second)){ch.push_back(e.second);edges.push_back({{"source",id},{"target",e.second}});}nodes.push_back({{"id",id},{"keys",{n.label}},{"label",n.label.empty()?"ROOT":n.label},{"prefix",n.prefix},{"recordIndices",n.rec>=0?vector<int>{n.rec}:vector<int>{}},{"children",ch},{"depth",n.depth},{"totalNodes",ns.size()}});}
 }
 void hashTable(bool chain){
  const int M=400;if(!chain&&keys.size()>M)throw runtime_error("线性探测表最多400项");vector<vector<int>>bs(M);vector<int>probe(M);
  for(int r=0;r<(int)keys.size();r++){int pos=hash(keys[r]);if(chain)bs[pos].insert(bs[pos].begin(),r);else{int count=1;while(!bs[pos].empty()){pos=(pos+1)%M;++count;}bs[pos]={r};probe[pos]=count;}}
  long long total=0;int count=0;for(int i=0;i<M;i++){buckets.push_back({{"index",i},{"records",bs[i]},{"probeLength",chain?int(bs[i].size()):probe[i]}});if(chain){for(int j=0;j<(int)bs[i].size();j++){total+=j+1;++count;}}else if(!bs[i].empty()){total+=probe[i];++count;}}
  asl=count?double(total)/count:0;hashIndex=hash(target);int pos=hashIndex;
  if(chain){for(int r:bs[pos]){visit(r,pos,{{"slot",pos}});if(keys[r]==target){found=r;hitSlot=pos;break;}}}else{int step=0;while(!bs[pos].empty()&&step<M){int r=bs[pos][0];visit(r,pos,{{"slot",pos}});if(keys[r]==target){found=r;hitSlot=pos;break;}pos=(pos+1)%M;++step;}if(found<0)emit("empty",{},{{"slot",pos}});}
 }
 json run(){
  emit("init");if(algorithm=="sequential")seq();else if(algorithm=="binary")binary();else if(algorithm=="bst")bst();else if(algorithm=="btree")btree();else if(algorithm=="trie")trie();else if(algorithm=="hashLinear")hashTable(false);else if(algorithm=="hashChain")hashTable(true);else throw runtime_error("未知查找算法");
  if(matches.empty()&&found>=0)matches.push_back(found);emit(found>=0?"found":"notFound",found>=0?vector<int>{found}:vector<int>{},{{"found",found},{"matches",matches},{"slot",hitSlot},{"nodeId",frames.empty()?-1:frames.back().value("nodeId",-1)}});
  return {{"frames",frames},{"found",found},{"matches",matches},{"comparisons",comparisons},{"asl",asl},{"nodes",nodes},{"edges",edges},{"root",root},{"buckets",buckets},{"hashIndex",hashIndex},{"hitSlot",hitSlot},{"sortedIndices",order},{"algorithm",algorithm},{"comparisonUnit",algorithm=="btree"?"node":"key"}};
 }
};

int charLen(const string&s,int p){unsigned char c=s[p];return c<0x80?1:(c&0xe0)==0xc0?2:(c&0xf0)==0xe0?3:4;}
int charIndex(const string&s,int byte){int i=0,n=0;while(i<byte&&i<(int)s.size()){int len=charLen(s,i);if(i+len>byte)break;i+=len;++n;}return n;}
int advanceChars(const string&s,int p,int k){for(int i=0;i<k&&p<(int)s.size();i++)p+=charLen(s,p);return p;}
int retreatChars(const string&s,int p,int k){for(int i=0;i<k&&p>0;i++){--p;while(p>0&&((unsigned char)s[p]&0xc0)==0x80)--p;}return p;}
int plainBF(const string&s,const string&t,int pos=0){if(t.empty())return pos;if(pos>=(int)s.size())return -1;int i=pos,j=0;while(i<(int)s.size()&&j<(int)t.size()){if(s[i]==t[j]){++i;++j;}else{i=i-j+1;j=0;}}return j==(int)t.size()?i-j:-1;}
vector<string> unicodeChars(const string& s){vector<string> out;for(int p=0;p<(int)s.size();){int n=min(charLen(s,p),int(s.size())-p);out.push_back(s.substr(p,n));p+=n;}return out;}
struct TextTrace {
 const string& text;
 bool tracing,wildcardPatterns,windowed=false;
 int traceOffset=0,traceLimit=192;
 int maxFrames,comparisons=0,wildcardSteps=0,totalEvents=0,attempt=0,hits=0,ruleIndex=-1,patternIndex=-1;
 bool truncated=false;
 json frames=json::array(),patterns=json::array(),ranges=json::array();
 map<string,int> patternIds;
 TextTrace(const string& s,const json& req):text(s),tracing(req.value("trace",true)),wildcardPatterns(req.value("type",string())=="entity"),maxFrames(req.value("maxFrames",4000)){
  if(text.size()>30000)throw runtime_error("匹配文本不得超过 30000 字节");
  if(maxFrames<2||maxFrames>12000)throw runtime_error("文本动画帧上限必须为 2 到 12000");
  windowed=req.count("traceOffset")||req.count("traceLimit");traceOffset=req.value("traceOffset",0);traceLimit=req.value("traceLimit",192);
  if(windowed&&(traceOffset<0||traceOffset>1000000000||traceLimit<1||traceLimit>12000))throw runtime_error("轨迹窗口偏移必须非负，长度必须为 1 到 12000");
 }
 int patternId(const string& pattern){
  if(pattern.size()>3000)throw runtime_error("模式串不得超过 3000 字节");
  auto old=patternIds.find(pattern);if(old!=patternIds.end())return old->second;
  int id=patterns.size();auto chars=unicodeChars(pattern);json tokens=json::array();
  for(const auto& ch:chars)tokens.push_back({{"text",ch},{"wildcard",wildcardPatterns&&ch=="*"}});
  patterns.push_back({{"id",id},{"text",pattern},{"chars",chars},{"tokens",tokens}});patternIds[pattern]=id;return id;
 }
 json range(int a,int b,string role="matched")const{return {{"start",charIndex(text,a)},{"end",charIndex(text,b)},{"byteStart",a},{"byteEnd",b},{"role",role}};}
 void emit(string kind,string stage,const string& pattern,int ti,int pi,int base,bool match=false,bool restart=false,json extra=json::object(),string focus=""){
  ++totalEvents;if(!tracing)return;
  if(windowed){
   const int ordinal=totalEvents-1;
   if(ordinal<traceOffset||ordinal-traceOffset>=traceLimit)return;
  }else if(kind!="done"&&frames.size()>=(size_t)(maxFrames-1)){truncated=true;return;}
  int pid=patternId(pattern);
  json frame={{"kind",kind},{"stage",stage},{"sourceFocus",focus.empty()?stage+"."+kind:focus},
   {"pattern",pattern},{"patternId",pid},{"ti",charIndex(text,max(0,ti))},{"pi",charIndex(pattern,max(0,pi))},
   {"byteTi",ti},{"bytePi",pi},{"offset",charIndex(text,max(0,base))},{"byteOffset",base},
   {"match",match},{"restart",restart},{"attempt",attempt},{"ruleIndex",ruleIndex},{"patternIndex",patternIndex},
   {"comparisons",comparisons},{"wildcardSteps",wildcardSteps},{"hits",hits},{"matchedRanges",ranges},{"event",totalEvents}};
  for(auto i=extra.begin();i!=extra.end();++i)frame[i.key()]=i.value();frames.push_back(move(frame));
 }
 // The teacher BF control flow, instrumented at each actual byte comparison.
 int findBF(const string& pattern,int start,const string& stage){
  patternId(pattern);int i=start,j=0;++attempt;ranges=json::array();
  emit("attempt",stage,pattern,i,j,start,false,false,{},"bf.attempt");
  if(pattern.empty())return start;
  if(start>=(int)text.size())return -1;
  while(i<(int)text.size()&&j<(int)pattern.size()){
   ++comparisons;bool equal=text[i]==pattern[j];int base=i-j;
   ranges=json::array();if(j>0)ranges.push_back(range(base,i));
   emit("compare",stage,pattern,i,j,base,equal,false,{},"bf.compare");
   if(equal){++i;++j;}
   else{i=i-j+1;j=0;++attempt;ranges=json::array();emit("restart",stage,pattern,i,j,i,false,true,{},"bf.restart");}
  }
  if(j==(int)pattern.size()){ranges=json::array({range(i-j,i)});emit("boundary-found",stage,pattern,i,j,i-j,true,false,{{"start",charIndex(text,i-j)},{"end",charIndex(text,i)}},"bf.boundary-found");return i-j;}
  emit("not-found",stage,pattern,i,j,max(0,i-j),false,false,{},"bf.not-found");return -1;
 }
 vector<int> findAll(const string& pattern,const string& stage){
  vector<int> positions;if(pattern.empty())return positions;patternId(pattern);int start=0;
  while(start+(int)pattern.size()<=(int)text.size()&&positions.size()<4096){int p=findBF(pattern,start,stage);if(p<0)break;positions.push_back(p);start=p+1;}
  return positions;
 }
 json result(){
  json out={{"frames",frames},{"text",text},{"textChars",unicodeChars(text)},{"patterns",patterns},{"comparisons",comparisons},{"comparisonUnit","byte"},{"wildcardSteps",wildcardSteps},{"totalEvents",totalEvents},{"traceTruncated",windowed?tracing&&frames.size()<(size_t)totalEvents:truncated},{"maxFrames",maxFrames},{"capturedEvents",frames.size()},{"traceWindow",windowed},{"traceEvery",1},{"traceContinuity",windowed?"contiguous-window":truncated?"prefix-with-terminal":"contiguous"}};
  if(windowed){int start=min(traceOffset,totalEvents),end=start+frames.size();out["windowStart"]=start;out["windowEnd"]=end;out["hasMore"]=tracing&&end<totalEvents;out["hasPrevious"]=start>0;out["requestedOffset"]=traceOffset;out["traceLimit"]=traceLimit;}
  else if(truncated){out["prefixEnd"]=frames.size()>1?frames[frames.size()-2].value("event",0):0;out["terminalEvent"]=totalEvents;}
  return out;
 }
 void attach(json& output){auto meta=result();for(auto i=meta.begin();i!=meta.end();++i)output[i.key()]=i.value();}
};
json bf(const json&req){
 string s=req.value("text",string()),t=req.value("pattern",string());TextTrace trace(s,req);trace.patternId(t);
 int start=max(0,req.value("pos",0));vector<int>bytes,positions;
 trace.emit("init","bf",t,start,0,start,false,false,{},"bf.init");
 if(t.empty()){bytes.push_back(start);positions.push_back(charIndex(s,start));trace.hits=1;}
 else while(start+(int)t.size()<=(int)s.size()){
  int p=trace.findBF(t,start,"bf");if(p<0)break;
  bytes.push_back(p);positions.push_back(charIndex(s,p));++trace.hits;
  trace.ranges=json::array({trace.range(p,p+t.size())});
  trace.emit("found","bf",t,p+t.size(),t.size(),p,true,false,{{"start",charIndex(s,p)},{"end",charIndex(s,p+t.size())}},"bf.found");
  if(!req.value("all",true))break;start=p+1;
 }
 trace.emit("done","bf",t,s.size(),t.size(),0,!positions.empty(),false,{},"bf.done");
 json output={{"positions",positions},{"bytePositions",bytes},{"result",positions.empty()?-1:positions[0]}};trace.attach(output);return output;
}
json entity(const json&req){
 string s=req.value("text",string()),r=req.value("rule",string());TextTrace trace(s,req);trace.patternId(r);json entities=json::array();
 trace.emit("init","rule",r,0,0,0,false,false,{},"entity.rule");
 size_t first=r.find('*'),last=r.rfind('*');
 if(first==string::npos){trace.emit("done","rule",r,0,0,0,false,false,{{"reason","missing-wildcard"}},"entity.done");json out={{"entities",entities},{"found",false}};trace.attach(out);return out;}
 string left=r.substr(0,first),right=r.substr(last+1);int k=last-first+1;
 auto save=[&](int a,int b,int base,int offset,bool clipped){
  json hit={{"text",s.substr(a,b-a)},{"start",charIndex(s,a)},{"end",charIndex(s,b)},{"byteStart",a},{"byteEnd",b}};
  entities.push_back(hit);++trace.hits;trace.ranges=json::array({trace.range(a,b,"entity")});
  trace.emit("found","entity",r,b,last+1,base,true,false,{{"start",charIndex(s,a)},{"end",charIndex(s,b)},{"entity",hit},{"offset",offset},{"clippedWildcard",clipped}},"entity.found");
 };
 // Character advancement is not a literal-byte comparison. Track it separately.
 auto advance=[&](int a,int base,int offset){
  int b=a,consumed=0;trace.ranges=json::array();
  while(consumed<k&&b<(int)s.size()){
   int old=b;b+=charLen(s,b);++trace.wildcardSteps;
   trace.ranges=json::array({trace.range(a,b,"wildcard")});
   trace.emit("wildcard","wildcard",r,old,first+consumed,base,true,false,{{"offset",offset},{"wildcardIndex",consumed},{"wildcardRequested",k},{"wildcardConsumed",consumed+1}},"entity.wildcard");++consumed;
  }
  return b;
 };
 if(!left.empty()){
  int start=0;
  while(true){
   int p=trace.findBF(left,start,"left-boundary");if(p<0)break;
   int a=p+left.size(),offset=charIndex(s,p),b=advance(a,p,offset);bool equal=true;
   if(b>a){
    trace.patternId(right);
    for(int j=0;j<(int)right.size();++j){
     if(b+j>=(int)s.size()){equal=false;trace.emit("mismatch","right-boundary",r,b+j,last+1+j,p,false,false,{{"reason","text-end"}},"entity.right-compare");break;}
     ++trace.comparisons;bool match=s[b+j]==right[j];
     trace.ranges=json::array({trace.range(p,a,"left-boundary"),trace.range(a,b,"wildcard"),trace.range(b,b+j,"right-boundary")});
     trace.emit("compare","right-boundary",r,b+j,last+1+j,p,match,false,{},"entity.right-compare");if(!match){equal=false;break;}
    }
    if(equal)save(a,b,p,offset,charIndex(s,b)-charIndex(s,a)<k);
   }
   start=p+charLen(s,p);trace.ranges=json::array();trace.emit("restart","next-entity",r,start,0,start,false,true,{},"entity.next");
  }
 }else if(!right.empty()){
  int start=0;
  while(true){
   int p=trace.findBF(right,start,"right-boundary");if(p<0)break;
   int a=p,consumed=0,offset=charIndex(s,p)-k;
   while(consumed<k&&a>0){
    --a;while(a>0&&((unsigned char)s[a]&0xc0)==0x80)--a;++trace.wildcardSteps;
    trace.ranges=json::array({trace.range(a,p,"wildcard")});
    trace.emit("wildcard","wildcard",r,a,k-consumed-1,a,true,false,{{"offset",offset},{"wildcardIndex",k-consumed-1},{"wildcardRequested",k},{"wildcardConsumed",consumed+1},{"backward",true}},"entity.wildcard-backward");++consumed;
   }
   if(p>a)save(a,p,a,offset,consumed<k);
   start=p+charLen(s,p);trace.ranges=json::array();trace.emit("restart","next-entity",r,start,0,start,false,true,{},"entity.next");
  }
 }else if(!s.empty()){int b=advance(0,0,0);if(b)save(0,b,0,0,charIndex(s,b)<k);}
 trace.emit("done","entity",r,s.size(),r.size(),0,!entities.empty(),false,{},"entity.done");
 json out={{"entities",entities},{"found",!entities.empty()},{"left",left},{"right",right},{"wildcards",k}};trace.attach(out);return out;
}
vector<int> allBF(const string&s,const string&t){vector<int>out;if(t.empty())return out;int start=0;while(start+(int)t.size()<=(int)s.size()&&out.size()<4096){int p=plainBF(s,t,start);if(p<0)break;out.push_back(p);start=p+1;}return out;}
json relation(const json&req){
 string s=req.value("text",string()),a=req.value("entity1",string()),b=req.value("entity2",string());TextTrace trace(s,req);trace.patternId(a);trace.patternId(b);json triples=json::array();
 trace.emit("init","relation",a,0,0,0,false,false,{},"relation.init");
 if(a.empty()||b.empty()){trace.emit("done","relation",a,0,0,0,false,false,{{"reason","empty-entity"}},"relation.done");json out={{"triples",triples}};trace.attach(out);return out;}
 auto aa=trace.findAll(a,"entity1"),bb=trace.findAll(b,"entity2");
 json rules=req.value("rules",json::array());if(!rules.is_array()||rules.size()>256)throw runtime_error("关系规则组必须为数组且不超过 256 组");
 for(int p:aa){
  int begin=p+a.size();
  for(int q:bb){
   if(q<begin)continue;
   trace.ranges=json::array({trace.range(p,begin,"entity1"),trace.range(q,q+b.size(),"entity2")});
   trace.emit("pair","pair",b,q,0,q,true,false,{{"start",charIndex(s,p)},{"end",charIndex(s,q+b.size())},{"betweenStart",charIndex(s,begin)},{"betweenEnd",charIndex(s,q)}},"relation.pair");
   for(int ri=0;ri<(int)rules.size();++ri){
    const auto& rule=rules[ri];trace.ruleIndex=ri;bool hit=false;
    json patterns=rule.value("rules",rule.value("rule",json::array()));if(patterns.is_string())patterns=json::array({patterns});
    if(!patterns.is_array()||patterns.size()>256)throw runtime_error("每组关系规则不得超过 256 个模式");
    for(int pi=0;pi<(int)patterns.size();++pi){
     const auto& v=patterns[pi];if(!v.is_string()||v.get<string>().empty())continue;
     string pattern=v.get<string>();trace.patternId(pattern);trace.patternIndex=pi;++trace.attempt;
     trace.ranges=json::array({trace.range(p,begin,"entity1"),trace.range(q,q+b.size(),"entity2")});
     bool equal=q-begin==(int)pattern.size();
     trace.emit("rule","rule-compare",pattern,begin,0,begin,equal,false,{{"relation",rule.value("relation",string())},{"lengthEqual",equal},{"betweenStart",charIndex(s,begin)},{"betweenEnd",charIndex(s,q)}},"relation.rule-length");
     if(equal)for(int j=0;j<(int)pattern.size();++j){
      ++trace.comparisons;bool match=s[begin+j]==pattern[j];
      trace.ranges=json::array({trace.range(p,begin,"entity1"),trace.range(begin,begin+j,"matched"),trace.range(q,q+b.size(),"entity2")});
      trace.emit("compare","rule-compare",pattern,begin+j,j,begin,match,false,{{"relation",rule.value("relation",string())}},"relation.rule-compare");if(!match){equal=false;break;}
     }
     if(equal)hit=true;
     else trace.emit("mismatch","rule-compare",pattern,begin,0,begin,false,false,{{"lengthEqual",q-begin==(int)pattern.size()}},"relation.rule-mismatch");
    }
    if(hit){
     json triple={{"subject",a},{"relation",rule.value("relation",string())},{"object",b},{"start",charIndex(s,p)},{"end",charIndex(s,q+(int)b.size())}};
     triples.push_back(triple);++trace.hits;
     trace.ranges=json::array({trace.range(p,begin,"entity1"),trace.range(begin,q,"relation"),trace.range(q,q+b.size(),"entity2")});
     trace.emit("found","relation",s.substr(begin,q-begin),q,q-begin,begin,true,false,{{"start",charIndex(s,p)},{"end",charIndex(s,q+b.size())},{"triple",triple}},"relation.found");
    }
   }
   break; // Teacher semantics: only the nearest subsequent entity2 for each entity1.
  }
 }
 trace.emit("done","relation",a,s.size(),a.size(),0,!triples.empty(),false,{},"relation.done");
 json out={{"triples",triples},{"found",!triples.empty()},{"entity1BytePositions",aa},{"entity2BytePositions",bb},{"matchLimit",4096}};trace.attach(out);return out;
}
json neighbors(const json&req){
 const auto entities=req.at("entities"),triples=req.at("triples");
 map<string,int> index;int target=-1;string query=req.value("entity",string());
 for(int i=0;i<(int)entities.size();i++){string id=entities[i].at("id").get<string>();index[id]=i;if(target<0&&(query==id||query==entities[i].value("name",string())))target=i;}
 struct Arc{int other,edge;};vector<vector<Arc>> adjacency(entities.size());int arcCount=0;
 for(int e=0;e<(int)triples.size();e++){string a=triples[e].value("source",string()),b=triples[e].value("target",string());if(!index.count(a)||!index.count(b))continue;int u=index[a],v=index[b];adjacency[u].insert(adjacency[u].begin(),{v,e});adjacency[v].insert(adjacency[v].begin(),{u,e});arcCount+=2;}
 vector<string> stockIds;json evidence=json::array();
 const vector<string> relationOrder={"主营业务为","具有注册地址","位于城市","位于省份","属于行业二级类","属于行业大类","具有行业编码","上市于","所属机构"};
 if(target>=0){for(int v=0;v<(int)entities.size();v++){
  if(v==target||entities[v].value("type",string())!="股票简称")continue;bool linked=false;for(auto a:adjacency[v])if(a.other==target){linked=true;break;}if(!linked)continue;
  stockIds.push_back(entities[v].at("id").get<string>());
  for(const auto&r:relationOrder)for(auto a:adjacency[v])if(triples[a.edge].value("relation",string())==r)evidence.push_back(triples[a.edge]);
 }}
 return{{"found",target>=0},{"targetId",target>=0?entities[target].at("id").get<string>():string()},{"stockIds",stockIds},{"triples",evidence},{"vertexCount",entities.size()},{"arcCount",arcCount}};
}
// New graph exploration extensions. The teacher's one-hop neighbors() above
// remains unchanged. These operations use undirected, unweighted BFS; an edge
// expresses a supplied relationship, never financial causality or influence.
struct GraphModel {
 struct Arc { int other,edge; };
 json entities,triples;
 map<string,int> index;
 vector<vector<Arc>> adjacency;
 vector<int> validEdges;
 int invalidEdges=0,filteredEdges=0;
 bool filtered=false;
 set<string> relations;

 explicit GraphModel(const json& req):entities(req.at("entities")),triples(req.at("triples")) {
  if(!entities.is_array()||!triples.is_array())throw runtime_error("图实体与关系必须为数组");
  if(entities.size()>10000||triples.size()>50000)throw runtime_error("图输入超过 10000 个实体或 50000 条关系");
  filtered=req.count("relations");
  if(filtered)for(const auto& r:req.at("relations"))relations.insert(r.get<string>());
  adjacency.resize(entities.size());
  for(int i=0;i<(int)entities.size();++i){
   string id=entities[i].at("id").get<string>();
   if(id.empty()||index.count(id))throw runtime_error("实体 ID 必须非空且唯一");
   index[id]=i;
  }
  set<string> edgeIds;
  for(int e=0;e<(int)triples.size();++e){
   string id=triples[e].at("id").get<string>();
   if(id.empty()||!edgeIds.insert(id).second)throw runtime_error("关系 ID 必须非空且唯一");
   string a=triples[e].value("source",string()),b=triples[e].value("target",string());
   if(!index.count(a)||!index.count(b)){++invalidEdges;continue;}
   if(filtered&&!relations.count(triples[e].value("relation",string()))){++filteredEdges;continue;}
   int u=index[a],v=index[b];
   // Match the teacher adjacency-list's head insertion order.
   adjacency[u].insert(adjacency[u].begin(),{v,e});
   adjacency[v].insert(adjacency[v].begin(),{u,e});
   validEdges.push_back(e);
  }
 }
 string id(int v)const{return entities[v].at("id").get<string>();}
 string edgeId(int e)const{return triples[e].at("id").get<string>();}
 int locate(const string& value)const{auto p=index.find(value);return p==index.end()?-1:p->second;}
 vector<string> ids(const vector<int>& items)const{vector<string> out;for(int v:items)out.push_back(id(v));return out;}
 vector<string> edgeIds(const vector<int>& items)const{vector<string> out;for(int e:items)out.push_back(edgeId(e));return out;}
 json metadata()const{
  return {{"directed",false},{"weighted",false},{"algorithm","bfs"},
   {"semantics","unweighted-undirected-relationship"},{"vertexCount",entities.size()},
   {"inputEdgeCount",triples.size()},{"edgeCount",validEdges.size()},
   {"arcCount",validEdges.size()*2},{"invalidEdgeCount",invalidEdges},
   {"filteredEdgeCount",filteredEdges},{"relationFilterActive",filtered},
   {"relations",vector<string>(relations.begin(),relations.end())}};
 }
 json subgraph(const vector<int>& vertices)const{
  set<int> included(vertices.begin(),vertices.end());
  vector<int> selectedEdges;json nodes=json::array(),edges=json::array(),lists=json::array();
  for(int e:validEdges){int u=index.at(triples[e].at("source").get<string>()),v=index.at(triples[e].at("target").get<string>());if(included.count(u)&&included.count(v)){selectedEdges.push_back(e);edges.push_back(triples[e]);}}
  for(int v:vertices){
   nodes.push_back(entities[v]);json arcs=json::array();
   for(auto a:adjacency[v])if(included.count(a.other))arcs.push_back({{"targetId",id(a.other)},{"edgeId",edgeId(a.edge)},{"relation",triples[a.edge].value("relation",string())}});
   lists.push_back({{"id",id(v)},{"arcs",arcs},{"degree",adjacency[v].size()},{"visibleDegree",arcs.size()}});
  }
  return {{"nodeIds",ids(vertices)},{"edgeIds",edgeIds(selectedEdges)},{"nodes",nodes},{"edges",edges},{"adjacency",lists},{"returnedNodeCount",vertices.size()},{"returnedEdgeCount",selectedEdges.size()}};
 }
};
int graphLimit(const json& req,int fallback){int n=req.value("nodeLimit",req.value("limit",fallback));if(n<1||n>10000)throw runtime_error("图节点上限必须在 1 到 10000 之间");return n;}

json graphExpand(const json& req){
 GraphModel graph(req);int hops=req.value("hops",1),limit=graphLimit(req,120);
 if(hops<0||hops>2)throw runtime_error("展开层数仅支持 0、1 或 2");
 string query=req.value("entityId",string());int start=graph.locate(query);
 vector<int> depth(graph.entities.size(),-1),parent(graph.entities.size(),-1),parentEdge(graph.entities.size(),-1),order;
 int expanded=0,examined=0;json frames=json::array();bool tracing=req.value("trace",true);
 if(start>=0){depth[start]=0;order.push_back(start);}
 for(size_t head=0;head<order.size();++head){
  int u=order[head];
  if(tracing&&head<(size_t)limit)frames.push_back({{"kind","visit"},{"nodeId",graph.id(u)},{"depth",depth[u]},{"visitedCount",order.size()},{"examinedArcs",examined}});
  if(depth[u]>=hops)continue;++expanded;
  for(auto a:graph.adjacency[u]){++examined;if(depth[a.other]>=0)continue;depth[a.other]=depth[u]+1;parent[a.other]=u;parentEdge[a.other]=a.edge;order.push_back(a.other);}
 }
 vector<int> visible(order.begin(),order.begin()+min(order.size(),size_t(limit)));
 json result=graph.metadata(),subgraph=graph.subgraph(visible),depths=json::array();
 for(auto i=subgraph.begin();i!=subgraph.end();++i)result[i.key()]=i.value();
 for(int v:visible)depths.push_back({{"id",graph.id(v)},{"depth",depth[v]},{"parentId",parent[v]>=0?graph.id(parent[v]):string()},{"edgeId",parentEdge[v]>=0?graph.edgeId(parentEdge[v]):string()}});
 result["found"]=start>=0;result["status"]=start>=0?"found":"unknown-entity";result["entityId"]=query;
 result["hops"]=hops;result["nodeLimit"]=limit;result["depths"]=depths;
 result["discoveryOrder"]=graph.ids(visible);result["visitedCount"]=order.size();result["reachableCount"]=order.size();
 result["expandedCount"]=expanded;result["examinedArcs"]=examined;result["omittedNodeCount"]=order.size()-visible.size();
 result["truncated"]=visible.size()<order.size();result["complete"]=true;result["frames"]=frames;result["traceLimited"]=tracing&&visible.size()<order.size();
 return result;
}

json graphPath(const json& req){
 GraphModel graph(req);int limit=graphLimit(req,2000);
 string from=req.value("fromId",string()),to=req.value("toId",string());
 int start=graph.locate(from),finish=graph.locate(to),expanded=0,examined=0;
 vector<int> depth(graph.entities.size(),-1),parent(graph.entities.size(),-1),parentEdge(graph.entities.size(),-1),order;
 set<int> omitted;bool found=false,truncated=false,tracing=req.value("trace",true);json frames=json::array();
 if(start>=0&&finish>=0){
  depth[start]=0;order.push_back(start);found=start==finish;
  for(size_t head=0;head<order.size()&&!found;++head){
   int u=order[head];++expanded;
   if(tracing)frames.push_back({{"kind","visit"},{"nodeId",graph.id(u)},{"depth",depth[u]},{"visitedCount",order.size()},{"examinedArcs",examined}});
   for(auto a:graph.adjacency[u]){
    ++examined;if(depth[a.other]>=0)continue;
    if(order.size()>=(size_t)limit){omitted.insert(a.other);truncated=true;continue;}
    depth[a.other]=depth[u]+1;parent[a.other]=u;parentEdge[a.other]=a.edge;order.push_back(a.other);
    if(tracing)frames.push_back({{"kind","discover"},{"nodeId",graph.id(a.other)},{"parentId",graph.id(u)},{"edgeId",graph.edgeId(a.edge)},{"depth",depth[a.other]},{"visitedCount",order.size()},{"examinedArcs",examined}});
    if(a.other==finish){found=true;break;}
   }
  }
 }
 vector<int> pathNodes,pathEdges;
 if(found){for(int v=finish;v>=0;v=parent[v]){pathNodes.push_back(v);if(parentEdge[v]>=0)pathEdges.push_back(parentEdge[v]);}reverse(pathNodes.begin(),pathNodes.end());reverse(pathEdges.begin(),pathEdges.end());}
 json result=graph.metadata(),nodes=json::array(),edges=json::array();
 for(int v:pathNodes)nodes.push_back(graph.entities[v]);for(int e:pathEdges)edges.push_back(graph.triples[e]);
 string status=found?"found":start<0||finish<0?"unknown-entity":truncated?"limit-reached":"not-found";
 if(tracing)frames.push_back({{"kind",found?"found":"done"},{"nodeId",found?to:string()},{"visitedCount",order.size()},{"examinedArcs",examined},{"status",status}});
 result["found"]=found;result["status"]=status;result["fromId"]=from;result["toId"]=to;result["nodeLimit"]=limit;
 result["pathNodeIds"]=graph.ids(pathNodes);result["pathEdgeIds"]=graph.edgeIds(pathEdges);
 result["nodeIds"]=graph.ids(pathNodes);result["edgeIds"]=graph.edgeIds(pathEdges);result["nodes"]=nodes;result["edges"]=edges;
 result["distance"]=found?int(pathEdges.size()):-1;result["visitedIds"]=graph.ids(order);result["discoveryOrder"]=graph.ids(order);
 result["visitedCount"]=order.size();result["expandedCount"]=expanded;result["examinedArcs"]=examined;
 result["returnedNodeCount"]=pathNodes.size();result["returnedEdgeCount"]=pathEdges.size();result["omittedCandidateCount"]=omitted.size();
 result["truncated"]=truncated;result["complete"]=!truncated;result["frames"]=frames;
 return result;
}

json dispatch(const json&req){string type=req.value("type",string());if(type=="sort")return SortTrace(req).run(req);if(type=="search")return SearchTrace(req).run();if(type=="bf")return bf(req);if(type=="entity")return entity(req);if(type=="relation")return relation(req);if(type=="neighbors")return neighbors(req);if(type=="graphExpand")return graphExpand(req);if(type=="graphPath")return graphPath(req);throw runtime_error("未知运行类型");}
extern "C" API const char* run_json(const char* request){static string output;try{auto input=json::parse(request);auto started=chrono::steady_clock::now();auto result=dispatch(input);auto stopped=chrono::steady_clock::now();result["elapsedUs"]=chrono::duration<double,micro>(stopped-started).count();result["timingScope"]=input.value("trace",true)?"native-kernel-including-trace":"native-kernel";output=result.dump();}catch(const exception&e){output=json{{"error",e.what()}}.dump();}return output.c_str();}
#ifndef __EMSCRIPTEN__
int main(){string line;while(getline(cin,line))cout<<run_json(line.c_str())<<'\n';}
#endif
