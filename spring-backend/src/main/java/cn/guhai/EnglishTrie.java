package cn.guhai;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.util.*;
@RestController
public class EnglishTrie {
 static class Node {int[] child=new int[53];Map<Character,Integer> extra=new TreeMap<>();List<Integer> records=new ArrayList<>();String prefix;Node(String p){Arrays.fill(child,-1);prefix=p;}}
 private int slot(char c){if(c>='A'&&c<='Z')return c-'A';if(c>='a'&&c<='z')return c-'a'+26;if(c==' ')return 52;if(c>=32&&c<127)return -1;throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"英文 Trie 仅支持 ASCII 名称");}
 @PostMapping("/api/course/trie") public Map<String,Object> search(@RequestBody JsonNode req){
  JsonNode keys=req.path("keys");if(!keys.isArray()||keys.size()>400)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"英文记录范围错误");
  List<Node> ns=new ArrayList<>();ns.add(new Node(""));long total=0;int r=0;
  for(JsonNode key:keys){String s=key.asText();if(s.length()>300)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"名称过长");int p=0;total+=s.length();for(char c:s.toCharArray()){int k=slot(c);int next=k>=0?ns.get(p).child[k]:ns.get(p).extra.getOrDefault(c,-1);if(next<0){next=ns.size();if(k>=0)ns.get(p).child[k]=next;else ns.get(p).extra.put(c,next);ns.add(new Node(ns.get(p).prefix+c));}p=next;}ns.get(p).records.add(r++);}
  List<Map<String,Object>> frames=new ArrayList<>();frames.add(frame("init",0,0,"",true,List.of()));int p=0,count=0;String prefix="";boolean exists=true;String target=req.path("target").asText();if(target.length()>300)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"前缀过长");
  for(char c:target.toCharArray()){int k=slot(c);int next=k>=0?ns.get(p).child[k]:ns.get(p).extra.getOrDefault(c,-1);count++;prefix+=c;frames.add(frame("compare",next<0?p:next,count,prefix,next>=0,next<0?List.of():ns.get(next).records));if(next<0){exists=false;break;}p=next;}
  List<Integer> matches=new ArrayList<>();if(exists)collect(ns,p,matches);Map<String,Object> end=new LinkedHashMap<>(frame(matches.isEmpty()?"notFound":"found",p,count,prefix,exists,matches));end.put("matches",matches);frames.add(end);
  List<Map<String,Object>> nodes=new ArrayList<>(),edges=new ArrayList<>();for(int i=0;i<ns.size();i++){Node n=ns.get(i);List<Integer> children=new ArrayList<>();for(int c:n.child)if(c>=0){children.add(c);edges.add(Map.of("source",i,"target",c));}for(int c:n.extra.values()){children.add(c);edges.add(Map.of("source",i,"target",c));}String label=n.prefix.isEmpty()?"ROOT":n.prefix.substring(n.prefix.length()-1);nodes.add(Map.of("id",i,"keys",List.of(label),"label",label,"prefix",n.prefix,"recordIndices",n.records,"children",children,"depth",n.prefix.length(),"totalNodes",ns.size()));}
  Map<String,Object> out=new LinkedHashMap<>();out.put("frames",frames);out.put("matches",matches);out.put("found",matches.isEmpty()?-1:matches.get(0));out.put("comparisons",count);out.put("asl",keys.isEmpty()?0:(double)total/keys.size());out.put("nodes",nodes);out.put("edges",edges);out.put("root",0);out.put("algorithm","trie");out.put("comparisonUnit","character");out.put("backend","Java / 53-child Trie + ASCII punctuation extension");return out;
 }
 private void collect(List<Node> ns,int p,List<Integer> out){out.addAll(ns.get(p).records);for(int c:ns.get(p).child)if(c>=0)collect(ns,c,out);for(int c:ns.get(p).extra.values())collect(ns,c,out);}
 private Map<String,Object> frame(String kind,int node,int count,String prefix,boolean exists,List<Integer> records){Map<String,Object> f=new LinkedHashMap<>();f.put("kind",kind);f.put("nodeId",node);f.put("comparisons",count);f.put("prefix",prefix);f.put("charIndex",count-1);f.put("exists",exists);f.put("active",records);f.put("visited",List.of());f.put("sourceFocus","trie."+kind);return f;}
}
