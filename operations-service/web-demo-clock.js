// The public examples mix recent events relative to the current hour with
// older events at a fixed Beijing time of day. Never round an account time.
export const earlierHour=(hours,minute)=>now=>(Math.floor(now/3600000)-hours)*3600000+minute*60000;
export const beijingDay=(days,hour,minute)=>now=>{
  const start=Math.floor((now+8*3600000)/86400000)*86400000-8*3600000;
  return start-days*86400000+(hour*60+minute)*60000;
};
