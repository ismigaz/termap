'use strict';
function createTermapRetention(storage, now=Date.now){
  const dataKey='termap-data-v2',activityKey='termap-last-activity-v1',duration=15*24*60*60*1000;
  function timestamp(){const value=Number(storage.getItem(activityKey));return Number.isFinite(value)&&value>0?value:null;}
  function isExpired(){const last=timestamp();return last!==null&&now()-last>=duration;}
  function clear(){storage.removeItem(dataKey);storage.removeItem(activityKey);}
  function touch(){storage.setItem(activityKey,String(now()));}
  function load(){
    if(isExpired()){clear();return {raw:null,expired:true};}
    const raw=storage.getItem(dataKey);
    if(raw!==null)touch();
    return {raw,expired:false};
  }
  return {dataKey,activityKey,duration,isExpired,clear,touch,load,
    save(data){if(isExpired()){clear();return false;}storage.setItem(dataKey,JSON.stringify(data));if(timestamp()===null)touch();return true;}
  };
}
