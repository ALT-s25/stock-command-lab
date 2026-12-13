import {readEdits} from './record-edits.js';
import {loadResearchData, getQuote} from './research-data.js';

/** Business inputs from the teacher's four sorting exercises.
 * The uploaded stocks.txt order is preserved. Every nonempty uploaded history
 * file was verified to be strictly descending (299 files / 57,046 rows), while
 * research-data exposes ascending histories for charts. Merge therefore visits
 * each history backwards and appends a date only on its first encounter. It must
 * not globally sort dates: missing dates from an earlier stock can appear later.
 */
const ORIGINAL_STOCK_IDS = ["cn_688018","cn_301563","cn_002664","cn_000034","cn_920821","cn_603335","cn_002140","cn_301229","cn_000837","cn_301560","cn_000625","cn_002897","cn_300600","cn_603978","cn_002426","cn_688228","cn_301232","cn_000025","cn_605009","cn_600648","cn_605138","cn_002585","cn_002805","cn_600203","cn_603788","cn_605378","cn_300229","cn_301556","cn_300187","cn_601169","cn_301068","cn_603819","cn_300632","cn_600549","cn_301448","cn_603236","cn_300572","cn_300727","cn_001356","cn_920753","cn_002075","cn_601038","cn_600371","cn_301125","cn_000917","cn_600287","cn_600120","cn_603199","cn_688030","cn_000892","cn_601688","cn_688653","cn_301596","cn_301012","cn_688232","cn_600415","cn_688646","cn_300505","cn_600327","cn_002162","cn_001379","cn_600410","cn_836942","cn_301633","cn_000859","cn_002015","cn_603629","cn_603992","cn_603608","cn_688626","cn_600222","cn_002842","cn_000681","cn_600051","cn_300295","cn_300284","cn_600396","cn_600703","cn_920943","cn_601798","cn_300433","cn_002540","cn_920509","cn_603096","cn_300946","cn_301056","cn_301297","cn_603818","cn_600967","cn_601595","cn_300111","cn_688246","cn_002175","cn_300638","cn_000881","cn_920001","cn_600759","cn_605258","cn_603032","cn_300846","cn_002139","cn_603272","cn_002180","cn_002263","cn_603880","cn_301357","cn_688085","cn_600278","cn_300953","cn_688545","cn_603181","cn_002250","cn_000951","cn_002217","cn_839946","cn_301307","cn_603966","cn_002552","cn_920419","cn_605319","cn_000721","cn_835640","cn_600511","cn_688097","cn_300065","cn_600282","cn_300463","cn_300363","cn_600182","cn_600478","cn_002045","cn_002519","cn_832023","cn_688710","cn_835207","cn_002078","cn_603506","cn_301210","cn_603261","cn_301093","cn_603329","cn_688108","cn_920580","cn_600519","cn_001378","cn_838030","cn_600773","cn_603568","cn_002813","cn_300490","cn_872931","cn_600731","cn_301053","cn_002186","cn_920184","cn_301516","cn_688127","cn_605199","cn_600377","cn_002800","cn_002806","cn_603609","cn_301070","cn_002124","cn_688019","cn_603256","cn_603826","cn_002476","cn_688683","cn_688167","cn_003033","cn_301559","cn_002911","cn_002915","cn_002182","cn_301611","cn_600456","cn_002777","cn_600183","cn_301180","cn_000913","cn_688191","cn_600526","cn_300758","cn_000619","cn_600000","cn_688013","cn_601068","cn_300749","cn_833533","cn_002330","cn_603936","cn_603919","cn_600084","cn_002061","cn_834765","cn_002799","cn_003019","cn_300198","cn_920260","cn_603927","cn_002307","cn_920807","cn_301332","cn_605122","cn_301017","cn_605050","cn_600653","cn_300163","cn_688435","cn_600338","cn_300101","cn_688033","cn_002090","cn_920357","cn_000581","cn_605180","cn_002880","cn_603186","cn_002836","cn_603585","cn_300436","cn_002068","cn_300841","cn_600928","cn_002517","cn_688131","cn_002283","cn_002004","cn_920924","cn_603626","cn_873726","cn_605266","cn_300170","cn_301600","cn_601698","cn_603557","cn_002521","cn_300036","cn_300852","cn_600725","cn_600345","cn_688002","cn_000028","cn_688516","cn_603206","cn_600627","cn_301185","cn_603280","cn_688388","cn_002583","cn_300823","cn_300886","cn_605158","cn_301002","cn_601156","cn_002945","cn_688187","cn_300643","cn_002949","cn_603687","cn_603309","cn_300140","cn_300316","cn_300398","cn_688750","cn_600939","cn_603801","cn_002747","cn_002908","cn_688590","cn_836270","cn_688628","cn_603716","cn_603690","cn_002560","cn_601083","cn_603125","cn_000518","cn_600161","cn_601188","cn_000007","cn_688659","cn_300573","cn_688484","cn_600132","cn_000980","cn_301003","cn_000677","cn_301327","cn_002277","cn_688385","cn_688253","cn_835368","cn_000862","cn_002144","cn_603918","cn_601949","cn_001285","cn_002269"];
const INPUT_FOR_ALGORITHM = Object.freeze({insert:'global',quick:'city',heap:'industry',merge:'days'});
const ALGORITHM_FOR_INPUT = Object.freeze({global:'insert',city:'quick',industry:'heap',days:'merge'});
const STOCK_METRICS = Object.freeze(['volume','close','changePct','amount','turnover','open','high','low','change']);
const DEFAULTS = Object.freeze({date:'2025-10-17',industry:'C40',city:'上海市'});
let originalStocks;

