package cn.guhai;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
@RestController
public class CourseRules {
 private int bf(int[] text,int[] pattern,int start){for(int i=start;i+pattern.length<=text.length;i++){int j=0;while(j<pattern.length&&text[i+j]==pattern[j])j++;if(j==pattern.length)return i;}return -1;}
 private boolean equal(int[] text,int[] pattern,int at){if(at<0||at+pattern.length>text.length)return false;for(int i=0;i<pattern.length;i++)if(text[at+i]!=pattern[i])return false;return true;}
 @PostMapping("/api/course/rules") public Map<String,Object> run(@RequestBody JsonNode body){
  String text=body.path("text").asText();if(text.length()>10000)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"文本过长");int[] s=text.codePoints().toArray();List<Map<String,Object>> hits=new ArrayList<>();
  if(body.path("type").asText().equals("entity")){
   String rule=body.path("rule").asText();int first=rule.indexOf('*'),last=rule.lastIndexOf('*');if(first<0||!rule.substring(first,last+1).matches("\\*+"))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"星号必须连续");int k=last-first+1;int[] left=rule.substring(0,first).codePoints().toArray(),right=rule.substring(last+1).codePoints().toArray();
   for(int start=0;start<=s.length;){int p=bf(s,left,start);if(p<0)break;int a=p+left.length,b=a+k;boolean valid=b<=s.length&&equal(s,right,b);if(valid)for(int i=a;i<b;i++)if(Character.UnicodeScript.of(s[i])!=Character.UnicodeScript.HAN){valid=false;break;}if(valid)hits.add(Map.of("text",new String(s,a,k),"start",a,"end",b));start=p+1;}
  }else{
   int[] a=body.path("entity1").asText().codePoints().toArray(),b=body.path("entity2").asText().codePoints().toArray();if(a.length==0||b.length==0)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"实体不能为空");
   Map<String,List<String>> rules=new LinkedHashMap<>();rules.put("属于行业大类",List.of("行业类别为","属于"));rules.put("所属机构",List.of("所属机构为","的公司是","隶属"));rules.put("具有注册地址",List.of("位于","坐落于","总部在"));rules.put("主营业务为",List.of("包括","专注于","主营业务为"));
   for(int start=0;start<s.length;){int p=bf(s,a,start);if(p<0)break;for(int end=p+a.length;end<s.length;){int q=bf(s,b,end);if(q<0)break;String between=new String(s,p+a.length,q-p-a.length);for(var r:rules.entrySet())if(r.getValue().contains(between))hits.add(Map.of("subject",body.path("entity1").asText(),"relation",r.getKey(),"object",body.path("entity2").asText(),"start",p,"end",q+b.length));end=q+1;}start=p+1;}
  }
  return Map.of("algorithm","BF / Java Unicode code points","matches",hits,"count",hits.size());
 }
}
