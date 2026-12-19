import {CLOUD_URL,CLOUD_KEY,TABLE} from './config.mjs';
import {mergeData,canonical,validateData} from './core.mjs';
const SESSION='nest-cloud-session-v1',OWNER='nest-cloud-owner-v1';
export class NestCloud{
  constructor({getData,onData,onStatus,storage=localStorage,fetcher=(...args)=>globalThis.fetch(...args)}){
    this.getData=getData;this.onData=onData;this.onStatus=onStatus;this.storage=storage;this.fetcher=fetcher;this.busy=false;this.again=false;
    try{this.session=JSON.parse(storage.getItem(SESSION)||'null')}catch{this.session=null}
    try{this.owner=storage.getItem(OWNER)||null}catch{this.owner=null;this.session=null}this.status=this.session?'Connecté · en attente de synchronisation':'Non connecté · données sur cet appareil';
  }
  message(s){this.status=s;this.onStatus(s)}
  get connected(){return !!this.session?.access_token}
  async request(path,{method='GET',body,token,prefer}={}){
    const headers={apikey:CLOUD_KEY,'Content-Type':'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    if(prefer)headers.Prefer=prefer;
    let res=await this.fetcher(CLOUD_URL+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
    if(!res.ok){
      let err=new Error('HTTP '+res.status);err.status=res.status;
      try{let details=await res.json();if(typeof details.error_code==='string'&&/^[a-z0-9_]{1,80}$/.test(details.error_code))err.code=details.error_code}catch{}
      throw err
    }
    let raw=await res.text();return raw?JSON.parse(raw):null;
  }
  store(session){this.session=session;this.storage.setItem(SESSION,JSON.stringify(session))}
  async login(email,password){
    if(this.busy)throw Error('Synchronisation en cours.');
    this.busy=true;
    try{
      const session=await this.request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:email.trim(),password}});
      if(!session?.user?.id||!session.access_token)throw Error('Compte non valide.');
      if(this.owner&&this.owner!==session.user.id)throw Error('Cet appareil est déjà associé à un autre compte Nest. Ne connecte pas un autre compte sans exporter les données et réinitialiser l’appareil.');
      this.owner=session.user.id;this.storage.setItem(OWNER,this.owner);this.store(session);this.message('Connecté · première synchronisation');
    }finally{this.busy=false}
    await this.sync();
  }
  logout(){if(this.busy)return false;this.session=null;this.storage.removeItem(SESSION);this.message('Déconnecté · données conservées sur cet appareil');return true}
  async token(){
    let s=this.session;if(!s?.access_token)throw Error('Connecte ton compte Nest.');
    if((s.expires_at||0)<Date.now()/1000+90){
      const fresh=await this.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh_token}});
      if(fresh.user?.id!==this.owner)throw Error('Compte de synchronisation différent.');
      this.store(fresh);s=fresh;
    }
    return s.access_token;
  }
  async sync(){
    if(!this.connected)return;
    if(this.busy){this.again=true;return}
    this.busy=true;this.again=false;this.message('Synchronisation…');
    try{
      let success=false;
      for(let attempt=0;attempt<4&&!success;attempt++){
        const token=await this.token(),user=this.session.user.id;
        if(this.owner!==user)throw Error('Compte de synchronisation différent.');
        const base='/rest/v1/'+TABLE+'?user_id=eq.'+encodeURIComponent(user);
        const rows=await this.request(base+'&select=revision,data',{token});
        if(!Array.isArray(rows))throw Error('Réponse serveur inattendue.');
        const row=rows[0];let local=this.getData();
        if(row){
          if(!validateData(row.data)||!Number.isSafeInteger(Number(row.revision)))throw Error('Sauvegarde distante invalide. Aucune donnée écrasée.');
          const merged=mergeData(local,row.data);
          if(canonical(merged)!==canonical(local)){this.onData(merged);local=this.getData()}
          // If newer local changes occurred while reading or merging, upload the current snapshot.
          const snapshot=local;
          if(canonical(snapshot)===canonical(row.data)){success=true;continue}
          const updated=await this.request(base+'&revision=eq.'+Number(row.revision),{method:'PATCH',token,prefer:'return=representation',body:{revision:Number(row.revision)+1,data:snapshot,updated_at:new Date().toISOString()}});
          success=Array.isArray(updated)&&updated.length===1;
          if(success&&canonical(this.getData())!==canonical(snapshot))this.again=true;
        }else{
          const snapshot=local;
          try{await this.request('/rest/v1/'+TABLE,{method:'POST',token,prefer:'return=minimal',body:{user_id:user,revision:1,data:snapshot,updated_at:new Date().toISOString()}});success=true;if(canonical(this.getData())!==canonical(snapshot))this.again=true}
          catch(err){if(err.status!==409)throw err}
        }
      }
      if(!success)throw Error('Modifications simultanées, nouvel essai nécessaire.');
      this.message('Synchronisé à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}));
    }catch(e){
      if(e.status===404||e.status===403)this.message('Synchronisation non configurée ou accès refusé. Vérifie la table Nest et ses autorisations.');
      else if(e.status===401)this.message('Session expirée. Déconnecte puis reconnecte ton compte.');
      else this.message('Synchronisation en attente · données locales conservées.');
    }finally{this.busy=false;if(this.again){this.again=false;setTimeout(()=>this.sync(),400)}}
  }
}