function sourceStocks(){
  if(!originalStocks){
    const byId=new Map(loadResearchData().stocks.map(stock=>[stock.id,stock]));
    // Preserve source order while excluding records hidden by data maintenance.
    originalStocks=(readEdits().__order||ORIGINAL_STOCK_IDS).map(id=>byId.get(id)).filter(Boolean);
  }
  return originalStocks;
}
function normalizedDate(value){
  const text=String(value??DEFAULTS.date);
  return /^\d{8}$/.test(text)?text.slice(0,4)+'-'+text.slice(4,6)+'-'+text.slice(6,8):text;
}

/** All actual source cities. A new array is returned for the caller's controls. */
export function getCities(){
  return [...new Set(sourceStocks().map(stock=>stock.city))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
}
export const getSortCities=getCities;

function stockRow(stock,quote,date,sourceIndex){
  const history=stock.history.filter(row=>row.date<=date);
  return {
    id:stock.id,name:stock.name,code:stock.code,kind:'stock',date,sourceIndex,
    city:stock.city,industry:stock.industryCode,industryCode:stock.industryCode,
    industryName:stock.industryName,company:stock.company,
    open:quote.open,close:quote.close,high:quote.high,low:quote.low,
    volume:quote.volume,amount:quote.amount,turnover:quote.turnover,
    changePct:quote.returnPct,returnPct:quote.returnPct,change:quote.change,priceChange:quote.change,
    history:history.map(row=>[row.date,row.close,row.volume]),
    historyPoints:history.map(row=>({date:row.date,close:row.close,volume:row.volume}))
  };
}

/**
 * Build one immutable-in-practice input snapshot; no sorting is done here.
 * single mode selects the teacher's business input from `algorithm`.
 * compare mode selects exactly one shared input using explicit `inputKind`,
 * or `baselineAlgorithm`. Both lanes must receive this same rows array.
 * Daily totals have kind='day'; selecting one should emit its date, never stock ID.
 * `date` is ignored for daily totals: the teacher traverses the entire industry
 * history. No record is synthesized for a missing day or a missing stock quote.
 */
export function buildSortDataset({algorithm='heap',date=DEFAULTS.date,industry=DEFAULTS.industry,
  city=DEFAULTS.city,metric='volume',direction='desc',mode='single',inputKind,baselineAlgorithm}={}){
  if(!Object.hasOwn(INPUT_FOR_ALGORITHM,algorithm))throw new RangeError('未知排序算法 '+algorithm);
  const comparing=mode==='compare';
  const kind=comparing?(inputKind||INPUT_FOR_ALGORITHM[baselineAlgorithm||algorithm]):INPUT_FOR_ALGORITHM[algorithm];
  if(!Object.hasOwn(ALGORITHM_FOR_INPUT,kind))throw new RangeError('未知排序数据范围 '+kind);
  const requestedMetric=metric;
  metric=kind==='days'?'volume':metric;
  if(!STOCK_METRICS.includes(metric))throw new RangeError('未知排序指标 '+metric);
  date=normalizedDate(date);
  direction=direction==='asc'?'asc':'desc';
  const data=loadResearchData(),stocks=sourceStocks();
  const industryName=data.industries.find(item=>item.code===industry)?.name||industry;
  const scoped=stocks.filter(stock=>kind==='city'?stock.city===city:
    kind==='industry'||kind==='days'?stock.industryCode===industry:true);
  let rows=[],historyRowCount=0,availableStockCount=0;
  if(kind==='days'){
    const days=new Map();
    for(const stock of scoped){
      if(stock.history.length)availableStockCount++;
      // Reverse iteration restores the uploaded file's physical row order.
      for(let index=stock.history.length-1;index>=0;index--){
        const quote=stock.history[index];historyRowCount++;
        let row=days.get(quote.date);
        if(!row){
          row={id:'day:'+quote.date,name:quote.date,code:quote.date,kind:'day',date:quote.date,
            sourceIndex:days.size,volume:0,close:null,changePct:null,city:null,
            industry,industryCode:industry,industryName,stockCount:0,contributors:[],history:[],historyPoints:[]};
          days.set(quote.date,row);
        }
        row.volume+=quote.volume;row.stockCount++;
        row.contributors.push({id:stock.id,stockId:stock.id,name:stock.name,code:stock.code,volume:quote.volume});
      }
    }
    rows=[...days.values()];
  }else{
    for(const stock of scoped){
      const quote=getQuote(stock.id,date);
      if(!quote)continue;
      availableStockCount++;historyRowCount++;
      const row=stockRow(stock,quote,date,ORIGINAL_STOCK_IDS.indexOf(stock.id));
      if(Number.isFinite(row[metric]))rows.push(row);
    }
  }
  const labels={global:'全部股票 · 单日行情',city:city+' · 单日行情',industry:industryName+' · 单日行情',days:industryName+' · 每日成交量'};
  const businessScopes={global:'全部股票 / 指定交易日',city:'指定城市 / 指定交易日',industry:'指定行业 / 指定交易日',days:'指定行业 / 全部历史 / 按日累计成交量'};
  const sourceOrder=kind==='days'?'原股票顺序 → 原行情文件倒序 → 日期首次出现顺序':'stocks.txt 原股票顺序';
  const caption=kind==='days'?
    industry+' · '+scoped.length+' 家公司 · '+historyRowCount.toLocaleString('zh-CN')+' 条实际行情汇总为 '+rows.length+' 个交易日':
    date+' · '+rows.length+' / '+scoped.length+' 家公司有有效'+({volume:'成交量',close:'收盘价',changePct:'涨跌幅'}[metric]||'行情');
  return {
    rows,label:labels[kind],caption,businessScope:businessScopes[kind],
    inputKind:kind,rowKind:kind==='days'?'day':'stock',algorithm,
    baselineAlgorithm:ALGORITHM_FOR_INPUT[kind],mode:comparing?'compare':'single',
    metric,requestedMetric,direction,date,industry,city,sourceOrder,
    scope:{type:kind,date:kind==='days'?null:date,industry:kind==='industry'||kind==='days'?industry:null,city:kind==='city'?city:null},
    stockCount:scoped.length,availableStockCount,missingCount:scoped.length-availableStockCount,
    historyRowCount,rowCount:rows.length,totalVolume:rows.reduce((sum,row)=>sum+row.volume,0),
    metricOptions:kind==='days'?['volume']:[...STOCK_METRICS],volumeUnit:null,
    dateRange:rows.length?[rows.reduce((min,row)=>row.date<min?row.date:min,rows[0].date),rows.reduce((max,row)=>row.date>max?row.date:max,rows[0].date)]:null
  };
}

export default {buildSortDataset,getCities,getSortCities};
