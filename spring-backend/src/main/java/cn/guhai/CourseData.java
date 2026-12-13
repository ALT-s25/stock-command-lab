package cn.guhai;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import org.springframework.web.server.ResponseStatusException;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

@RestController
public class CourseData {
 private final ObjectMapper json=new ObjectMapper();
 private final JsonNode original;
 private ObjectNode edits;
 private final Path directory=Path.of(System.getProperty("guhai.data-dir",".local/course"));
 public CourseData() throws Exception {
  try(var in=getClass().getResourceAsStream("/course-data.json")){original=json.readTree(in);}
  // Load the supplied TXT records into an ordered array; JSON supplies display metadata only.
  Map<String,JsonNode> metadata=new HashMap<>();for(JsonNode s:original.path("stocks"))metadata.put(s.path("id").asText(),s);
  ArrayNode table=json.createArrayNode();String stockText;
  try(var in=getClass().getResourceAsStream("/course-original/stocks.txt")){stockText=new String(in.readAllBytes(),StandardCharsets.UTF_8);}
  for(String block:stockText.split("(?m)^#\\s*$")){if(block.isBlank())continue;ObjectNode p=json.createObjectNode();for(String line:block.split("\\R")){int k=line.indexOf(':');if(k>0)p.put(line.substring(0,k).trim(),line.substring(k+1).trim());}String id=p.path("CODE").asText();ObjectNode s=metadata.get(id).deepCopy();s.set("profile",p);ArrayNode history=json.createArrayNode();
   try(var in=getClass().getResourceAsStream("/course-original/detail/"+id+".txt")){if(in!=null)for(String line:new String(in.readAllBytes(),StandardCharsets.UTF_8).split("\\R")){if(line.isBlank())continue;String[] cells=line.trim().split(";");if(cells.length!=10)throw new IllegalStateException("Invalid history: "+id);ArrayNode row=json.createArrayNode();row.add(cells[0]);for(int i=1;i<cells.length;i++)row.add(new java.math.BigDecimal(cells[i]));history.add(row);}}
   s.set("history",history);s.set("historyFields",json.valueToTree(List.of("date","open","close","high","low","volume","amount","turnover","returnPct","change")));table.add(s);
  }((ObjectNode)original).set("stocks",table);
  Path pointer=directory.resolve("current");
  if(Files.exists(pointer)){String generation=Files.readString(pointer).trim();if(!generation.matches("[a-zA-Z0-9-]+"))throw new IllegalStateException("Invalid data revision");edits=(ObjectNode)json.readTree(directory.resolve(generation).resolve("state.json").toFile());}
  else{edits=json.createObjectNode();edits.put("__revision",0);edits.set("__history",json.createArrayNode());}
 }
 private ResponseStatusException bad(String text){return new ResponseStatusException(HttpStatus.BAD_REQUEST,text);}
 private void origin(HttpServletRequest req){String o=req.getHeader("Origin");if(o!=null&&!o.equals("http://127.0.0.1:"+req.getLocalPort()))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"请求来源无效");}
 private JsonNode raw(String id){for(JsonNode s:original.path("stocks"))if(s.path("id").asText().equals(id))return s;throw new ResponseStatusException(HttpStatus.NOT_FOUND,"查找失败");}
 private ObjectNode stock(String id,ObjectNode state){ObjectNode s=raw(id).deepCopy();JsonNode e=state.path(id);if(e.path("profile").isObject())s.set("profile",e.path("profile").deepCopy());ObjectNode p=(ObjectNode)s.path("profile");if(e.has("company"))p.put("机构名称",e.get("company").asText());s.put("company",p.path("机构名称").asText());s.put("name",p.path("股票简称").asText());s.put("englishName",p.path("英文名").asText());return s;}
 private List<JsonNode> ordered(ObjectNode state){List<JsonNode> rows=new ArrayList<>();Set<String> seen=new HashSet<>();for(JsonNode id:state.path("__order")){rows.add(raw(id.asText()));seen.add(id.asText());}for(JsonNode row:original.path("stocks"))if(seen.add(row.path("id").asText()))rows.add(row);return rows;}
 public synchronized List<JsonNode> stocks(){List<JsonNode> result=new ArrayList<>();for(JsonNode s:ordered(edits))if(!edits.path(s.path("id").asText()).path("deleted").asBoolean())result.add(stock(s.path("id").asText(),edits));return result;}
 public synchronized List<Map<String,Object>> query(String question){
  List<Map<String,Object>> result=new ArrayList<>();String q=question.toLowerCase(Locale.ROOT).replace(" ","");
  for(JsonNode s:stocks()){JsonNode p=s.path("profile");boolean match=q.contains(s.path("code").asText());for(String key:List.of("股票简称","英文名","机构名称","行业编码","行业大类","行业二级类","城市","省份","地址","上市交易所","主营业务")){String v=p.path(key).asText().toLowerCase(Locale.ROOT).replace(" ","");if(!v.isBlank()&&q.contains(v))match=true;if(key.equals("城市")||key.equals("省份")){String alias=v.replaceAll("[市省]$","");if(alias.length()>=2&&q.contains(alias))match=true;}}
   if(match){Map<String,String> attributes=new LinkedHashMap<>();for(String k:List.of("主营业务","地址","城市","省份","行业二级类","行业大类","行业编码","上市交易所","机构名称"))if(!p.path(k).asText().isBlank())attributes.put(k,p.path(k).asText());result.add(Map.of("代码",s.path("code").asText(),"名称",s.path("name").asText(),"属性",attributes));}
  }return result;
 }
 @GetMapping("/api/course/state") public synchronized JsonNode state(){return edits.deepCopy();}
 @GetMapping("/api/course/record") public synchronized JsonNode record(@RequestParam(required=false) Integer pos,@RequestParam(required=false) String name){List<JsonNode> rows=stocks();if(pos!=null){if(pos<1||pos>rows.size())throw bad("位置从 1 开始，不能超出有效记录范围");return rows.get(pos-1);}if(name!=null)for(JsonNode r:rows)if(r.path("name").asText().equals(name))return r;throw new ResponseStatusException(HttpStatus.NOT_FOUND,"查找失败");}
 private String export(ObjectNode state){StringBuilder out=new StringBuilder();for(JsonNode r:ordered(state)){String id=r.path("id").asText();if(state.path(id).path("deleted").asBoolean())continue;JsonNode p=stock(id,state).path("profile");p.fields().forEachRemaining(f->out.append(f.getKey()).append(':').append(f.getValue().asText()).append('\n'));out.append("#\n");}return out.toString();}
 private void persist(ObjectNode next) throws Exception {
  next.put("__revision",edits.path("__revision").asInt()+1);String generation=UUID.randomUUID().toString();Path folder=directory.resolve(generation);Files.createDirectories(folder);
  Files.writeString(folder.resolve("state.json"),json.writeValueAsString(next),StandardCharsets.UTF_8);
  Files.writeString(folder.resolve("new_stocks.txt"),export(next),StandardCharsets.UTF_8);
  Path pending=directory.resolve("current.tmp");Files.writeString(pending,generation,StandardCharsets.UTF_8);
  Files.move(pending,directory.resolve("current"),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);edits=next;
 }
 private void history(ObjectNode next,String id,String action,String before,String after){ObjectNode h=json.createObjectNode();JsonNode s=stock(id,next);h.put("time",Instant.now().toString());h.put("id",id);h.put("code",s.path("code").asText());h.put("name",s.path("name").asText());h.put("action",action);h.put("before",before);h.put("after",after);((ArrayNode)next.get("__history")).add(h);}
 @PostMapping("/api/course/records/{id}") public synchronized JsonNode update(@PathVariable String id,@RequestBody JsonNode body,HttpServletRequest req) throws Exception {
  origin(req);raw(id);if(body.path("revision").asInt(-1)!=edits.path("__revision").asInt())throw new ResponseStatusException(HttpStatus.CONFLICT,"资料已在其他页面更新，请刷新后重试");
  JsonNode patch=body.path("patch");if(patch.has("company")==patch.has("deleted"))throw bad("每次只能修改全称或删除状态");
  ObjectNode next=edits.deepCopy(),entry=next.path(id).isObject()?(ObjectNode)next.get(id):json.createObjectNode();next.set(id,entry);
  JsonNode beforeRecord=stock(id,edits);String before,after,action;
  if(patch.has("company")){if(!patch.get("company").isTextual())throw bad("公司全称格式错误");after=patch.get("company").asText().trim();if(after.isBlank()||after.length()>200||after.contains("\n")||after.contains("\r"))throw bad("公司全称必须为 1—200 个字符且不能换行");before=beforeRecord.path("company").asText();action="修改公司全称";entry.put("company",after);}
  else{if(!patch.get("deleted").isBoolean())throw bad("删除状态格式错误");boolean removed=patch.get("deleted").asBoolean();before=entry.path("deleted").asBoolean()?"已删除":"正常";after=removed?"已删除":"正常";action=removed?"删除股票":"恢复股票";entry.put("deleted",removed);}
  if(!before.equals(after)){history(next,id,action,before,after);persist(next);}
  ObjectNode response=json.createObjectNode();response.set("state",edits.deepCopy());response.set("record",action.equals("删除股票")?beforeRecord:stock(id,edits));return response;
 }
 @GetMapping("/api/course/export") public synchronized ResponseEntity<String> download(){return ResponseEntity.ok().contentType(new MediaType("text","plain",StandardCharsets.UTF_8)).header("Content-Disposition","attachment; filename=new_stocks.txt").body(export(edits));}
 @PostMapping("/api/course/migrate") public synchronized JsonNode migrate(@RequestBody JsonNode legacy,HttpServletRequest req) throws Exception {
  origin(req);ObjectNode next=edits.deepCopy();int count=0;
  for(JsonNode r:original.path("stocks")){String id=r.path("id").asText();JsonNode e=legacy.path(id);if(!e.isObject()||next.has(id))continue;ObjectNode clean=json.createObjectNode();if(e.path("company").isTextual()){String c=e.get("company").asText().trim();if(c.isBlank()||c.length()>200||c.contains("\n")||c.contains("\r"))throw bad("旧记录包含无效公司名称");clean.put("company",c);}if(e.path("deleted").isBoolean())clean.put("deleted",e.get("deleted").asBoolean());if(clean.isEmpty())continue;next.set(id,clean);history(next,id,"迁移浏览器修改",stock(id,edits).path("company").asText(),clean.toString());count++;}
  if(count>0){for(JsonNode old:legacy.path("__history")){if(!old.isObject()||!next.has(old.path("id").asText()))continue;ObjectNode h=json.createObjectNode();for(String field:List.of("time","id","code","name","before","after"))h.put(field,old.path(field).asText());h.put("action","迁移历史 · "+old.path("action").asText());((ArrayNode)next.get("__history")).add(h);}persist(next);}return edits.deepCopy();
 }
 @PostMapping(value="/api/course/import",consumes="text/plain") public synchronized JsonNode importText(@RequestBody String text,HttpServletRequest req) throws Exception {
  origin(req);if(text.length()>3000000)throw bad("文件过大");ObjectNode next=edits.deepCopy();Set<String> seen=new LinkedHashSet<>();
  for(String block:text.replace("\uFEFF","").split("(?m)^#\\s*$")){if(block.isBlank())continue;ObjectNode profile=json.createObjectNode();for(String line:block.split("\\R")){if(line.isBlank())continue;int k=line.indexOf(':');if(k<1)throw bad("资料行必须采用 字段:内容 格式");profile.put(line.substring(0,k).trim(),line.substring(k+1).trim());}String id=profile.path("CODE").asText();JsonNode base=raw(id);if(!seen.add(id))throw bad("股票代码重复");for(String key:List.of("股票简称","英文名","机构名称"))if(profile.path(key).asText().isBlank())throw bad("缺少 "+key);if(!profile.path("英文名").asText().matches("[ -~]+"))throw bad("英文名必须为 ASCII 字符");ObjectNode merged=base.path("profile").deepCopy();profile.fields().forEachRemaining(e->merged.set(e.getKey(),e.getValue()));ObjectNode e=json.createObjectNode();e.set("profile",merged);e.put("company",merged.path("机构名称").asText());e.put("deleted",false);next.set(id,e);history(next,id,"导入资料",stock(id,edits).path("profile").toString(),merged.toString());}
  if(seen.isEmpty())throw bad("文件没有股票记录");for(JsonNode r:original.path("stocks")){String id=r.path("id").asText();if(!seen.contains(id)){if(!edits.path(id).path("deleted").asBoolean())history(next,id,"导入时移出有效集合","正常","已删除");ObjectNode e=next.path(id).isObject()?(ObjectNode)next.get(id):json.createObjectNode();e.put("deleted",true);next.set(id,e);}}
  next.set("__order",json.valueToTree(seen));persist(next);return next.deepCopy();
 }
}
