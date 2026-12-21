/* StrongFit sheet adapter. Tokens are held in memory only. No client secret. */
const SFCloud = (() => {
  const clientId = '903755323776-i8m0j3knas6r3a4p46mniin2d4964h2v.apps.googleusercontent.com';
  const project = '903755323776';
  const scope = 'https://www.googleapis.com/auth/drive.file';
  let token = null, expires = 0;
  const ranges = ["'Workout A'!B5:J","'Workout B'!B5:J","Sessions!B5:J","'Set Log'!B5:N","'Air Bike'!B5:N","Mobility!B5:J","Dashboard!B18:G26"];
  const headers = [
    ['Section','Exercise','W1–4 sets','W1–4 target','W5–8 sets','W5–8 target','Rest','Instructions','Exercise ID'],
    ['Section','Exercise','W1–4 sets','W1–4 target','W5–8 sets','W5–8 target','Rest','Instructions','Exercise ID'],
    ['Session ID','Week','Planned day','Workout','Phase','Actual completion date','Minutes','Recovery (1–10)','Notes'],
    ['Session ID','Exercise','Set','Planned target','Weight (lb)','Actual reps','Actual sec','RIR','Notes','Exercise ID','Week','Phase','Version'],
    ['Session ID','Week','Day','Type','Target','Prescription','Actual completion date','Minutes','RPE (1–10)','Distance (mi)','Avg watts','Avg RPM','Notes'],
    ['Session ID','Week','Day','Target','Focus','Actual completion date','Minutes','Exercises / focus','Notes'],
    ['Week','Bodyweight (lb)','Waist (in)','Sleep (h)','Energy (1–10)','Notes']
  ];
  function connected(){return !!token && Date.now()<expires}
  function authorize(){return new Promise((resolve,reject)=>{
    if(!window.google?.accounts?.oauth2) return reject(Error('Google sign-in is not loaded yet. Check your connection and try again.'));
    const client=google.accounts.oauth2.initTokenClient({client_id:clientId,scope,
      callback:r=>{if(r.error)return reject(Error(r.error_description||r.error));if(!google.accounts.oauth2.hasGrantedAllScopes(r,scope))return reject(Error('File access was not granted.'));token=r.access_token;expires=Date.now()+Math.max(0,Number(r.expires_in)-60)*1000;resolve()},
      error_callback:r=>reject(Error(r.type||'Sign-in canceled'))});
    client.requestAccessToken({prompt:'select_account'});
  })}
  async function picker(key=''){
    if(!connected())throw Error('Connect your Google account first.');
    if(!key)throw Error('Enter the restricted Google Picker browser API key in Connection settings.');
    if(!window.gapi)throw Error('Google Picker is not loaded. Try again when online.');
    await new Promise((res,rej)=>gapi.load('picker',{callback:res,onerror:()=>rej(Error('Picker could not load')),timeout:15000,ontimeout:()=>rej(Error('Picker timed out'))}));
    return new Promise((resolve,reject)=>{
      const view=new google.picker.DocsView().setMimeTypes('application/vnd.google-apps.spreadsheet');
      let builder=new google.picker.PickerBuilder().addView(view).setAppId(project).setOAuthToken(token).setOrigin(location.origin);
      if(key)builder=builder.setDeveloperKey(key);
      builder.setCallback(d=>{if(d.action===google.picker.Action.PICKED)resolve(d.docs[0].id);else if(d.action===google.picker.Action.CANCEL)reject(Error('No spreadsheet selected.'))}).build().setVisible(true);
    });
  }
  async function api(id,path='',options={}){
    if(!connected())throw Error('Reconnect Google to sync.');
    const res=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id)+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...options.headers},cache:'no-store'});
    const data=await res.json();if(!res.ok){if(res.status===401){token=null;expires=0}throw Error(data.error?.message||'Google Sheets request failed ('+res.status+')')}return data;
  }
  async function read(id){
    const q=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE'});ranges.forEach(r=>q.append('ranges',r));
    const response=await api(id,'/values:batchGet?'+q);const data=response.valueRanges.map((r,i)=>{
      const rows=r.values||[];if(headers[i].some((h,j)=>String(rows[0]?.[j]??'')!==h))throw Error('This spreadsheet does not match StrongFit: '+ranges[i]);
      return rows.slice(1).map((v,j)=>({row:j+(i===6?19:6),v})).filter(x=>x.v[0]!==''&&x.v[0]!=null);
    });return {a:data[0],b:data[1],sessions:data[2],sets:data[3],bike:data[4],mobility:data[5],checkins:data[6]};
  }
  const blank=v=>v==null||v==='';
  const same=(a,b)=>String(a??'')===String(b??'');
  const dateSerial=s=>Math.round((Date.parse(s+'T00:00:00Z')-Date.UTC(1899,11,30))/86400000);
  function planWrite(snapshot,item){
    const data=[], put=(range,values)=>data.push({range,values:[values]});
    const isLift=item.kind==='lift', rows=isLift?snapshot.sessions:snapshot[item.kind];
    if(item.kind==='checkin'){
      const r=snapshot.checkins.find(x=>Number(x.v[0])===item.week);
      if(!r)throw Error('Check-in week not found.');
      if(r.v.slice(1,6).some((v,i)=>!blank(v)&&!same(v,item.values[i])))throw Error('This week already has a different check-in. Edit it in Sheets.');
      put('Dashboard!C'+r.row+':G'+r.row,item.values);return data;
    }
    const r=rows?.find(x=>x.v[0]===item.id);if(!r)throw Error('Scheduled session not found.');
    const dateIndex=isLift?5:item.kind==='bike'?6:5;
    const sheet=isLift?'Sessions':item.kind==='bike'?'Air Bike':'Mobility';
    const actual=[dateSerial(item.date),...item.values];
    if(!blank(r.v[dateIndex])){
      if(actual.every((v,i)=>same(v,r.v[dateIndex+i]))) {
        if(!isLift)return [];
        // A completed lift must also match the recorded sets before treating as a retry.
      } else throw Error('This session already has different results in Sheets. Nothing was overwritten.');
    }
    if(isLift){
      const used=new Set(); const completed=!blank(r.v[dateIndex]);
      for(const e of item.exercises)for(const s of e.sets){
        if(!s.done)continue;
        const row=snapshot.sets.find(x=>x.v[0]===item.id&&x.v[9]===e.id&&Number(x.v[2])===s.n);
        if(!row)throw Error('Set Log needs a planned row for '+e.name+' set '+s.n+'. Add it in Sheets before retrying.');
        if(used.has(row.row))throw Error('Duplicate set ID.');used.add(row.row);
        const values=[s.weight??'',s.reps??'',s.seconds??'',s.rir??'',s.notes||''];
        if(row.v.slice(4,9).some((v,i)=>!blank(v)&&!same(v,values[i]))||completed&&!values.every((v,i)=>same(v,row.v[4+i])))throw Error('A set already has different results in Sheets. Nothing was overwritten.');
        if(!completed) {
          put("'Set Log'!C"+row.row+":J"+row.row,[e.name,s.n,e.target,...values]);
        }
      }
      if(completed)return [];
    }
    const cols=isLift?['G','J']:item.kind==='bike'?['H','N']:['G','J'];
    put(sheet+'!'+cols[0]+r.row+':'+cols[1]+r.row,actual);return data;
  }
  async function write(id,item){
    const snapshot=await read(id);const data=planWrite(snapshot,item);
    if(data.length)await api(id,'/values:batchUpdate',{method:'POST',body:JSON.stringify({valueInputOption:'RAW',data})});
    return read(id);
  }
  function disconnect(){token=null;expires=0}
  return {connected,authorize,picker,read,write,disconnect,planWrite,dateSerial};
})();
